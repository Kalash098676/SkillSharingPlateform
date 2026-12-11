import { Router } from 'express';
import { body } from 'express-validator';
import * as c from '../controllers/reviewController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = Router();
router.use(protect);
router.get('/pending', c.pendingReviews);
router.get('/mine', c.myReviews);
router.get('/user/:id', c.getUserReviews);
router.post(
  '/',
  [
    body('exchangeId').isMongoId().withMessage('Invalid exchange'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5').toInt(),
    body('feedback').optional().isString().trim().isLength({ max: 1000 }).withMessage('Feedback must be at most 1000 characters'),
  ],
  validate,
  c.createReview
);
export default router;
