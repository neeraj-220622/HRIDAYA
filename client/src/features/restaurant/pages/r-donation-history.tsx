import { useState } from 'react';
import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RestaurantDonationCard } from '../components/r-donation-card';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantEmptyState, RestaurantSectionCard } from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';

type HistoryFilter = 'ALL' | 'COMPLETED' | 'CANCELLED' | 'CLOSED_OTHER';

export function RestaurantDonationHistoryPage() {
  const { basePath, donations } = useRestaurant();
  const [filter, setFilter] = useState<HistoryFilter>('ALL');

  const historyDonations = donations.filter((d) =>
    ['COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(d.status)
  );
  const visibleDonations = historyDonations.filter((d) => {
    if (filter === 'COMPLETED') return d.status === 'COMPLETED';
    if (filter === 'CANCELLED') return d.status === 'CANCELLED';
    if (filter === 'CLOSED_OTHER') {
      return d.status === 'REJECTED' || d.status === 'EXPIRED';
    }
    return true;
  });

  return (
    <RestaurantShell
      activeSection="history"
      title="Donation History"
      subtitle="Completed contributions, cancelled offers, and declined/expired records."
      backTo={basePath}
    >
      <div className="space-y-5">
        <RestaurantSectionCard className="p-4 sm:p-5">
          <div className="r-no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'ALL', label: `All (${historyDonations.length})` },
                {
                  id: 'COMPLETED',
                  label: `Completed (${historyDonations.filter((d) => d.status === 'COMPLETED').length})`,
                },
                {
                  id: 'CANCELLED',
                  label: `Cancelled (${historyDonations.filter((d) => d.status === 'CANCELLED').length})`,
                },
                {
                  id: 'CLOSED_OTHER',
                  label: `Declined / Expired (${historyDonations.filter((d) => d.status === 'REJECTED' || d.status === 'EXPIRED').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                  filter === tab.id
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </RestaurantSectionCard>

        {visibleDonations.length === 0 ? (
          <RestaurantEmptyState
            icon={History}
            title="No history records match this filter"
            description="Confirmed receipts, cancelled food offers, and declined/expired offers appear here."
            action={
              <Link
                to={`${basePath}/donations`}
                className="rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                View Active Donations
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {visibleDonations.map((donation) => (
              <RestaurantDonationCard key={donation.id} donation={donation} />
            ))}
          </div>
        )}
      </div>
    </RestaurantShell>
  );
}
