import cors from 'cors';
import express, { Application } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import authRoutes from './routes/auth.routes';
import healthRoutes from './routes/health.routes';
import communityRoutes from './features/donor/d-community.routes';
import donationRoutes from './features/donor/d-donation.routes';
import donorRoutes from './features/donor/d-donor.routes';
import needRoutes from './features/donor/d-need.routes';

export function createApp(): Application {
  const app = express();

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === env.FRONTEND_URL) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/needs', needRoutes);
  app.use('/api/donations', donationRoutes);
  app.use('/api/communities', communityRoutes);
  app.use('/api/donor', donorRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
