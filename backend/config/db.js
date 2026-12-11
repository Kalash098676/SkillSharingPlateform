import dns from 'dns';
import mongoose from 'mongoose';
import config from './env.js';

// mongodb+srv:// URIs need a DNS SRV lookup. Some home routers answer SRV queries very slowly
// (~5 s per lookup), which delays every startup. Use public resolvers instead; override with
// DNS_SERVERS=ip1,ip2 in .env, or DNS_SERVERS=system to keep the OS resolver.
const dnsServers = (process.env.DNS_SERVERS || '8.8.8.8,1.1.1.1').trim();
if (dnsServers.toLowerCase() !== 'system') {
  dns.setServers(dnsServers.split(',').map((s) => s.trim()).filter(Boolean));
}

let memoryServer = null;

export async function connectDB() {
  mongoose.set('strictQuery', true);
  let uri = config.mongoUri;

  if (config.useMemoryDb) {
    // Dev-only: in-memory MongoDB so the app runs without Atlas. A single-node replica set
    // is used (like Atlas) so multi-document transactions work.
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    uri = memoryServer.getUri('skillbridge');
    console.log('Using in-memory MongoDB (data is lost on restart)');
  }

  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
  mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export async function disconnectDB() {
  await mongoose.connection.close();
  if (memoryServer) await memoryServer.stop();
}
