import { Router } from 'express';
import { body, param } from 'express-validator';
import * as c from '../controllers/userController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import validate from '../middleware/validate.js';
import { imageUpload } from '../middleware/upload.js';
import { LEVELS, AVAILABILITY, LEARNING_PREFERENCES, LEARNING_MODES } from '../models/index.js';

const router = Router();

const url = (f) => body(f).optional({ values: 'falsy' }).trim().isURL({ protocols: ['http', 'https'], require_protocol: true }).withMessage(`${f.split('.').pop()} must be a valid URL (https://...)`);
const stringArray = (f, max, itemMax = 40) => [
  body(f).optional().isArray({ max }).withMessage(`${f} must be a list of at most ${max} items`),
  body(`${f}.*`).optional().isString().trim().isLength({ min: 1, max: itemMax }).withMessage(`Each ${f} entry must be 1–${itemMax} characters`),
];

router.get('/', optionalAuth, c.searchUsers);
// All /me routes require login; the public profile at the end uses optional auth.
router.use('/me', protect);
router.get('/me/dashboard', c.getDashboard);
router.get('/me/progress', c.getProgress);
router.get('/me/skills', c.getMySkills);
router.patch('/me/timezone', c.updateTimezone);
router.put(
  '/me',
  [
    body('name').optional().trim().isLength({ min: 2, max: 60 }).withMessage('Name must be 2–60 characters'),
    body('bio').optional().isString().isLength({ max: 500 }).withMessage('Bio must be at most 500 characters'),
    body('location').optional().isString().trim().isLength({ max: 100 }),
    body('experienceLevel').optional().isIn(LEVELS).withMessage('Invalid experience level'),
    body('availability').optional().isArray(),
    body('availability.*').optional().isIn(AVAILABILITY).withMessage('Invalid availability option'),
    body('learningPreferences').optional().isArray(),
    body('learningPreferences.*').optional().isIn(LEARNING_PREFERENCES).withMessage('Invalid learning preference'),
    body('learningMode').optional().isIn(LEARNING_MODES).withMessage('Learning mode must be online, offline or both'),
    body('preferredCategories').optional().isArray({ max: 9 }).withMessage('Choose up to 9 categories'),
    body('preferredCategories.*').optional().isMongoId().withMessage('Invalid category'),
    body('preferences.theme.mode').optional().isIn(['light', 'dark', 'system']).withMessage('Theme must be light, dark or system'),
    body('preferences.theme.accent').optional({ values: 'falsy' }).matches(/^#[0-9a-fA-F]{6}$/).withMessage('Accent must be a hex colour'),
    ...stringArray('interests', 15),
    ...stringArray('languages', 10),
    url('socialLinks.github'), url('socialLinks.linkedin'), url('socialLinks.twitter'), url('socialLinks.website'),
  ],
  validate,
  c.updateMe
);
router.put('/me/avatar', imageUpload.single('profileImage'), c.updateAvatar);
router.delete('/me/avatar', c.removeAvatar);
router.post(
  '/me/skills',
  [
    body('type').isIn(['teach', 'learn']).withMessage('Type must be "teach" or "learn"'),
    body('skillId').optional().isMongoId().withMessage('Invalid skill'),
    body('name').optional().isString().trim().isLength({ min: 2, max: 60 }).withMessage('Skill name must be 2–60 characters'),
    body('proficiencyLevel').optional().isIn(LEVELS).withMessage('Invalid proficiency level'),
    body('notes').optional().isString().isLength({ max: 200 }),
  ],
  validate,
  c.addMySkill
);
router.put(
  '/me/skills/:id',
  [param('id').isMongoId(), body('proficiencyLevel').optional().isIn(LEVELS).withMessage('Invalid proficiency level'), body('notes').optional().isString().isLength({ max: 200 })],
  validate,
  c.updateMySkill
);
router.delete('/me/skills/:id', [param('id').isMongoId()], validate, c.removeMySkill);
router.get('/:id', optionalAuth, c.getUserProfile);

export default router;
