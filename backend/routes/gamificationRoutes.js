import { Router } from 'express';
import * as c from '../controllers/leaderboardController.js';
import { protect } from '../middleware/auth.js';

const router = Router();
// Path-level protect (this router is mounted at "/", so router.use(protect) would leak onto other routes).
router.get('/leaderboard', protect, c.getLeaderboard);
router.get('/badges', protect, c.getBadges);
export default router;
