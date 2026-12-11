import mongoose from 'mongoose';
import { LEVELS } from './constants.js';

const userSkillSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    skill: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true },
    type: { type: String, enum: ['teach', 'learn'], required: true },
    proficiencyLevel: { type: String, enum: LEVELS, default: 'beginner' },
    notes: { type: String, maxlength: 200, default: '' },
  },
  { timestamps: true }
);

userSkillSchema.index({ user: 1, skill: 1, type: 1 }, { unique: true });
userSkillSchema.index({ skill: 1, type: 1 });

export default mongoose.model('UserSkill', userSkillSchema);
