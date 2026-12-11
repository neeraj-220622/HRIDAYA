import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { RestaurantProvider } from './data/r-restaurant-context';
import { useRestaurant } from './data/r-restaurant-context';
import { RestaurantCreateOfferPage } from './pages/r-create-offer';
import { RestaurantDashboardPage } from './pages/r-dashboard';
import { RestaurantDeliveryCoordinationPage } from './pages/r-delivery-coordination';
import { RestaurantDonateFoodPage } from './pages/r-donate-food';
import { RestaurantOfferDetailsPage } from './pages/r-offer-details';
import { RestaurantDonationHistoryPage } from './pages/r-donation-history';
import { RestaurantExploreRequestsPage } from './pages/r-explore-requests';
import { RestaurantFoodRequestDetailsPage } from './pages/r-food-request-details';
import { RestaurantInstitutionDetailsPage } from './pages/r-institution-details';
import { RestaurantMyDonationsPage } from './pages/r-my-donations';
import { RestaurantProfilePage } from './pages/r-profile';
import { RestaurantReviewDonationPage } from './pages/r-review-donation';
import { RestaurantSearchRequestsPage } from './pages/r-search-requests';
import './styles/r-restaurant.css';

function RestaurantApprovalGuard({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { restaurant, isLoadingRestaurant } = useRestaurant();

  if (user?.role === 'RESTAURANT_REPRESENTATIVE' && !isLoadingRestaurant) {
    if (!restaurant) {
      return <Navigate to="/restaurant/onboarding" replace />;
    }
    if (restaurant.applicationStatus !== 'APPROVED') {
      return <Navigate to="/restaurant/status" replace />;
    }
  }

  return <>{children}</>;
}

export function RestaurantRoutes() {
  const { user } = useAuth();

  if (user?.role === 'RESTAURANT_REPRESENTATIVE') {
    if (!user.restaurantApplicationStatus) {
      return <Navigate to="/restaurant/onboarding" replace />;
    }
    if (user.restaurantApplicationStatus !== 'APPROVED') {
      return <Navigate to="/restaurant/status" replace />;
    }
  }

  return (
    <RestaurantProvider>
      <RestaurantApprovalGuard>
        <Routes>
        <Route index element={<RestaurantDashboardPage />} />
        <Route path="explore" element={<RestaurantExploreRequestsPage />} />
        <Route path="search" element={<RestaurantSearchRequestsPage />} />
        <Route
          path="institutions/:institutionId"
          element={<RestaurantInstitutionDetailsPage />}
        />
        <Route
          path="requests/:requestId"
          element={<RestaurantFoodRequestDetailsPage />}
        />
        <Route path="offers/new" element={<RestaurantCreateOfferPage />} />
        <Route path="offers/:offerId" element={<RestaurantOfferDetailsPage />} />
        <Route path="donate/:requestId" element={<RestaurantDonateFoodPage />} />
        <Route
          path="donate/:requestId/review"
          element={<RestaurantReviewDonationPage />}
        />
        <Route
          path="donations"
          element={<RestaurantMyDonationsPage key="donations" />}
        />
        <Route path="history" element={<RestaurantDonationHistoryPage />} />
        <Route
          path="updates"
          element={
            <RestaurantMyDonationsPage
              key="updates"
              initialFilter="ACTIVE"
              section="updates"
            />
          }
        />
        <Route
          path="donations/:donationId"
          element={<RestaurantOfferDetailsPage />}
        />
        <Route
          path="donations/:donationId/delivery"
          element={<RestaurantDeliveryCoordinationPage />}
        />
        <Route path="profile" element={<RestaurantProfilePage />} />
        <Route
          path="*"
          element={<Navigate to="/restaurant" replace />}
        />
        </Routes>
      </RestaurantApprovalGuard>
    </RestaurantProvider>
  );
}
