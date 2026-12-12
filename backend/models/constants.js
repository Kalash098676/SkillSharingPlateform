export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const AVAILABILITY = [
  'weekday-mornings',
  'weekday-afternoons',
  'weekday-evenings',
  'weekend-mornings',
  'weekend-afternoons',
  'weekend-evenings',
];
export const LEARNING_PREFERENCES = ['video-call', 'text-chat', 'screen-sharing', 'project-based', 'in-person'];
export const EXCHANGE_STATUS = ['pending', 'accepted', 'rejected', 'cancelled', 'completed'];
export const SESSION_STATUS = ['proposed', 'scheduled', 'rejected', 'cancelled', 'completed'];
export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate-content', 'fake-profile', 'no-show', 'other'];
export const NOTIFICATION_TYPES = [
  'exchange_request', 'exchange_accepted', 'exchange_rejected', 'exchange_cancelled', 'exchange_completed', 'exchange_status_changed',
  'message', 'session_proposed', 'session_updated', 'session_reminder', 'session_completed',
  'badge', 'review', 'points', 'system',
  'match_recommended', 'match_accepted', 'match_rejected', 'match_confirmed', 'match_cancelled', 'match_status_changed',
  'session_started', 'admin_message',
  'meeting_ready', 'meeting_joined', 'meeting_left', 'meeting_cancelled',
  'session_auto_scheduled',
];

// Live study meeting lifecycle: scheduled (room created) → waiting (one participant in) → live (both in) → completed / cancelled.
export const MEETING_STATUS = ['scheduled', 'waiting', 'live', 'completed', 'cancelled'];

// Status changes an admin may force, overriding the normal user workflow.
export const ADMIN_EXCHANGE_TRANSITIONS = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['completed', 'cancelled', 'rejected'],
  completed: ['pending'],
  rejected: ['pending'],
  cancelled: ['pending'],
};

// Learning mode a member prefers for sessions.
export const LEARNING_MODES = ['online', 'offline', 'both'];

// Two-sided match lifecycle.
export const MATCH_STATUS = ['pending', 'awaiting_confirmation', 'confirmed', 'active', 'completed', 'rejected', 'cancelled', 'expired'];
export const MATCH_OPEN_STATUS = ['pending', 'awaiting_confirmation', 'confirmed', 'active'];
export const MATCH_RESPONSE = ['pending', 'accepted', 'rejected'];

// Status changes an admin may make. Moving to confirmed without both acceptances requires an explicit override.
export const ADMIN_MATCH_TRANSITIONS = {
  pending: ['confirmed', 'rejected', 'cancelled'],
  awaiting_confirmation: ['confirmed', 'rejected', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  active: ['completed', 'cancelled'],
  completed: [],
  rejected: ['pending'],
  cancelled: ['pending'],
  expired: ['pending'],
};
