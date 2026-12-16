import cors from 'cors';
import express, { Application } from 'express';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import authRoutes from './routes/auth.routes';
import fieldOfficerRoutes from './routes/fieldOfficer.routes';
import healthRoutes from './routes/health.routes';
import communityRoutes from './features/donor/d-community.routes';
import donationRoutes from './features/donor/d-donation.routes';
import donorRoutes from './features/donor/d-donor.routes';
import needRoutes from './features/donor/d-need.routes';
import institutionRoutes from './features/institution/i-institution.routes';
import verificationRoutes from './features/institution/i-verification.routes';
import adminRoutes from './features/admin/a-admin.routes';
import foodOfferRoutes from './features/restaurant/r-food-offer.routes';
import notificationRoutes from './features/notifications/notification.routes';
import pickupCoordinationRoutes from './routes/pickupCoordination.routes';
import restaurantRoutes from './routes/restaurant.routes';
import supportRoutes from './features/support/support.routes';
import chatbotRoutes from './features/chatbot/chatbot.routes';
import verificationPartnerRoutes from './features/institution/i-verification-partner.routes';

export function createApp(): Application {
  const app = express();
  const allowedOrigins = new Set([
    env.FRONTEND_URL,
    env.ADMIN_PORTAL_URL,
    env.FIELD_OFFICER_URL,
  ]);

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
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    })
  );

  app.use(express.json());

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/institutions', institutionRoutes);
  app.use('/api/verification-partners', verificationPartnerRoutes);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/restaurants', restaurantRoutes);
  app.use('/api/food-offers', foodOfferRoutes);
  app.use('/api/needs', needRoutes);
  app.use('/api/donations', donationRoutes);
  app.use('/api/communities', communityRoutes);
  app.use('/api/donor', donorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/field-officer', fieldOfficerRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/pickup', pickupCoordinationRoutes);
  app.use('/api/support', supportRoutes);
  app.use('/api/chatbot', chatbotRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
