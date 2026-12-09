import { useEffect, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RestaurantDonationCard } from '../components/r-donation-card';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantEmptyState, RestaurantSectionCard } from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';
import type { DonationFilterTab } from '../types/r-types';

type ActiveDonationTab = Exclude<DonationFilterTab, 'COMPLETED'>;

export function RestaurantMyDonationsPage({
  initialFilter = 'ALL',
  section = 'donations',
}: {
  initialFilter?: ActiveDonationTab;
  section?: 'donations' | 'updates';
}) {
  const { basePath, isPreviewMode, donations } = useRestaurant();
  const [activeTab, setActiveTab] = useState<ActiveDonationTab>(initialFilter);

  useEffect(() => {
    setActiveTab(initialFilter);
  }, [initialFilter]);

  const currentDonations = donations.filter((d) => d.status !== 'COMPLETED');
  const pendingDonations = currentDonations.filter(
    (d) => d.status === 'PENDING_APPROVAL'
  );
  const activeDonations = currentDonations.filter(
    (d) => d.status === 'ACCEPTED' || d.status === 'IN_PROGRESS'
  );

  const tabs: ReadonlyArray<{
    id: ActiveDonationTab;
    label: string;
    count: number;
  }> = [
    { id: 'ALL', label: 'All Active', count: currentDonations.length },
    { id: 'PENDING', label: 'Pending', count: pendingDonations.length },
    { id: 'ACTIVE', label: 'In Progress', count: activeDonations.length },
  ];

  const visibleDonations =
    activeTab === 'PENDING'
      ? pendingDonations
      : activeTab === 'ACTIVE'
        ? activeDonations
        : currentDonations;

  const pageTitle = section === 'updates' ? 'Donation Updates' : 'My Donations';
  const pageSubtitle = isPreviewMode
    ? 'Active demo contributions in progress (not live transactions).'
    : 'Track your current food contributions and fulfilment progress.';

  return (
    <RestaurantShell
      activeSection={section}
      title={pageTitle}
      subtitle={pageSubtitle}
      backTo={basePath}
    >
      <div className="space-y-5">
        <RestaurantSectionCard className="p-4 sm:p-5">
          <div className="r-no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                    active
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF]/70 text-[#2B1A12] hover:bg-[#F2D9C9]'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </RestaurantSectionCard>

        {visibleDonations.length === 0 ? (
          <RestaurantEmptyState
            icon={PackageCheck}
            title="No active donations"
            description="You have no active or pending donations in this view. Explore open institution food requests to contribute."
            action={
              <Link
                to={`${basePath}/explore`}
                className="rounded-full bg-[#3A2016] px-5 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
              >
                Explore Food Requests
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
