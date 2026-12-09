import { Navigate, Route, Routes } from 'react-router-dom';
import { InstitutionDashboardPage } from './features/institution/i-InstitutionDashboardPage';
import { InstitutionEntryRedirect } from './features/institution/i-InstitutionEntryRedirect';
import { InstitutionOnboardingPage } from './features/institution/i-InstitutionOnboardingPage';
import { InstitutionPendingPage } from './features/institution/i-InstitutionPendingPage';
import { InstitutionRejectedPage } from './features/institution/i-InstitutionRejectedPage';
import { INSTITUTION_ROUTES } from './features/institution/i-institution.routes';
import { HealthStatus } from './pages/HealthStatus';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { RoleDashboardPlaceholder } from './pages/RoleDashboardPlaceholder';
import { ProtectedRoute } from './routes/ProtectedRoute';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dev/health" element={<HealthStatus />} />
      <Route path="/health" element={<HealthStatus />} />

      <Route
        element={
          <ProtectedRoute allowedRoles={['INSTITUTION_REPRESENTATIVE']} />
        }
      >
        <Route
          path={INSTITUTION_ROUTES.ENTRY}
          element={<InstitutionEntryRedirect />}
        />
        <Route
          path={INSTITUTION_ROUTES.ONBOARDING}
          element={<InstitutionOnboardingPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.PENDING}
          element={<InstitutionPendingPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.DASHBOARD}
          element={<InstitutionDashboardPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.REJECTED}
          element={<InstitutionRejectedPage />}
        />
      </Route>

      <Route
        element={
          <ProtectedRoute
            allowedRoles={['DONOR', 'COMMUNITY_REPRESENTATIVE']}
          />
        }
      >
        <Route
          path="/donor/dashboard"
          element={<RoleDashboardPlaceholder area="donor" />}
        />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedRoles={['RESTAURANT_REPRESENTATIVE']} />
        }
      >
        <Route
          path="/restaurant/dashboard"
          element={<RoleDashboardPlaceholder area="restaurant" />}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
