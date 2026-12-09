import type { UserRole } from '../types/auth';

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case 'INSTITUTION_REPRESENTATIVE':
      return '/institution';
    case 'DONOR':
    case 'COMMUNITY_REPRESENTATIVE':
      return '/donor/dashboard';
    case 'RESTAURANT_REPRESENTATIVE':
      return '/restaurant/dashboard';
    case 'ADMIN':
      return '/admin/verification';
    case 'VERIFICATION_OFFICER':
      return '/officer/verification';
    default:
      return '/';
  }
}

export function resolvePostAuthPath(
  role: UserRole,
  fromPath?: string
): string {
  if (!fromPath || fromPath === '/login' || fromPath === '/register' || fromPath === '/') {
    return getRoleHomePath(role);
  }

  if (fromPath.startsWith('/institution')) {
    return role === 'INSTITUTION_REPRESENTATIVE' ? fromPath : getRoleHomePath(role);
  }

  if (fromPath.startsWith('/donor')) {
    return role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE'
      ? fromPath
      : getRoleHomePath(role);
  }

  if (fromPath.startsWith('/restaurant')) {
    return role === 'RESTAURANT_REPRESENTATIVE' ? fromPath : getRoleHomePath(role);
  }

  if (fromPath.startsWith('/admin')) {
    return role === 'ADMIN' ? fromPath : getRoleHomePath(role);
  }

  if (fromPath.startsWith('/officer')) {
    return role === 'VERIFICATION_OFFICER' ? fromPath : getRoleHomePath(role);
  }

  return fromPath;
}
