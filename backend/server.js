import http from 'http';
import config, { isAllowedOrigin } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import app from './app.js';
import { initSocket } from './services/socketService.js';
import { startReminderScheduler } from './services/reminderService.js';
import { ensureBaseData, ensureAdmin } from './utils/seedData.js';
import { resetMeetingPresence, ensureMeetingsForActiveSessions } from './services/meetingService.js';

async function start() {
  await connectDB();
  await ensureBaseData({ withDemo: config.useMemoryDb });
  await ensureAdmin();
  await resetMeetingPresence();
  await ensureMeetingsForActiveSessions();

  const server = http.createServer(app);
  initSocket(server, (origin, cb) => cb(null, isAllowedOrigin(origin)));
  const reminderTimer = startReminderScheduler();

  server.listen(config.port, () => {
    console.log(`SkillBridge API running on ${config.serverUrl} (${config.env})`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down...`);
    clearInterval(reminderTimer);
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
