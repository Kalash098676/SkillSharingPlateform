import { Router } from 'express';
import { body } from 'express-validator';
import * as c from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { imageUpload } from '../middleware/upload.js';
import { authLimiter, passwordResetLimiter } from '../middleware/rateLimit.js';

const router = Router();

const strongPassword = (field) =>
  body(field)
    .isLength({ min: 8, max: 128 }).withMessage('Password must be at least 8 characters')
    .matches(/[A-Za-z]/).withMessage('Password must contain a letter')
    .matches(/\d/).withMessage('Password must contain a number');

router.post(
  '/register',
  authLimiter,
  imageUpload.single('profileImage'),
  [
    body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2–60 characters'),
    body('email').trim().isEmail().withMessage('Please enter a valid email').normalizeEmail({ gmail_remove_dots: false }),
    strongPassword('password'),
    body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match'),
  ],
  validate,
  c.register
);
router.post(
  '/login',
  authLimiter,
  [body('email').trim().isEmail().withMessage('Please enter a valid email').normalizeEmail({ gmail_remove_dots: false }), body('password').notEmpty().withMessage('Password is required')],
  validate,
  c.login
);
router.get('/me', protect, c.me);
router.post('/logout', protect, c.logout);
router.post('/forgot-password', passwordResetLimiter, [body('email').trim().isEmail().withMessage('Please enter a valid email').normalizeEmail({ gmail_remove_dots: false })], validate, c.forgotPassword);
router.post(
  '/reset-password/:token',
  authLimiter,
  [strongPassword('password'), body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match')],
  validate,
  c.resetPassword
);
router.put(
  '/change-password',
  protect,
  authLimiter,
  [body('currentPassword').notEmpty().withMessage('Current password is required'), strongPassword('newPassword')],
  validate,
  c.changePassword
);

export default router;
