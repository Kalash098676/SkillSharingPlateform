import rateLimit from 'express-rate-limit';

const opts = (windowMs, limit, message) => ({
  windowMs,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message },
});

export const apiLimiter = rateLimit(opts(15 * 60 * 1000, 1000, 'Too many requests, please slow down.'));
export const authLimiter = rateLimit(opts(15 * 60 * 1000, 30, 'Too many attempts. Please try again in 15 minutes.'));
export const passwordResetLimiter = rateLimit(opts(60 * 60 * 1000, 5, 'Too many reset requests. Try again later.'));
// Per member on authenticated routes (so people sharing a network don't share a budget), per IP otherwise.
export const writeLimiter = rateLimit({
  ...opts(60 * 1000, 60, 'You are doing that too often. Please wait a moment.'),
  keyGenerator: (req) => (req.user?._id ? `user:${req.user._id}` : req.ip),
});
