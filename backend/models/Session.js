import mongoose from 'mongoose';
import { SESSION_STATUS } from './constants.js';

const sessionSchema = new mongoose.Schema(
  {
    exchangeRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeRequest', required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, maxlength: 1000, default: '' },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    skill: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true },
    scheduledDate: { type: Date, required: true }, // start date-time
    duration: { type: Number, required: true, min: 15, max: 240 }, // minutes
    endDate: { type: Date, required: true },
    meetingLink: { type: String, default: '' }, // optional external link entered by members
    meeting: { type: mongoose.Schema.Types.ObjectId, ref: 'Meeting' }, // built-in study room, created when the session starts
    status: { type: String, enum: SESSION_STATUS, default: 'proposed' },
    proposedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: Date,
    // Set when a participant actually starts the session; required before completion.
    startedAt: Date,
    startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Each participant confirms completion separately; the session completes when both have.
    completionConfirmedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    notes: [
      {
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        content: { type: String, required: true, trim: true, maxlength: 2000 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    feedback: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        rating: { type: Number, min: 1, max: 5, required: true },
        comment: { type: String, trim: true, maxlength: 1000, default: '' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    reminderSent: { type: Boolean, default: false },
    // When the current time was proposed (creation or reschedule); drives the "still waiting" reminder.
    proposedAt: { type: Date },
    // The partner was reminded once about the current pending proposal (reset when a new time is proposed).
    proposalReminderSentAt: { type: Date },
    // The start time the "session booked" notice was last sent for (no duplicate notices for one booking).
    bookedNoticeFor: { type: Date },
    // Booked by the system when the match was confirmed (see services/autoScheduleService.js).
    autoScheduled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

sessionSchema.pre('validate', function computeEnd() {
  if (this.scheduledDate && this.duration) {
    this.endDate = new Date(new Date(this.scheduledDate).getTime() + this.duration * 60000);
  }
});

sessionSchema.index({ teacher: 1, scheduledDate: 1 });
sessionSchema.index({ learner: 1, scheduledDate: 1 });
sessionSchema.index({ status: 1, scheduledDate: 1 });

export default mongoose.model('Session', sessionSchema);
