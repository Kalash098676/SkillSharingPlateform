import { Router } from 'express';
import { body, param } from 'express-validator';
import * as c from '../controllers/sessionController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();
router.use(protect);
const id = [param('id').isMongoId().withMessage('Invalid session id'), validate];
const when = [
  body('scheduledDate').isISO8601().withMessage('Please choose a valid date and time'),
  body('duration').optional().isInt({ min: 15, max: 240 }).withMessage('Duration must be 15–240 minutes'),
];

router.get('/', c.listSessions);
router.post(
  '/',
  [
    body('exchangeId').isMongoId().withMessage('Choose an exchange'),
    body('skillId').isMongoId().withMessage('Choose a skill'),
    body('title').trim().isLength({ min: 3, max: 100 }).withMessage('Title must be 3–100 characters'),
    body('description').optional().isString().isLength({ max: 1000 }),
    body('meetingLink').optional({ values: 'falsy' }).isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage('Meeting link must be a valid URL'),
    body('duration').isInt({ min: 15, max: 240 }).withMessage('Duration must be 15–240 minutes'),
    when[0],
  ],
  validate,
  c.createSession
);
router.patch('/:id/accept', id, c.acceptSession);
router.patch('/:id/reject', id, c.rejectSession);
router.patch('/:id/reschedule', id, when, validate, c.rescheduleSession);
router.patch('/:id/cancel', id, c.cancelSession);
router.patch('/:id/start', id, c.startSession);
router.patch('/:id/complete', id, c.completeSession);
router.post('/:id/notes', id, body('content').isString().trim().isLength({ min: 1, max: 2000 }).withMessage('Note must be 1–2000 characters'), validate, c.addSessionNote);
router.post(
  '/:id/feedback',
  id,
  [
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1–5 stars').toInt(),
    body('comment').optional().isString().trim().isLength({ max: 1000 }).withMessage('Comment must be at most 1000 characters'),
  ],
  validate,
  c.submitSessionFeedback
);
export default router;
