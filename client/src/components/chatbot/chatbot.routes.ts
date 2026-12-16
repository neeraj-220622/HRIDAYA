import type { UserRole } from '../../types/auth';

export interface ApprovedChatRoute {
  id: string;
  path: string;
  label: string;
  directNavigable: boolean;
  aliases: readonly string[];
}

export const ROLE_ALLOWED_ROUTES: Partial<
  Record<UserRole, readonly ApprovedChatRoute[]>
> = {
  DONOR: [
    { id: 'donor.home', path: '/donor', label: 'Home', directNavigable: true, aliases: ['home', 'dashboard'] },
    { id: 'donor.donate', path: '/donor?action=donate', label: 'Giving form', directNavigable: true, aliases: ['donate', 'donation form', 'direct offer'] },
    { id: 'donor.explore', path: '/donor?tab=explore', label: 'Explore needs', directNavigable: true, aliases: ['explore', 'needs', 'browse needs'] },
    { id: 'donor.nearby', path: '/donor?tab=explore&view=nearby', label: 'Nearby Institutions', directNavigable: true, aliases: ['nearby institutions', 'institutions near me'] },
    { id: 'donor.community', path: '/donor?tab=community', label: 'Community', directNavigable: true, aliases: ['community', 'drives'] },
    { id: 'donor.giving', path: '/donor?tab=giving', label: 'Giving history', directNavigable: true, aliases: ['giving', 'my donations', 'donation history'] },
    { id: 'donor.profile', path: '/donor?tab=profile', label: 'Profile', directNavigable: true, aliases: ['profile', 'my profile'] },
    { id: 'donor.preferences', path: '/donor?tab=profile&panel=preferences', label: 'Notification preferences', directNavigable: true, aliases: ['notification preferences', 'preferences'] },
    { id: 'donor.help_support', path: '/donor?tab=profile&panel=help', label: 'Help & Support', directNavigable: true, aliases: ['help', 'support', 'contact support', 'support ticket'] },
    { id: 'donor.verify', path: '/verification-partner', label: 'Verification workspace', directNavigable: true, aliases: ['verification'] },
    { id: 'donor.onboarding', path: '/donor/onboarding', label: 'Onboarding', directNavigable: true, aliases: ['onboarding'] },
  ],
  COMMUNITY_REPRESENTATIVE: [
    { id: 'comm.home', path: '/donor', label: 'Home', directNavigable: true, aliases: ['home', 'dashboard'] },
    { id: 'comm.donate', path: '/donor?action=donate', label: 'Giving form', directNavigable: true, aliases: ['donate', 'donation form'] },
    { id: 'comm.explore', path: '/donor?tab=explore', label: 'Explore needs', directNavigable: true, aliases: ['explore', 'needs'] },
    { id: 'comm.nearby', path: '/donor?tab=explore&view=nearby', label: 'Nearby Institutions', directNavigable: true, aliases: ['nearby institutions'] },
    { id: 'comm.community', path: '/donor?tab=community', label: 'Community', directNavigable: true, aliases: ['community', 'drives'] },
    { id: 'comm.giving', path: '/donor?tab=giving', label: 'Giving history', directNavigable: true, aliases: ['giving', 'my donations', 'donation history'] },
    { id: 'comm.profile', path: '/donor?tab=profile', label: 'Profile', directNavigable: true, aliases: ['profile'] },
    { id: 'comm.preferences', path: '/donor?tab=profile&panel=preferences', label: 'Notification preferences', directNavigable: true, aliases: ['notification preferences'] },
    { id: 'comm.help_support', path: '/donor?tab=profile&panel=help', label: 'Help & Support', directNavigable: true, aliases: ['help', 'support', 'contact support'] },
    { id: 'comm.verify', path: '/verification-partner', label: 'Verification workspace', directNavigable: true, aliases: ['verification'] },
  ],
  INSTITUTION_REPRESENTATIVE: [
    { id: 'inst.dashboard', path: '/institution/dashboard', label: 'Dashboard', directNavigable: true, aliases: ['dashboard', 'home'] },
    { id: 'inst.requests', path: '/institution/requests', label: 'Requests', directNavigable: true, aliases: ['requests', 'needs'] },
    { id: 'inst.request_new', path: '/institution/requests/new', label: 'Create a need', directNavigable: true, aliases: ['create need', 'new request'] },
    { id: 'inst.donations', path: '/institution/donations', label: 'Donations', directNavigable: true, aliases: ['donations', 'contributions'] },
    { id: 'inst.offers', path: '/institution/offers', label: 'Food offers', directNavigable: true, aliases: ['food offers', 'offers'] },
    { id: 'inst.history', path: '/institution/history', label: 'History', directNavigable: true, aliases: ['history'] },
    { id: 'inst.profile', path: '/institution/profile', label: 'Profile', directNavigable: true, aliases: ['profile'] },
    { id: 'inst.preferences', path: '/institution/profile?section=preferences', label: 'Preferences & Notifications', directNavigable: true, aliases: ['notification preferences'] },
    { id: 'inst.help_support', path: '/institution/profile?section=support', label: 'Help & Support', directNavigable: true, aliases: ['help', 'support', 'contact support'] },
    { id: 'inst.pending', path: '/institution/pending', label: 'Application status', directNavigable: true, aliases: ['status', 'verification status'] },
  ],
  RESTAURANT_REPRESENTATIVE: [
    { id: 'rest.dashboard', path: '/restaurant', label: 'Dashboard', directNavigable: true, aliases: ['dashboard', 'home'] },
    { id: 'rest.explore', path: '/restaurant/explore', label: 'Explore needs', directNavigable: true, aliases: ['explore', 'needs'] },
    { id: 'rest.search', path: '/restaurant/search', label: 'Search', directNavigable: true, aliases: ['search'] },
    { id: 'rest.offer_new', path: '/restaurant/offers/new', label: 'Create a food offer', directNavigable: true, aliases: ['create offer', 'food offer'] },
    { id: 'rest.donations', path: '/restaurant/donations', label: 'Donations', directNavigable: true, aliases: ['donations', 'my offers'] },
    { id: 'rest.history', path: '/restaurant/history', label: 'Donation history', directNavigable: true, aliases: ['history', 'donation history'] },
    { id: 'rest.updates', path: '/restaurant/updates', label: 'Updates', directNavigable: true, aliases: ['updates', 'notifications'] },
    { id: 'rest.profile', path: '/restaurant/profile', label: 'Profile', directNavigable: true, aliases: ['profile'] },
    { id: 'rest.help_support', path: '/restaurant/profile?section=help', label: 'Help & Support', directNavigable: true, aliases: ['help', 'support', 'contact support'] },
    { id: 'rest.status', path: '/restaurant/status', label: 'Application status', directNavigable: true, aliases: ['status'] },
  ],
};

export function getApprovedChatRoute(
  role: UserRole,
  route: string
): ApprovedChatRoute | null {
  return ROLE_ALLOWED_ROUTES[role]?.find((item) => item.path === route) ?? null;
}

export function isApprovedRoute(role: UserRole, route: string): boolean {
  return getApprovedChatRoute(role, route) !== null;
}
