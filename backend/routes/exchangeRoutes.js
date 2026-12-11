import { Router } from 'express';
import { body, param } from 'express-validator';
import * as c from '../controllers/exchangeController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { writeLimiter } from '../middleware/rateLimit.js';

const router = Router();
router.use(protect);
const id = [param('id').isMongoId().withMessage('Invalid exchange id'), validate];

router.get('/', c.listExchanges);
router.post(
  '/',
  writeLimiter,
  [
    body('receiverId').isMongoId().withMessage('Invalid user'),
    body('teachingSkillId').isMongoId().withMessage('Choose a skill you will teach'),
    body('learningSkillId').isMongoId().withMessage('Choose a skill you want to learn'),
    body('message').optional().isString().isLength({ max: 500 }).withMessage('Message must be at most 500 characters'),
  ],
  validate,
  c.createExchange
);
router.get('/:id', id, c.getExchange);
router.patch('/:id/accept', id, c.acceptExchange);
router.patch('/:id/reject', id, c.rejectExchange);
router.patch('/:id/cancel', id, c.cancelExchange);
router.patch('/:id/complete', id, c.completeExchange);
export default router;
