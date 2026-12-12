import { Router } from 'express';
import { body, param } from 'express-validator';
import * as c from '../controllers/adminController.js';
import { protect, adminOnly } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { EXCHANGE_STATUS, MATCH_STATUS } from '../models/index.js';
import { AUTO_SESSION_LENGTHS } from '../models/Setting.js';
import * as m from '../controllers/adminMatchController.js';
import * as mt from '../controllers/adminMeetingController.js';

const router = Router();
// Every admin endpoint is authorized on the server from the DB-loaded role.
router.use(protect, adminOnly);
const id = [param('id').isMongoId().withMessage('Invalid id'), validate];

router.get('/overview', c.overview);
router.get('/analytics', c.analytics);

router.get('/users', c.listUsers);
router.get('/users/:id', id, c.getUser);
router.patch('/users/:id/status', id, [body('status').isIn(['active', 'suspended']).withMessage('Invalid status'), body('reason').optional().isString().isLength({ max: 300 })], validate, c.setUserStatus);

router.post('/categories', [body('name').trim().isLength({ min: 2, max: 50 }).withMessage('Name must be 2–50 characters'), body('description').optional().isLength({ max: 300 })], validate, c.createCategory);
router.put('/categories/:id', id, [body('name').optional().trim().isLength({ min: 2, max: 50 }), body('description').optional().isLength({ max: 300 })], validate, c.updateCategory);
router.delete('/categories/:id', id, c.deleteCategory);

router.get('/skills', c.listSkillsAdmin);
router.post('/skills', [body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2–60 characters'), body('categoryId').isMongoId().withMessage('Choose a category')], validate, c.createSkillAdmin);
router.put('/skills/:id', id, [body('name').optional().trim().isLength({ min: 2, max: 60 }), body('categoryId').optional().isMongoId()], validate, c.updateSkillAdmin);
router.delete('/skills/:id', id, c.removeSkillAdmin);

router.get('/exchanges', c.listExchangesAdmin);
router.get('/exchanges/:id', id, c.getExchangeAdmin);
router.patch(
  '/exchanges/:id/status',
  id,
  [
    body('status').isIn(EXCHANGE_STATUS).withMessage(`Status must be one of: ${EXCHANGE_STATUS.join(', ')}`),
    body('reason').isString().withMessage('A reason is required').trim().isLength({ min: 5, max: 500 }).withMessage('Reason must be 5–500 characters'),
  ],
  validate,
  c.updateExchangeStatusAdmin
);
router.get('/sessions', c.listSessionsAdmin);

// ---- Meeting management (metadata only; never chat, notes or files) ----
router.get('/meetings', mt.listMeetingsAdmin);
router.get('/meetings/:id', id, mt.getMeetingAdmin);
router.patch(
  '/meetings/:id/cancel',
  id,
  [body('reason').isString().withMessage('A reason is required').trim().isLength({ min: 5, max: 300 }).withMessage('Reason must be 5–300 characters')],
  validate,
  mt.cancelMeetingAdmin
);

router.get('/reports', c.listReports);
router.patch(
  '/reports/:id',
  id,
  [
    body('status').optional().isIn(['pending', 'investigating', 'resolved', 'dismissed']),
    body('action').optional().isIn(['none', 'warning', 'suspend']),
    body('adminNote').optional().isString().isLength({ max: 1000 }),
  ],
  validate,
  c.updateReport
);

router.get('/reviews', c.listReviewsAdmin);
router.delete('/reviews/:id', id, c.deleteReviewAdmin);

// ---- Match management ----
router.get('/matches', m.listMatchesAdmin);
router.get('/matches/:id', id, m.getMatchAdmin);
router.patch(
  '/matches/:id/status',
  id,
  [
    body('status').isIn(MATCH_STATUS).withMessage(`Status must be one of: ${MATCH_STATUS.join(', ')}`),
    body('reason').isString().withMessage('A reason is required').trim().isLength({ min: 5, max: 500 }).withMessage('Reason must be 5–500 characters'),
    body('override').optional().isBoolean().withMessage('override must be true or false').toBoolean(),
  ],
  validate,
  m.updateMatchStatusAdmin
);
router.post(
  '/matches/:id/notify',
  id,
  [
    body('target').isIn(['user1', 'user2', 'both']).withMessage('Choose who to notify'),
    body('title').isString().trim().isLength({ min: 3, max: 120 }).withMessage('Title must be 3–120 characters'),
    body('message').isString().trim().isLength({ min: 3, max: 500 }).withMessage('Message must be 3–500 characters'),
  ],
  validate,
  m.notifyMatchMembers
);

router.get('/settings', c.getSettings);
router.put(
  '/settings',
  [
    body('allowRegistrations').optional().isBoolean().toBoolean(),
    body('announcement').optional().isString().isLength({ max: 300 }),
    body('reminderLeadMinutes').optional().isInt({ min: 5, max: 1440 }).toInt(),
    body('maxPendingRequests').optional().isInt({ min: 1, max: 200 }).toInt(),
    body('matchExpiryDays').optional().isInt({ min: 1, max: 90 }).toInt(),
    body('matchMinScore').optional().isInt({ min: 0, max: 100 }).toInt(),
    body('matchAlgorithm').optional().isIn(['rule-based-v2', 'skill-first', 'schedule-first', 'related-skills']).withMessage('Unknown matching algorithm'),
    body('autoScheduleFirstSession').optional().isBoolean().toBoolean(),
    body('autoScheduleLeadHours').optional().isInt({ min: 1, max: 168 }).withMessage('Earliest booking must be 1–168 hours from now').toInt(),
    body('autoScheduleSearchDays').optional().isInt({ min: 1, max: 30 }).withMessage('Search window must be 1–30 days').toInt(),
    body('autoScheduleDurationMinutes').optional().isIn(AUTO_SESSION_LENGTHS.map(String)).withMessage('Session length must be 30, 45, 60, 90 or 120 minutes').toInt(),
    body('autoConfirmManualSessions').optional().isBoolean().toBoolean(),
    body('theme').optional().isObject(),
    ...['primary', 'secondary', 'accent', 'background', 'card', 'darkBackground', 'darkCard'].map((k) =>
      body(`theme.${k}`).optional().matches(/^#[0-9a-fA-F]{6}$/).withMessage(`${k} must be a hex colour like #5145CD`)
    ),
  ],
  validate,
  c.updateSettings
);

export default router;
