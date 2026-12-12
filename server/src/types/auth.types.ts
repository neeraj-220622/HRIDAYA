import { RestaurantApplicationStatus } from '../models/restaurant.model';
import { UserRole } from '../models/user.model';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
  restaurantApplicationStatus?: RestaurantApplicationStatus | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
