// Usage: npm run seed            -> categories, skills, badges, admin
//        npm run seed -- --demo  -> also creates 6 demo users (password Demo@1234)
import '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ensureBaseData, ensureAdmin, seedDemoUsers } from './seedData.js';

try {
  await connectDB();
  await ensureBaseData();
  await ensureAdmin();
  if (process.argv.includes('--demo')) {
    await seedDemoUsers();
    console.log('Demo users created (password: Demo@1234)');
  }
  console.log('Seed complete');
} catch (err) {
  console.error('Seed failed:', err);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
