import mongoose from 'mongoose';

const hex = /^#[0-9a-fA-F]{6}$/;
export const AUTO_SESSION_LENGTHS = [30, 45, 60, 90, 120];

// Singleton platform settings document managed from the admin panel.
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'platform', unique: true },
    allowRegistrations: { type: Boolean, default: true },
    announcement: { type: String, maxlength: 300, default: '' },
    reminderLeadMinutes: { type: Number, default: 60, min: 5, max: 1440 },
    maxPendingRequests: { type: Number, default: 20, min: 1, max: 200 },
    // Matching
    matchExpiryDays: { type: Number, default: 14, min: 1, max: 90 },
    matchMinScore: { type: Number, default: 45, min: 0, max: 100 },
    // Which matching algorithm scores new matches (see services/matchingService.js ALGORITHMS).
    matchAlgorithm: { type: String, enum: ['rule-based-v2', 'skill-first', 'schedule-first', 'related-skills'], default: 'rule-based-v2' },
    // Book the first study session automatically as soon as a match is confirmed.
    autoScheduleFirstSession: { type: Boolean, default: true },
    // How the automatic first session is booked (see services/autoScheduleService.js).
    autoScheduleLeadHours: { type: Number, default: 24, min: 1, max: 168 }, // earliest start, hours from now
    autoScheduleSearchDays: { type: Number, default: 14, min: 1, max: 30 }, // how far ahead to look for a common slot
    autoScheduleDurationMinutes: {
      type: Number,
      default: 60,
      validate: { validator: (v) => AUTO_SESSION_LENGTHS.includes(v), message: 'Session length must be 30, 45, 60, 90 or 120 minutes' },
    },
    // Confirm a member-scheduled session straight away when it falls inside the partner's saved availability.
    autoConfirmManualSessions: { type: Boolean, default: false },
    // Global theme (members can still pick light/dark and a personal accent)
    theme: {
      primary: { type: String, match: hex, default: '#5145CD' },
      secondary: { type: String, match: hex, default: '#3B82F6' },
      accent: { type: String, match: hex, default: '#8B5CF6' },
      background: { type: String, match: hex, default: '#F8FAFC' },
      card: { type: String, match: hex, default: '#FFFFFF' },
      darkBackground: { type: String, match: hex, default: '#111827' },
      darkCard: { type: String, match: hex, default: '#1F2937' },
    },
  },
  { timestamps: true }
);

settingSchema.statics.get = async function getSettings() {
  return (await this.findOne({ key: 'platform' })) || this.create({ key: 'platform' });
};

export default mongoose.model('Setting', settingSchema);
