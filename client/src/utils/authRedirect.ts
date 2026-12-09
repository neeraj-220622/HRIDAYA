import type { AuthUser } from '../types/auth';

export function getPostAuthRoute(user: AuthUser, fallbackPath?: string): string {
  if (user.role === 'RESTAURANT_REPRESENTATIVE') {
    if (!user.restaurantApplicationStatus) {
      return '/restaurant/onboarding';
    }
    if (user.restaurantApplicationStatus === 'APPROVED') {
      return '/restaurant';
    }
    return '/restaurant/status';
  }

  if (fallbackPath && fallbackPath !== '/login' && fallbackPath !== '/register') {
    return fallbackPath;
  }

  return '/';
}
