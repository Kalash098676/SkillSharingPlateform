import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import config from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin / server-to-server requests (no Origin header) and configured clients.
      if (!origin || config.clientUrls.includes(origin)) return cb(null, true);
      cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
if (!config.isProd) app.use(morgan('dev'));

// Locally stored avatars (only used when Cloudinary isn't configured).
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d', index: false, dotfiles: 'deny' }));

app.use('/api', apiLimiter, routes);
app.get('/', (_req, res) => res.json({ name: 'SkillBridge API', docs: '/api/health' }));

app.use(notFound);
app.use(errorHandler);

export default app;
