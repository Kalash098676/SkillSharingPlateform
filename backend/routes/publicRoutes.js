import { Router } from 'express';
import * as c from '../controllers/publicController.js';

const router = Router();
router.get('/stats', c.getPlatformStats);
router.get('/featured', c.getFeatured);
router.get('/testimonials', c.getTestimonials);
router.get('/theme', c.getTheme);
export default router;
