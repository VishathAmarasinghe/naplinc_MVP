import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import authRoutes from './modules/auth/auth.routes';
import { authenticate } from './modules/auth/auth.middleware';
import { notificationsRoutes } from './modules/notifications/notifications.routes';
import { reviewRoutes } from './modules/approval/review.routes';
import workspaceRoutes from './modules/workspaces/workspaces.routes';
import { publicCanvasTemplatesRoutes } from './modules/canvasTemplates/canvasTemplates.routes';
import { config } from './shared/config';
import { configurePassport } from './shared/config/passport';

const app = express();

// Whose address counts for the rate limit. With 0, a sent X-Forwarded-For is ignored.
app.set('trust proxy', config.trustProxyHops);

const parseAllowedOrigins = (): string[] => {
  const csv = process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:3000';
  return csv
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const allowedOrigins = parseAllowedOrigins();

// Initialize Passport
configurePassport();

// Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors({
  origin: (origin, callback) => {
    // Allow server-to-server/non-browser requests (no Origin header).
    if (!origin) {
      callback(null, true);
      return;
    }
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes(normalized)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(passport.initialize());

// Public files (workspace images, etc.) — stored under `uploads/` at the project root
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/notifications', authenticate, notificationsRoutes);
app.use('/api/review', reviewRoutes);
app.use('/api/canvas-templates', publicCanvasTemplatesRoutes);

// Main Root / Health Check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'UP', timestamp: new Date(), message: 'Naplinc Backend is running smoothly.' });
});

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error', message: err.message });
});

export default app;
