import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedAdminRoute } from './components/layout/ProtectedAdminRoute';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { DonationsPage } from './pages/DonationsPage';
import { FieldOfficersPage } from './pages/FieldOfficersPage';
import { InstitutionsPage } from './pages/InstitutionsPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { RestaurantsPage } from './pages/RestaurantsPage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersPage } from './pages/UsersPage';
import { ImpactTrackPage } from './pages/ImpactTrackPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AdminLoginPage />} />
      <Route element={<ProtectedAdminRoute />}>
        <Route element={<AdminLayout />}>
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/institutions" element={<InstitutionsPage />} />
          <Route path="/restaurants" element={<RestaurantsPage />} />
          <Route path="/field-officers" element={<FieldOfficersPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/needs" element={<DonationsPage defaultTab="needs" />} />
          <Route path="/donations" element={<DonationsPage defaultTab="donations" />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/impacttrack" element={<ImpactTrackPage />} />
          <Route path="/profile" element={<SettingsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/overview" replace />} />
    </Routes>
  );
}
