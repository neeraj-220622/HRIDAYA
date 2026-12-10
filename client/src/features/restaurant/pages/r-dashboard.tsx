import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Compass,
  Eye,
  Gift,
  History,
  PackageCheck,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { RestaurantDonationCard } from '../components/r-donation-card';
import { RestaurantRequestCard } from '../components/r-request-card';
import { RestaurantShell } from '../components/r-shell';
import {
  RestaurantActionCard,
  RestaurantEmptyState,
  RestaurantSectionCard,
} from '../components/r-ui';
import { useRestaurant } from '../data/r-restaurant-context';

function getTimeBasedGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function RestaurantDashboardPage() {
  const {
    basePath,
    isPreviewMode,
    restaurantName,
    isLoadingRestaurant,
    restaurantError,
    refreshRestaurant,
    requests,
    donations,
  } = useRestaurant();

  const quickDonateTarget = `${basePath}/offers/new`;

  const recentDonations = donations.slice(0, 3);
  const featuredRequests = [...requests]
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 3);

  const greetingPrefix = getTimeBasedGreeting();

  return (
    <RestaurantShell activeSection="home" showBrandHeader>
      <div className="space-y-6">
        {restaurantError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#A8382A]/35 bg-[#FCF4EE] px-4 py-3 text-xs text-[#A8382A]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {restaurantError}
            </span>
            <button
              type="button"
              onClick={() => void refreshRestaurant()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#A8382A]/35 px-3 py-1 font-semibold hover:bg-[#A8382A]/10"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-[28px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 shadow-[0_6px_24px_rgba(58,32,22,0.06)] backdrop-blur-[2px] sm:p-8">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#E9B68F]/25"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 right-20 h-32 w-32 rounded-full bg-[#E9B68F]/20"
          />

          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
                Your Restaurant · A Little From You
              </p>
              <h1 className="mt-2 font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
                {greetingPrefix},{' '}
                {isLoadingRestaurant ? 'loading restaurant...' : `${restaurantName}!`}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#8A6A5C] sm:text-[15px]">
                Turn your surplus food into meaningful contributions. Connect with
                institutions and help meet genuine community needs.
              </p>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E9B68F] bg-[#F6E8DF] px-3.5 py-1.5 text-xs font-semibold text-[#8F4322]">
              {isPreviewMode ? (
                <>
                  <Eye className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  <span>Preview Mode · Verification Pending</span>
                </>
              ) : (
                <>
                  <BadgeCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  <span>Verified Restaurant Partner</span>
                </>
              )}
            </span>
          </div>
        </section>

        {/* Four Quick-Action Cards */}
        <section
          aria-label="Quick actions"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <RestaurantActionCard
            to={`${basePath}/explore`}
            icon={Compass}
            title="Explore Food Requests"
            description="Discover verified institutions seeking food contributions."
            highlighted
          />
          <RestaurantActionCard
            to={quickDonateTarget}
            icon={PlusCircle}
            title="Donate Surplus Food"
            description="Share safe and eligible surplus food."
          />
          <RestaurantActionCard
            to={`${basePath}/donations`}
            icon={PackageCheck}
            title="My Donations"
            description="Track your contributions and fulfilment progress."
          />
          <RestaurantActionCard
            to={`${basePath}/history`}
            icon={History}
            title="Donation History"
            description="View previous contributions and completed deliveries."
          />
        </section>

        {/* Two-Column Dashboard Content Sections */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          {/* Left Card: Your Recent Donations */}
          <RestaurantSectionCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  Your Recent Donations
                </h2>
                <p className="mt-1 text-xs text-[#8A6A5C]">
                  {isPreviewMode
                    ? 'Sample demo contributions (not live transactions).'
                    : 'Your latest food offers and fulfilment status.'}
                </p>
              </div>
              <Link
                to={`${basePath}/donations`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#E9B68F]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <span>View all</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-5 space-y-3">
              {recentDonations.length === 0 ? (
                <RestaurantEmptyState
                  icon={Gift}
                  title="No donations recorded"
                  description={
                    isPreviewMode
                      ? 'No demo donations available.'
                      : 'Click + Create Food Offer above to publish surplus food for verified institutions.'
                  }
                  action={
                    !isPreviewMode ? (
                      <Link
                        to={`${basePath}/offers/new`}
                        className="rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38]"
                      >
                        Create Food Offer
                      </Link>
                    ) : undefined
                  }
                />
              ) : (
                recentDonations.map((donation) => (
                  <RestaurantDonationCard key={donation.id} donation={donation} />
                ))
              )}
            </div>
          </RestaurantSectionCard>

          {/* Right Card: Institutions Seeking Support */}
          <RestaurantSectionCard>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl text-[#2B1A12]">
                  Institutions Seeking Support
                </h2>
                <p className="mt-1 text-xs text-[#8A6A5C]">
                  {isPreviewMode
                    ? 'Sample requirements showing open institution food needs.'
                    : 'Verified institutions nearby needing food support.'}
                </p>
              </div>
              <Link
                to={`${basePath}/explore`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-1.5 text-xs font-semibold text-[#3A2016] transition-colors hover:bg-[#E9B68F]/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
              >
                <span>Explore Requests</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-5 space-y-3">
              {featuredRequests.length === 0 ? (
                <RestaurantEmptyState
                  icon={Building2}
                  title="No published food requests"
                  description={
                    isPreviewMode
                      ? 'No demo requests available.'
                      : 'Verified institutional food needs appear here automatically when institutions publish requests.'
                  }
                />
              ) : (
                featuredRequests.map((req) => (
                  <RestaurantRequestCard key={req.id} request={req} compact />
                ))
              )}
            </div>
          </RestaurantSectionCard>
        </div>
      </div>
    </RestaurantShell>
  );
}
