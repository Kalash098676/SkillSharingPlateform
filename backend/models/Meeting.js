import mongoose from 'mongoose';
import { MEETING_STATUS } from './constants.js';

const { ObjectId } = mongoose.Schema.Types;

// Per-participant attendance. `inRoom` mirrors live socket presence and is reset on server start.
const participantStateSchema = new mongoose.Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    inRoom: { type: Boolean, default: false },
    joinCount: { type: Number, default: 0 },
    firstJoinedAt: Date,
    lastJoinedAt: Date,
    lastLeftAt: Date,
  },
  { _id: false }
);

// Technical problems reported by clients (ICE failure, permissions denied…). No conversation content.
const issueSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['connection_failed', 'reconnecting', 'media_denied', 'media_unavailable', 'screen_share_failed', 'other'], required: true },
    detail: { type: String, maxlength: 300, default: '' },
    user: { type: ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

/**
 * A private video room for one study session, created when the session becomes active
 * (status "scheduled" and started). Exactly one meeting per session (unique index), so
 * refreshing or concurrent requests never create duplicate rooms.
 *
 * Privacy: `sharedNotes`, `goals` and `files` belong to the two participants. Admin endpoints never select
 * them, and chat messages / whiteboard strokes are not persisted at all.
 */
const meetingSchema = new mongoose.Schema(
  {
    session: { type: ObjectId, ref: 'Session', required: true, unique: true },
    roomId: { type: String, required: true, unique: true }, // 192-bit random, URL-safe
    meetingUrl: { type: String, required: true },
    participants: [{ type: ObjectId, ref: 'User', required: true }], // exactly [teacher, learner]
    status: { type: String, enum: MEETING_STATUS, default: 'scheduled' },
    scheduledFor: Date, // the session's start time
    liveAt: Date, // first time both participants were in the room
    endedAt: Date,
    closedReason: { type: String, maxlength: 500, default: '' },
    cancelledBy: { type: ObjectId, ref: 'User' },
    participantState: [participantStateSchema],
    issues: { type: [issueSchema], default: [] },

    // Participant-only study material (never returned to admins).
    sharedNotes: { type: String, maxlength: 20000, default: '' },
    goals: [
      {
        text: { type: String, required: true, trim: true, maxlength: 200 },
        done: { type: Boolean, default: false },
        addedBy: { type: ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    files: [
      {
        name: { type: String, required: true, maxlength: 200 },
        storedName: { type: String, required: true },
        mimeType: String,
        size: Number,
        uploadedBy: { type: ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

meetingSchema.index({ status: 1, createdAt: -1 });
meetingSchema.index({ participants: 1 });

export const PRIVATE_MEETING_FIELDS = '-sharedNotes -goals -files';

export default mongoose.model('Meeting', meetingSchema);
