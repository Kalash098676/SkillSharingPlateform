import dotenv from 'dotenv';

dotenv.config();

const useMemoryDb = process.argv.includes('--memory-db') || process.env.USE_MEMORY_DB === 'true';

const required = ['JWT_SECRET', ...(useMemoryDb ? [] : ['MONGO_URI'])];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}. See .env.example`);
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}

const config = {
  env: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 5000,
  serverUrl: process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`,
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  mongoUri: process.env.MONGO_URI,
  useMemoryDb,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
  // Live study meetings (WebRTC). TURN credentials stay on the server and are handed only to
  // authenticated meeting participants, as short-lived credentials when TURN_SECRET is set.
  meeting: {
    // Base URL used to build meeting links; defaults to the first CLIENT_URL.
    baseUrl: (process.env.MEETING_BASE_URL || (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0]).trim().replace(/\/$/, ''),
    stunUrls: (process.env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302').split(',').map((s) => s.trim()).filter(Boolean),
    turnUrls: (process.env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean),
    turnSecret: process.env.TURN_SECRET || '', // coturn "use-auth-secret" / static-auth-secret (preferred)
    turnUsername: process.env.TURN_USERNAME || '', // or static long-term credentials
    turnCredential: process.env.TURN_CREDENTIAL || '',
    turnTtlSeconds: Number(process.env.TURN_TTL_SECONDS) || 4 * 3600,
    maxFileMb: Number(process.env.MEETING_MAX_FILE_MB) || 10,
  },
  // Timezone assumed for members whose browser timezone isn't known yet (auto-scheduling).
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'UTC',
  // Remind the partner about a session proposal still unanswered after this many hours (decimals allowed).
  proposalReminderHours: Number(process.env.PROPOSAL_REMINDER_HOURS) > 0 ? Number(process.env.PROPOSAL_REMINDER_HOURS) : 12,
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || 'SkillBridge <no-reply@skillbridge.app>',
  },
};

export default config;

// CLIENT_URL entries may use "*" as a wildcard inside the host name, e.g.
// https://skill-sharing-plateform-*-kalash-tyagi-s-projects.vercel.app (every Vercel deployment link).
const originMatchers = config.clientUrls.map((o) =>
  o.includes('*')
    ? new RegExp('^' + o.replace(/[.+?^${}()|[\]\\/]/g, '\\$&').replace(/\*/g, '[a-z0-9-]*') + '$', 'i')
    : o
);
export const isAllowedOrigin = (origin) =>
  !origin || originMatchers.some((m) => (typeof m === 'string' ? m === origin : m.test(origin)));
