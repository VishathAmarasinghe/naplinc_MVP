import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import { colorPalettesRoutes } from './modules/colorPalettes/colorPalettes.routes';
import { fontCombosRoutes } from './modules/fontCombos/fontCombos.routes';

const app = express();

const parseAllowedOrigins = (): string[] => {
  const csv =
    process.env.FRONTEND_URLS || process.env.FRONTEND_URL || 'http://localhost:3001';
  return csv
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

const allowedOrigins = parseAllowedOrigins();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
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
  })
);

app.use(morgan('dev'));
app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'UP',
    service: 'carousel-maker-api',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/color-palettes', colorPalettesRoutes);
app.use('/api/font-combos', fontCombosRoutes);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal Server Error';
  console.error(err);
  res.status(500).json({ error: message });
});

export default app;
