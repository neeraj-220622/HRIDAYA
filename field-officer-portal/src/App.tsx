import { Navigate, Route, Routes } from 'react-router-dom';
import { OfficerProtectedRoute } from './components/fo-protected-route';
import { OfficerAssignmentsPage } from './pages/fo-assignments';
import { OfficerChecklistPage } from './pages/fo-checklist';
import { OfficerDashboardPage } from './pages/fo-dashboard';
import { OfficerEvidencePage } from './pages/fo-evidence';
import { OfficerHistoryPage } from './pages/fo-history';
import { OfficerInstitutionDetailsPage } from './pages/fo-institution-details';
import { OfficerLoginPage } from './pages/fo-login';
import { OfficerProfilePage } from './pages/fo-profile';
import { OfficerRegisterPage } from './pages/fo-register';
import { OfficerReportDetailsPage } from './pages/fo-report-details';
import { OfficerReportPreviewPage } from './pages/fo-report-preview';
import { OfficerVerifyEmailPage } from './pages/fo-verify-email';
import { OfficerVisitDetailsPage } from './pages/fo-visit-details';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<OfficerLoginPage />} />
      <Route path="/register" element={<OfficerRegisterPage />} />
      <Route path="/verify-email" element={<OfficerVerifyEmailPage />} />

      <Route element={<OfficerProtectedRoute />}>
        <Route path="/" element={<OfficerDashboardPage />} />
        <Route path="/assignments" element={<OfficerAssignmentsPage />} />
        <Route
          path="/assignments/:assignmentId"
          element={<OfficerInstitutionDetailsPage />}
        />
        <Route
          path="/assignments/:assignmentId/visit"
          element={<OfficerVisitDetailsPage />}
        />
        <Route path="/visits/:visitId/checklist" element={<OfficerChecklistPage />} />
        <Route path="/visits/:visitId/evidence" element={<OfficerEvidencePage />} />
        <Route
          path="/visits/:visitId/report-preview"
          element={<OfficerReportPreviewPage />}
        />
        <Route path="/history" element={<OfficerHistoryPage />} />
        <Route path="/history/:reportId" element={<OfficerReportDetailsPage />} />
        <Route path="/profile" element={<OfficerProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
