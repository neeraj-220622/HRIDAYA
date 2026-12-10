import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function OfficerProtectedRoute() {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated || !user || user.role !== 'VERIFICATION_OFFICER') {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
