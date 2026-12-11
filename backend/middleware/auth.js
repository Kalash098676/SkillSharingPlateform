import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyToken } from '../utils/token.js';

/** Resolve a JWT to an active user document, or throw an ApiError. */
export async function authenticateToken(token) {
  if (!token) throw ApiError.unauthorized();
  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please log in again.');
  }
  const user = await User.findById(decoded.id);
  if (!user) throw ApiError.unauthorized('This account no longer exists.');
  if (user.status === 'suspended') throw ApiError.forbidden('Your account has been suspended. Please contact support.');
  if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime()) {
    throw ApiError.unauthorized('Your password was changed. Please log in again.');
  }
  return user;
}

export const protect = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.user = await authenticateToken(token);
  next();
});

/** Role is read from the DB-loaded user, never from the client or token payload. */
export const adminOnly = (req, _res, next) => {
  if (req.user?.role !== 'admin') return next(ApiError.forbidden('Admin access required'));
  next();
};

/** Attach req.user when a valid token is present, but allow anonymous access. */
export const optionalAuth = async (req, _res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next();
  try {
    req.user = await authenticateToken(header.slice(7));
  } catch {
    /* treat as anonymous */
  }
  next();
};
