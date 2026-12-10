import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';

export function ProtectedAdminRoute() {
  const { isAuthenticated, isLoading, user, logout } = useAdminAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-6 py-4 shadow-[0_2px_10px_rgba(80,40,20,0.08)]"
        >
          <Loader2
            className="h-5 w-5 animate-spin text-[#B85F38]"
            aria-hidden="true"
          />
          <span className="text-sm font-medium">
            Verifying Admin authorization...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.role !== 'ADMIN') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="alert"
          className="max-w-md rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center shadow-[0_2px_10px_rgba(80,40,20,0.08)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#F2D9C9] text-[#A8382A]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl text-[#2B1A12]">
            Admin access required
          </h1>
          <p className="mt-2 text-sm text-[#8A6A5C]">
            This standalone internal portal is restricted strictly to authorized
            HRIDAYA administrators.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={logout}
              className="cursor-pointer rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
            >
              Return to Admin Login
            </button>
            <Link
              to="/login"
              className="inline-flex items-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-5 py-2.5 text-xs font-semibold text-[#3A2016]"
            >
              Switch Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
