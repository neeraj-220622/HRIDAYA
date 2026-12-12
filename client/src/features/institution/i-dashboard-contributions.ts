import type { DashboardContributionSummary } from './i-institution.types';

export function getLatestDashboardContributions(
  contributions: DashboardContributionSummary[]
): DashboardContributionSummary[] {
  return [...contributions]
    .sort((a, b) => {
      const aCreatedAt = Date.parse(a.createdAt);
      const bCreatedAt = Date.parse(b.createdAt);
      return (Number.isFinite(bCreatedAt) ? bCreatedAt : 0) -
        (Number.isFinite(aCreatedAt) ? aCreatedAt : 0);
    })
    .slice(0, 2);
}
