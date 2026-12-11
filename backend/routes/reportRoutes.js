import { Router } from 'express';
import { body } from 'express-validator';
import * as c from '../controllers/reportController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { writeLimiter } from '../middleware/rateLimit.js';
import { REPORT_REASONS } from '../models/index.js';

const router = Router();
router.post(
  '/',
  protect,
  writeLimiter,
  [
    body('reportedUserId').isMongoId().withMessage('Invalid user'),
    body('reason').isIn(REPORT_REASONS).withMessage('Choose a reason'),
    body('description').optional().isString().isLength({ max: 1000 }),
  ],
  validate,
  c.createReport
);
export default router;
