import { Navigate } from 'react-router-dom';
import { AuthCard } from '../components/auth/AuthCard';
import { useAuth } from '../context/AuthContext';
import { getPostAuthRoute } from '../utils/authRedirect';

export function Register() {
  const { isAuthenticated, user } = useAuth();

  if (isAuthenticated && user && user.role === 'RESTAURANT_REPRESENTATIVE') {
    return <Navigate to={getPostAuthRoute(user)} replace />;
  }

  return <AuthCard mode="register" />;
}
