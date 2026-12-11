import mongoose from 'mongoose';

let supported;

/** Transactions need a replica set or sharded cluster (Atlas always is; a bare local mongod is not). */
export async function transactionsSupported() {
  if (supported !== undefined) return supported;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    supported = false;
  }
  if (!supported) console.warn('MongoDB transactions unavailable (standalone server); using compensating writes instead.');
  return supported;
}

/**
 * Run fn(session) inside a transaction when available, otherwise fn(null).
 * Callers must pass `{ session }` to every write so they commit or roll back together.
 */
export async function runInTransaction(fn) {
  if (!(await transactionsSupported())) return fn(null);
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
