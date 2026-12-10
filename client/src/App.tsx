import { Navigate, Route, Routes } from 'react-router-dom';
import { DonorDashboard, DonorOnboardingPage } from './features/donor/d-index';
import { AdminVerificationPage } from './features/institution/i-AdminVerificationPage';
import { InstitutionCreateNeedPage } from './features/institution/i-InstitutionCreateNeedPage';
import { InstitutionDashboardPage } from './features/institution/i-InstitutionDashboardPage';
import { InstitutionDashboardPreviewPage } from './features/institution/i-InstitutionDashboardPreviewPage';
import { InstitutionDonationDetailPage } from './features/institution/i-InstitutionDonationDetailPage';
import { InstitutionDonationsPage } from './features/institution/i-InstitutionDonationsPage';
import { InstitutionEntryRedirect } from './features/institution/i-InstitutionEntryRedirect';
import { InstitutionFoodOffersPage } from './features/institution/i-InstitutionFoodOffersPage';
import { InstitutionHistoryPage } from './features/institution/i-InstitutionHistoryPage';
import { InstitutionNeedDetailPage } from './features/institution/i-InstitutionNeedDetailPage';
import { InstitutionNeedsPage } from './features/institution/i-InstitutionNeedsPage';
import { InstitutionOnboardingPage } from './features/institution/i-InstitutionOnboardingPage';
import { InstitutionPendingPage } from './features/institution/i-InstitutionPendingPage';
import { InstitutionProfilePage } from './features/institution/i-InstitutionProfilePage';
import { InstitutionRejectedPage } from './features/institution/i-InstitutionRejectedPage';
import { OfficerVerificationPage } from './features/institution/i-OfficerVerificationPage';
import { INSTITUTION_ROUTES } from './features/institution/i-institution.routes';
import { RestaurantApplicationStatusPage } from './features/restaurant/pages/r-application-status';
import { RestaurantOnboardingPage } from './features/restaurant/pages/r-onboarding';
import { RestaurantRoutes } from './features/restaurant/r-routes';
import { HealthStatus } from './pages/HealthStatus';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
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
          path={INSTITUTION_ROUTES.DASHBOARD_PREVIEW}
          element={<InstitutionDashboardPreviewPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.REQUESTS}
          element={<InstitutionNeedsPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.REQUEST_NEW}
          element={<InstitutionCreateNeedPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.REQUEST_DETAIL}
          element={<InstitutionNeedDetailPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.DONATIONS}
          element={<InstitutionDonationsPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.DONATION_DETAIL}
          element={<InstitutionDonationDetailPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.OFFERS}
          element={<InstitutionFoodOffersPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.HISTORY}
          element={<InstitutionHistoryPage />}
        />
        <Route
          path={INSTITUTION_ROUTES.PROFILE}
          element={<InstitutionProfilePage />}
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
        <Route path="/donor" element={<DonorDashboard />} />
        <Route
          path="/donor/dashboard"
          element={<Navigate to="/donor" replace />}
        />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={['DONOR']} />}>
        <Route path="/donor/onboarding" element={<DonorOnboardingPage />} />
      </Route>

      <Route
        path="/restaurant/onboarding"
        element={<RestaurantOnboardingPage />}
      />
      <Route
        element={
          <ProtectedRoute allowedRoles={['RESTAURANT_REPRESENTATIVE']} />
        }
      >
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
        <Route
          path="/restaurant/dashboard"
          element={<Navigate to="/restaurant" replace />}
        />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedRoles={['ADMIN']} />
        }
      >
        <Route
          path="/admin/verification"
          element={<AdminVerificationPage />}
        />
      </Route>

      <Route
        element={
          <ProtectedRoute allowedRoles={['VERIFICATION_OFFICER']} />
        }
      >
        <Route
          path="/officer/verification"
          element={<OfficerVerificationPage />}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
