import mongoose from 'mongoose';

const badgeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    icon: { type: String, default: 'Award' }, // lucide-react icon name
    pointsRequired: { type: Number, default: 0 },
    // How the badge is earned. metric is one of the stats computed in gamificationService.
    criteria: {
      metric: {
        type: String,
        enum: ['exchangesCompleted', 'sessionsTaught', 'sessionsLearned', 'sessionsCompleted', 'points'],
        required: true,
      },
      threshold: { type: Number, required: true, min: 1 },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Badge', badgeSchema);
