import fs from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { Meeting, Session } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { isValidId, sameId } from '../utils/helpers.js';
import { socketState } from '../services/socketState.js';
import {
  ensureMeetingForSession, meetingAvailability, iceServersFor, accessError, peekRoom, roomChannel, ROOM_ID_PATTERN, OPEN_MEETING_STATUS,
} from '../services/meetingService.js';

// Shared study files live outside the public /uploads folder and are only streamed to participants.
export const meetingFilesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'private_uploads', 'meetings');

const PARTICIPANT_FIELDS = 'name profileImage bio location experienceLevel averageRating ratingCount';

/** Member-facing view of a meeting (without the private study material). */
const summary = (m) =>
  m && {
    _id: m._id,
    roomId: m.roomId,
    meetingUrl: m.meetingUrl,
    status: m.status,
    liveAt: m.liveAt,
    endedAt: m.endedAt,
    createdAt: m.createdAt,
    participantState: (m.participantState || []).map((p) => ({ user: p.user, inRoom: p.inRoom, firstJoinedAt: p.firstJoinedAt })),
  };

async function loadMeetingForParticipant(roomId, user) {
  if (typeof roomId !== 'string' || !ROOM_ID_PATTERN.test(roomId)) throw ApiError.notFound('Meeting not found');
  const meeting = await Meeting.findOne({ roomId });
  // Same response for "doesn't exist" and "not yours", so links can't be probed.
  if (!meeting || !meeting.participants.some((p) => sameId(p, user._id))) throw ApiError.notFound('Meeting not found');
  return meeting;
}

// GET /api/meetings/session/:sessionId — the meeting for one of my sessions (creates it once the session is confirmed)
export const getMeetingForSession = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidId(sessionId)) throw ApiError.notFound('Session not found');
  const session = await Session.findById(sessionId);
  if (!session || (!sameId(session.teacher, req.user._id) && !sameId(session.learner, req.user._id))) throw ApiError.notFound('Session not found');
  const { meeting } = await ensureMeetingForSession(session);
  res.json({ success: true, availability: meetingAvailability(session, meeting), meeting: summary(meeting) });
});

// GET /api/meetings/:roomId — everything the meeting room needs to start
export const getMeeting = asyncHandler(async (req, res) => {
  const meeting = await loadMeetingForParticipant(req.params.roomId, req.user);
  const session = await Session.findById(meeting.session).populate('skill', 'name').populate('teacher learner', PARTICIPANT_FIELDS);
  const error = accessError(meeting, session, req.user._id);
  if (error) {
    const availability = meetingAvailability(session || { status: 'cancelled' }, meeting);
    // 410 = closed for good (the page shows "This meeting is closed"); 409 = not open yet (shows the reason + Retry).
    const notOpenYet = ['awaiting_activation', 'not_available'].includes(availability) && session && ['scheduled', 'proposed'].includes(session.status);
    return res.status(notOpenYet ? 409 : 410).json({ success: false, message: error, availability, sessionId: session?._id });
  }
  await meeting.populate('files.uploadedBy goals.addedBy', 'name');
  const room = peekRoom(meeting.roomId);
  const iTeach = sameId(session.teacher, req.user._id);
  res.json({
    success: true,
    meeting: {
      ...summary(meeting),
      sharedNotes: meeting.sharedNotes,
      goals: meeting.goals,
      files: meeting.files.map((f) => ({ _id: f._id, name: f.name, mimeType: f.mimeType, size: f.size, uploadedBy: f.uploadedBy, createdAt: f.createdAt })),
      presentUserIds: room ? [...room.present.keys()] : [],
    },
    session: {
      _id: session._id,
      title: session.title,
      description: session.description,
      skill: session.skill,
      scheduledDate: session.scheduledDate,
      endDate: session.endDate,
      duration: session.duration,
      startedAt: session.startedAt,
      status: session.status,
      myRole: iTeach ? 'teacher' : 'learner',
    },
    me: { _id: req.user._id, name: req.user.name, profileImage: req.user.profileImage },
    otherParticipant: iTeach ? session.learner : session.teacher,
    iceServers: iceServersFor(req.user._id),
  });
});

// ---- Files ----
const ALLOWED_TYPES = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};
export const MEETING_FILE_TYPES = Object.keys(ALLOWED_TYPES);

const safeName = (name) => path.basename(String(name || 'file')).replace(/[^\w.\- ()]/g, '_').slice(0, 150) || 'file';

// POST /api/meetings/:roomId/files (multipart "file")
export const uploadMeetingFile = asyncHandler(async (req, res) => {
  const meeting = await loadMeetingForParticipant(req.params.roomId, req.user);
  const session = await Session.findById(meeting.session).select('status startedAt');
  const error = accessError(meeting, session, req.user._id);
  if (error) throw ApiError.forbidden(error);
  if (!req.file) throw ApiError.badRequest('Choose a file to share');
  if (meeting.files.length >= 100) throw ApiError.badRequest('This meeting has reached the maximum number of shared files');
  const ext = ALLOWED_TYPES[req.file.mimetype];
  if (!ext) throw ApiError.badRequest('This file type is not supported');
  if (ext === 'pdf' && req.file.buffer.subarray(0, 4).toString() !== '%PDF') throw ApiError.badRequest('The uploaded file is not a valid PDF');

  const dir = path.join(meetingFilesDir, String(meeting._id));
  await fs.mkdir(dir, { recursive: true });
  const storedName = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
  await fs.writeFile(path.join(dir, storedName), req.file.buffer);

  const updated = await Meeting.findOneAndUpdate(
    { _id: meeting._id, status: { $in: OPEN_MEETING_STATUS } },
    { $push: { files: { name: safeName(req.file.originalname), storedName, mimeType: req.file.mimetype, size: req.file.size, uploadedBy: req.user._id } } },
    { returnDocument: 'after' }
  );
  if (!updated) {
    await fs.unlink(path.join(dir, storedName)).catch(() => {});
    throw ApiError.forbidden('This meeting is closed');
  }
  const f = updated.files[updated.files.length - 1];
  const file = { _id: f._id, name: f.name, mimeType: f.mimeType, size: f.size, uploadedBy: { _id: req.user._id, name: req.user.name }, createdAt: f.createdAt };

  // Announce in the room chat (kept in memory only, like other chat messages).
  const room = peekRoom(meeting.roomId);
  const msg = { id: crypto.randomUUID(), kind: 'file', userId: String(req.user._id), name: req.user.name, file, at: new Date().toISOString() };
  if (room) {
    room.chat.push(msg);
    if (room.chat.length > 200) room.chat.shift();
  }
  socketState.io?.to(roomChannel(meeting.roomId)).emit('meeting:file', { file, message: msg });
  res.status(201).json({ success: true, file });
});

// GET /api/meetings/:roomId/files/:fileId — download (participants only)
export const downloadMeetingFile = asyncHandler(async (req, res) => {
  const meeting = await loadMeetingForParticipant(req.params.roomId, req.user);
  const f = isValidId(req.params.fileId) ? meeting.files.id(req.params.fileId) : null;
  if (!f) throw ApiError.notFound('File not found');
  const filePath = path.join(meetingFilesDir, String(meeting._id), path.basename(f.storedName));
  try {
    await fs.access(filePath);
  } catch {
    throw ApiError.notFound('This file is no longer available');
  }
  res.setHeader('Content-Type', f.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(f.name)}"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  res.setHeader('Cache-Control', 'private, no-store');
  createReadStream(filePath).pipe(res);
});
