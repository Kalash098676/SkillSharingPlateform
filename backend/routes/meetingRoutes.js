import { Router } from 'express';
import multer from 'multer';
import * as c from '../controllers/meetingController.js';
import { protect } from '../middleware/auth.js';
import config from '../config/env.js';
import ApiError from '../utils/ApiError.js';

const router = Router();
router.use(protect);

const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.meeting.maxFileMb * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (!c.MEETING_FILE_TYPES.includes(file.mimetype)) return cb(ApiError.badRequest('Share PDFs, images, text, Word, PowerPoint or Excel files'));
    cb(null, true);
  },
});

const upload = (req, res, next) =>
  fileUpload.single('file')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return next(ApiError.badRequest(`Files can be up to ${config.meeting.maxFileMb} MB`));
    next(err);
  });

router.get('/session/:sessionId', c.getMeetingForSession);
router.get('/:roomId', c.getMeeting);
router.post('/:roomId/files', upload, c.uploadMeetingFile);
router.get('/:roomId/files/:fileId', c.downloadMeetingFile);

export default router;
