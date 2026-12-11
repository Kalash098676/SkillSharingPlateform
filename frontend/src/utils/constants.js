export const LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export const AVAILABILITY = [
  { value: 'weekday-mornings', label: 'Weekday mornings' },
  { value: 'weekday-afternoons', label: 'Weekday afternoons' },
  { value: 'weekday-evenings', label: 'Weekday evenings' },
  { value: 'weekend-mornings', label: 'Weekend mornings' },
  { value: 'weekend-afternoons', label: 'Weekend afternoons' },
  { value: 'weekend-evenings', label: 'Weekend evenings' },
];

export const LEARNING_PREFERENCES = [
  { value: 'video-call', label: 'Video call' },
  { value: 'text-chat', label: 'Text chat' },
  { value: 'screen-sharing', label: 'Screen sharing' },
  { value: 'project-based', label: 'Project-based' },
  { value: 'in-person', label: 'In person' },
];

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'harassment', label: 'Harassment or abuse' },
  { value: 'inappropriate-content', label: 'Inappropriate content' },
  { value: 'fake-profile', label: 'Fake profile' },
  { value: 'no-show', label: 'Repeatedly missed sessions' },
  { value: 'other', label: 'Other' },
];

export const labelOf = (list, value) => list.find((x) => x.value === value)?.label || value;

// Exchange statuses. "accepted" is the one value behind the "Active" label shown to members.
export const EXCHANGE_STATUS_LABELS = {
  pending: 'Pending',
  accepted: 'Accepted (Active)',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

// Mirrors the server's ADMIN_EXCHANGE_TRANSITIONS (the server is the authority and re-validates).
export const ADMIN_EXCHANGE_TRANSITIONS = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['completed', 'cancelled', 'rejected'],
  completed: ['pending'],
  rejected: ['pending'],
  cancelled: ['pending'],
};

export const LEARNING_MODES = [
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline (in person)' },
  { value: 'both', label: 'Online & offline' },
];

// Two-sided match lifecycle (server is the authority: see backend/models/constants.js).
export const MATCH_STATUS_LABELS = {
  pending: 'Pending',
  awaiting_confirmation: 'Awaiting Confirmation',
  confirmed: 'Confirmed',
  active: 'Active',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
};
export const MATCH_STATUSES = Object.keys(MATCH_STATUS_LABELS);
export const MATCH_RESPONSE_LABELS = { pending: 'No response yet', accepted: 'Accepted', rejected: 'Declined' };

// Mirrors the server's ADMIN_MATCH_TRANSITIONS (re-validated on the server).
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

// Accent presets for members: each keeps button text and links at ≥ 4.5:1 in both modes.
export const ACCENT_PRESETS = [
  { value: '', label: 'Platform default' },
  { value: '#5145CD', label: 'Indigo' },
  { value: '#7C3AED', label: 'Violet' },
  { value: '#2563EB', label: 'Blue' },
  { value: '#0F766E', label: 'Teal' },
  { value: '#15803D', label: 'Green' },
  { value: '#BE185D', label: 'Pink' },
  { value: '#C2410C', label: 'Orange' },
];
