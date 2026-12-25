import type { InstitutionApplication } from './i-institution.types';

export const INSTITUTION_ROUTES = {
  ENTRY: '/institution',
  ONBOARDING: '/institution/onboarding',
  PENDING: '/institution/pending',
  DASHBOARD: '/institution/dashboard',
  REQUESTS: '/institution/requests',
  REQUEST_NEW: '/institution/requests/new',
  REQUEST_DETAIL: '/institution/requests/:requestId',
  DONATIONS: '/institution/donations',
  DONATION_DETAIL: '/institution/donations/:donationId',
  OFFERS: '/institution/offers',
  HISTORY: '/institution/history',
  IMPACTTRACK: '/institution/impacttrack',
  IMPACTTRACK_REPORT: '/institution/impacttrack/reports/:reportId',
  PROFILE: '/institution/profile',
  REJECTED: '/institution/rejected',
} as const;

export function getInstitutionRouteForApplication(
  application: InstitutionApplication | null
): string {
  if (!application || application.verificationStatus === 'NOT_SUBMITTED') {
    return INSTITUTION_ROUTES.ONBOARDING;
  }

  switch (application.verificationStatus) {
    case 'APPROVED':
      return INSTITUTION_ROUTES.DASHBOARD;
    case 'REJECTED':
      return INSTITUTION_ROUTES.REJECTED;
    case 'PENDING':
    case 'UNDER_REVIEW':
    default:
      return INSTITUTION_ROUTES.PENDING;
  }
}
