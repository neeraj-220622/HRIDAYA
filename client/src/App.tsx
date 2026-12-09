import { Navigate, Route, Routes } from 'react-router-dom';
import { Home } from './pages/Home';
import { HealthStatus } from './pages/HealthStatus';
import { Register } from './pages/Register';
import { Login } from './pages/Login';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { RestaurantApplicationStatusPage } from './features/restaurant/pages/r-application-status';
import { RestaurantOnboardingPage } from './features/restaurant/pages/r-onboarding';
import { RestaurantRoutes } from './features/restaurant/r-routes';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route
        path="/restaurant/onboarding"
        element={<RestaurantOnboardingPage />}
      />
      <Route element={<ProtectedRoute allowedRoles={['RESTAURANT_REPRESENTATIVE']} />}>
        <Route
          path="/restaurant/status"
          element={<RestaurantApplicationStatusPage />}
        />
        {import.meta.env.DEV && (
          <Route
            path="/restaurant/preview/*"
            element={<RestaurantRoutes previewMode />}
          />
        )}
        <Route path="/restaurant/*" element={<RestaurantRoutes />} />
      </Route>
      <Route path="/dev/health" element={<HealthStatus />} />
      <Route path="/health" element={<HealthStatus />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
