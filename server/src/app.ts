import cors from 'cors';
import express, { Application } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import authRoutes from './routes/auth.routes';
import fieldOfficerRoutes from './routes/fieldOfficer.routes';
import healthRoutes from './routes/health.routes';
import restaurantRoutes from './routes/restaurant.routes';

export function createApp(): Application {
  const app = express();

  const allowedOrigins = new Set([env.FRONTEND_URL, env.FIELD_OFFICER_URL]);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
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
  app.use('/api/restaurants', restaurantRoutes);
  app.use('/api/field-officer', fieldOfficerRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
