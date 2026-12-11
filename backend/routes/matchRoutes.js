import { Router } from 'express';
import { body, param, query } from 'express-validator';
import * as c from '../controllers/matchController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { writeLimiter } from '../middleware/rateLimit.js';
import { LEVELS, AVAILABILITY, LEARNING_MODES } from '../models/index.js';

const router = Router();
router.use(protect);
const id = [param('id').isMongoId().withMessage('Invalid match id'), validate];
const reason = (required) =>
  required
    ? body('reason').isString().withMessage('Please give a reason').trim().isLength({ min: 3, max: 500 }).withMessage('Reason must be 3–500 characters')
    : body('reason').optional().isString().trim().isLength({ max: 500 }).withMessage('Reason must be at most 500 characters');

router.get(
  '/',
  [
    query('tab').optional().isIn(['discover', 'awaiting', 'pending', 'confirmed', 'active', 'completed', 'closed']),
    query('experienceLevel').optional({ values: 'falsy' }).isIn(LEVELS),
    query('availability').optional({ values: 'falsy' }).isIn(AVAILABILITY),
    query('learningMode').optional({ values: 'falsy' }).isIn(LEARNING_MODES),
    query('minScore').optional({ values: 'falsy' }).isInt({ min: 0, max: 100 }),
  ],
  validate,
  c.listMatches
);
router.post('/generate', writeLimiter, c.generateMore);
router.get('/:id', id, c.getMatch);
// Members can only act through these transitions; status itself is never accepted from the client.
router.post('/:id/accept', writeLimiter, id, c.acceptMatch);
router.post('/:id/reject', writeLimiter, id, reason(false), validate, c.rejectMatch);
router.post('/:id/withdraw', writeLimiter, id, reason(false), validate, c.withdraw);
router.post('/:id/cancel-request', writeLimiter, id, reason(true), validate, c.cancelRequest);
router.post('/:id/cancel-request/respond', writeLimiter, id, body('approve').isBoolean().withMessage('approve must be true or false').toBoolean(), validate, c.answerCancelRequest);
export default router;
