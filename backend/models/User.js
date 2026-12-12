import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { LEVELS, AVAILABILITY, LEARNING_PREFERENCES, LEARNING_MODES } from './constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    profileImage: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
    },
    bio: { type: String, maxlength: 500, default: '' },
    location: { type: String, maxlength: 100, default: '' },
    interests: [{ type: String, trim: true, lowercase: true, maxlength: 40 }],
    availability: [{ type: String, enum: AVAILABILITY }],
    // IANA timezone (e.g. Asia/Kolkata), detected from the browser. Turns availability slots into real times.
    timezone: { type: String, maxlength: 64, default: '' },
    experienceLevel: { type: String, enum: LEVELS, default: 'beginner' },
    languages: [{ type: String, trim: true, maxlength: 40 }],
    learningPreferences: [{ type: String, enum: LEARNING_PREFERENCES }],
    learningMode: { type: String, enum: LEARNING_MODES, default: 'online' },
    // Categories the member most wants to collaborate in (used by matching).
    preferredCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    preferences: {
      theme: {
        mode: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
        accent: { type: String, match: /^#[0-9a-fA-F]{6}$/, default: undefined },
      },
    },
    matchesGeneratedAt: Date,
    socialLinks: {
      github: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      twitter: { type: String, default: '' },
      website: { type: String, default: '' },
    },
    points: { type: Number, default: 0, min: 0 },
    streak: {
      current: { type: Number, default: 0 },
      longest: { type: Number, default: 0 },
      lastActiveDate: { type: String, default: null }, // YYYY-MM-DD (UTC)
    },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    suspendedReason: { type: String, default: '' },
    lastSeen: { type: Date, default: Date.now },
    passwordChangedAt: Date,
    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.index({ points: -1 });
userSchema.index({ averageRating: -1, ratingCount: -1 });
userSchema.index({ status: 1, role: 1 });
userSchema.index({ createdAt: -1 });

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.createPasswordResetToken = function createPasswordResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  this.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
  this.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  return token;
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.resetPasswordToken;
    delete ret.resetPasswordExpires;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('User', userSchema);
