import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RestaurantDonationCard } from '../components/r-donation-card';
import { RestaurantShell } from '../components/r-shell';
import { RestaurantEmptyState } from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';

export function RestaurantDonationHistoryPage() {
  const { basePath, isPreviewMode, donations } = useRestaurant();

  const completedDonations = donations.filter((d) => d.status === 'COMPLETED');

  return (
    <RestaurantShell
      activeSection="history"
      title="Donation History"
      subtitle={
        isPreviewMode
          ? 'Completed demo contributions and fulfilled deliveries.'
          : 'Completed contributions and fulfilled deliveries.'
      }
      backTo={basePath}
    >
      {completedDonations.length === 0 ? (
        <RestaurantEmptyState
          icon={History}
          title="No completed donations yet"
          description="Completed contributions and fulfilled deliveries will appear here once an institution confirms receipt."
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
          {completedDonations.map((donation) => (
            <RestaurantDonationCard key={donation.id} donation={donation} />
          ))}
        </div>
      )}
    </RestaurantShell>
  );
}
