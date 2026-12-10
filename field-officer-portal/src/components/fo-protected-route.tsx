import { Loader2 } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function OfficerProtectedRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6E8DF] px-4 text-[#2B1A12]">
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] px-6 py-4 shadow-sm"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#B85F38]" aria-hidden="true" />
          <span className="text-sm font-medium">Verifying Field Officer session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user || user.role !== 'VERIFICATION_OFFICER') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
