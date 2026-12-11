import { Router } from 'express';
import { body, param } from 'express-validator';
import * as c from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();
router.use(protect);
const id = [param('id').isMongoId().withMessage('Invalid conversation'), validate];

router.get('/', c.listConversations);
router.get('/:id/messages', id, c.getMessages);
router.post(
  '/:id/messages',
  id,
  [
    body('content').isString().trim().isLength({ min: 1, max: 2000 }).withMessage('Message must be 1–2000 characters'),
    body('messageType').optional().isIn(['text', 'link', 'resource']),
    body('resourceTitle').optional().isString().isLength({ max: 120 }),
  ],
  validate,
  c.sendMessage
);
router.patch('/:id/read', id, c.markConversationRead);
export default router;
