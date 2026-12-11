import { Router } from 'express';
import * as c from '../controllers/skillController.js';

// Public discovery endpoints (Explore page works for visitors too).
const router = Router();
router.get('/', c.listSkills);
router.get('/categories', c.getCategories);
router.get('/suggest', c.suggestSkills);
router.get('/:id', c.getSkill);
router.get('/:id/users', c.getSkillUsers);
export default router;
