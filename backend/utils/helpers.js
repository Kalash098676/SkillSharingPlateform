import mongoose from 'mongoose';

export function getPagination(query, defaultLimit = 12, maxLimit = 50) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginated(items, total, { page, limit }) {
  return { items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
}

export const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const isValidId = (id) => mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);

export const sameId = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);

export const dayKey = (date = new Date()) => new Date(date).toISOString().slice(0, 10);

export const startOfMonth = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** Pick only allowed keys from an object (mass-assignment protection). */
export function pick(obj, keys) {
  return keys.reduce((acc, k) => {
    if (obj[k] !== undefined) acc[k] = obj[k];
    return acc;
  }, {});
}

/** Profile completion percentage, based on fields a good exchange profile needs. */
export function profileCompletion(user, teachCount = 0, learnCount = 0) {
  const checks = [
    Boolean(user.profileImage?.url),
    Boolean(user.bio && user.bio.length >= 20),
    Boolean(user.location),
    (user.interests || []).length > 0,
    (user.availability || []).length > 0,
    (user.languages || []).length > 0,
    (user.learningPreferences || []).length > 0,
    teachCount > 0,
    learnCount > 0,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
