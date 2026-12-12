import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/auth';

export interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  redirectTo?: string;
}

export function ProtectedRoute({
  allowedRoles,
  redirectTo = '/login',
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-6 py-4 shadow-[0_2px_10px_rgba(80,40,20,0.08)]"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
          <span className="text-sm font-medium">Checking your HRIDAYA session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={redirectTo} replace state={{ from: location }} />;
  }

  if (user.emailVerified === false) {
    return (
      <Navigate
        to={`/verify-email?email=${encodeURIComponent(user.email)}`}
        replace
        state={{ from: location }}
      />
    );
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="alert"
          className="max-w-md rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center shadow-[0_2px_10px_rgba(80,40,20,0.08)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#F2D9C9] text-[#A8382A]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl text-[#2B1A12]">Access restricted</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8A6A5C]">
            Your account does not have permission to view this page.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
          >
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
