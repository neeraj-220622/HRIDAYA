import type {
  AuthUser,
  RestaurantApplicationStatus,
  UserRole,
} from '../types/auth';

type RoleTargetInput =
  | UserRole
  | Pick<AuthUser, 'role' | 'restaurantApplicationStatus'>;

export function getRestaurantHomePath(
  status?: RestaurantApplicationStatus | null
): string {
  if (!status) {
    return '/restaurant/onboarding';
  }
  if (status === 'APPROVED') {
    return '/restaurant';
  }
  return '/restaurant/status';
}

export function getRoleHomePath(userOrRole: RoleTargetInput): string {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole.role;
  const restaurantStatus =
    typeof userOrRole === 'string'
      ? undefined
      : userOrRole.restaurantApplicationStatus;

  switch (role) {
    case 'INSTITUTION_REPRESENTATIVE':
      return '/institution';
    case 'DONOR':
    case 'COMMUNITY_REPRESENTATIVE':
      return '/donor';
    case 'RESTAURANT_REPRESENTATIVE':
      return getRestaurantHomePath(restaurantStatus);
    case 'ADMIN':
      return '/admin/verification';
    case 'VERIFICATION_OFFICER':
      return '/officer/verification';
    default:
      return '/';
  }
}

export function resolvePostAuthPath(
  userOrRole: RoleTargetInput,
  fromPath?: string
): string {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole.role;

  if (!fromPath || fromPath === '/login' || fromPath === '/register' || fromPath === '/') {
    return getRoleHomePath(userOrRole);
  }

  if (fromPath.startsWith('/institution')) {
    return role === 'INSTITUTION_REPRESENTATIVE'
      ? fromPath
      : getRoleHomePath(userOrRole);
  }

  if (fromPath.startsWith('/donor')) {
    return role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE'
      ? fromPath
      : getRoleHomePath(userOrRole);
  }

  if (fromPath.startsWith('/restaurant')) {
    return role === 'RESTAURANT_REPRESENTATIVE'
      ? fromPath
      : getRoleHomePath(userOrRole);
  }

  if (fromPath.startsWith('/admin')) {
    return role === 'ADMIN' ? fromPath : getRoleHomePath(userOrRole);
  }

  if (fromPath.startsWith('/officer')) {
    return role === 'VERIFICATION_OFFICER'
      ? fromPath
      : getRoleHomePath(userOrRole);
  }

  return fromPath;
}
