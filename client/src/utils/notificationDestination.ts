import type { SafeNotificationDto } from '../types/notification';

const CONTRIBUTION_EVENT_PREFIXES = ['CONTRIBUTION_', 'PICKUP_'] as const;

/**
 * Resolves a notification to an actionable frontend route, upgrading bare `/donor`
 * paths (including previously stored records) to tab/item deep links.
 */
export function resolveNotificationDestination(
  notif: Pick<
    SafeNotificationDto,
    'destinationPath' | 'eventType' | 'relatedContributionId' | 'relatedRequestId'
  >
): string | null {
  const rawPath = notif.destinationPath?.trim() || null;

  if (rawPath && rawPath !== '/donor' && rawPath !== '/donor/') {
    return rawPath;
  }

  if (notif.relatedContributionId) {
    return `/donor?tab=giving&donationId=${encodeURIComponent(notif.relatedContributionId)}`;
  }

  const isContributionEvent =
    CONTRIBUTION_EVENT_PREFIXES.some((prefix) => notif.eventType.startsWith(prefix)) ||
    notif.eventType === 'DONATION_DELIVERED' ||
    notif.eventType === 'RECEIPT_CONFIRMED';

  if (isContributionEvent) {
    return '/donor?tab=giving';
  }

  if (notif.eventType === 'REQUEST_EXPIRED') {
    return '/donor?tab=giving';
  }

  if (notif.relatedRequestId) {
    return `/donor?tab=explore&needId=${encodeURIComponent(notif.relatedRequestId)}`;
  }

  if (notif.eventType.startsWith('REQUEST_')) {
    return '/donor?tab=explore';
  }

  return rawPath;
}
