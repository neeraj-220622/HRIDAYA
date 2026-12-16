import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck2,
  HelpCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Settings,
  Store,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { HelpSupportPanel } from '../../../components/common/HelpSupportPanel';
import { useAuth } from '../../../context/AuthContext';
import { RestaurantShell } from '../components/r-shell';
import { useRestaurant } from '../data/r-restaurant-context';

type ProfileSectionKey = 'DETAILS' | 'DOCS' | 'ACCOUNT' | 'HELP' | 'SECURITY';

export function RestaurantProfilePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, logout } = useAuth();
  const {
    basePath,
    restaurant,
    restaurantName,
    isLoadingRestaurant,
    restaurantError,
    refreshRestaurant,
  } = useRestaurant();

  const sectionParam = searchParams.get('section')?.toLowerCase();
  const [openSection, setOpenSection] = useState<ProfileSectionKey | null>(
    sectionParam === 'help' || sectionParam === 'support' ? 'HELP' : 'DETAILS'
  );

  useEffect(() => {
    if (sectionParam === 'help' || sectionParam === 'support') {
      setOpenSection('HELP');
    }
  }, [sectionParam]);

  const toggleSection = (key: ProfileSectionKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const fullAddress = restaurant
    ? [
        restaurant.doorNumber,
        restaurant.street,
        restaurant.city,
        restaurant.district,
        restaurant.state,
        restaurant.pinCode,
      ]
        .filter(Boolean)
        .join(', ')
    : null;

  const isApproved = restaurant?.applicationStatus === 'APPROVED';

  return (
    <RestaurantShell
      activeSection="profile"
      title="Restaurant Profile"
      subtitle="Business details and verification status from your HRIDAYA restaurant record."
      backTo={basePath}
    >
      <div className="mx-auto max-w-xl space-y-5 pb-20 lg:pb-0">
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

        <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-6 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px]">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <Store className="h-8 w-8" aria-hidden="true" />
          </div>

          <h2 className="mt-4 font-display text-2xl text-[#2B1A12]">
            {isLoadingRestaurant ? 'Loading restaurant...' : restaurantName}
          </h2>

          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-xs font-semibold text-[#8A6A5C]">
            {isApproved ? (
              <>
                <BadgeCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <span>Verified Restaurant</span>
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
                <span>
                  Status:{' '}
                  {(restaurant?.applicationStatus ?? 'PENDING').replace(/_/g, ' ')}
                </span>
              </>
            )}
          </div>

          {restaurant && (
            <p className="mt-1 text-xs text-[#8A6A5C]">
              {restaurant.businessType}
              {restaurant.city ? ` • ${restaurant.city}, ${restaurant.state}` : ''}
            </p>
          )}
        </section>

        <section className="overflow-hidden rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px]">
          <div className="divide-y divide-[#EBD4C6]">
            <div>
              <button
                type="button"
                aria-expanded={openSection === 'DETAILS'}
                onClick={() => toggleSection('DETAILS')}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#F6E8DF]/65 sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Restaurant Details
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Business name, address, and contact information
                    </span>
                  </span>
                </span>
                {openSection === 'DETAILS' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {openSection === 'DETAILS' && (
                <div className="space-y-1.5 bg-[#F6E8DF]/60 px-5 pb-4 pt-2 text-xs text-[#2B1A12]">
                  {restaurant ? (
                    <>
                      <p>
                        <strong className="text-[#8A6A5C]">Restaurant Name:</strong>{' '}
                        {restaurant.restaurantName}
                      </p>
                      {restaurant.legalBusinessName && (
                        <p>
                          <strong className="text-[#8A6A5C]">Legal Business Name:</strong>{' '}
                          {restaurant.legalBusinessName}
                        </p>
                      )}
                      <p>
                        <strong className="text-[#8A6A5C]">Business Type:</strong>{' '}
                        {restaurant.businessType}
                      </p>
                      {restaurant.ownerFullName && (
                        <p>
                          <strong className="text-[#8A6A5C]">Owner / Representative:</strong>{' '}
                          {restaurant.ownerFullName}
                        </p>
                      )}
                      {restaurant.mobileNumber && (
                        <p>
                          <strong className="text-[#8A6A5C]">Mobile:</strong>{' '}
                          {restaurant.mobileNumber}
                        </p>
                      )}
                      {fullAddress && (
                        <p>
                          <strong className="text-[#8A6A5C]">Address:</strong>{' '}
                          {fullAddress}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[#8A6A5C]">
                      {isLoadingRestaurant
                        ? 'Loading restaurant record...'
                        : 'No linked restaurant record found.'}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openSection === 'DOCS'}
                onClick={() => toggleSection('DOCS')}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#F6E8DF]/65 sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <FileCheck2 className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Verification &amp; FSSAI Summary
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Application status and licence category
                    </span>
                  </span>
                </span>
                {openSection === 'DOCS' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {openSection === 'DOCS' && (
                <div className="space-y-2 bg-[#F6E8DF]/60 px-5 pb-4 pt-2 text-xs text-[#2B1A12]">
                  {restaurant ? (
                    <>
                      <p>
                        <strong className="text-[#8A6A5C]">Application Status:</strong>{' '}
                        {restaurant.applicationStatus.replace(/_/g, ' ')}
                      </p>
                      <p>
                        <strong className="text-[#8A6A5C]">FSSAI Category:</strong>{' '}
                        {restaurant.fssaiCategory}
                      </p>
                      <p>
                        <strong className="text-[#8A6A5C]">FSSAI Licence:</strong>{' '}
                        {restaurant.fssaiNumber}
                      </p>
                      <p className="text-[11px] text-[#8A6A5C]">
                        Uploaded verification files remain stored privately for admin
                        review only.
                      </p>
                    </>
                  ) : (
                    <p className="text-[#8A6A5C]">No verification metadata available.</p>
                  )}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openSection === 'ACCOUNT'}
                onClick={() => toggleSection('ACCOUNT')}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#F6E8DF]/65 sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <Settings className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Account &amp; Session
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Authenticated user details
                    </span>
                  </span>
                </span>
                {openSection === 'ACCOUNT' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {openSection === 'ACCOUNT' && (
                <div className="space-y-1.5 bg-[#F6E8DF]/60 px-5 pb-4 pt-2 text-xs text-[#2B1A12]">
                  <p>
                    <strong className="text-[#8A6A5C]">Account Holder:</strong>{' '}
                    {user?.name ?? '—'}
                  </p>
                  <p>
                    <strong className="text-[#8A6A5C]">Email:</strong>{' '}
                    {user?.email ?? '—'}
                  </p>
                  <p>
                    <strong className="text-[#8A6A5C]">Role:</strong>{' '}
                    {user?.role ?? 'RESTAURANT_REPRESENTATIVE'}
                  </p>
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openSection === 'HELP'}
                onClick={() => toggleSection('HELP')}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#F6E8DF]/65 sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <HelpCircle className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Help &amp; Support
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Food offer eligibility, cancellations, pickup, and support requests
                    </span>
                  </span>
                </span>
                {openSection === 'HELP' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {openSection === 'HELP' && (
                <div className="bg-[#F6E8DF]/60 px-5 pb-5 pt-2">
                  <HelpSupportPanel role="RESTAURANT_REPRESENTATIVE" />
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openSection === 'SECURITY'}
                onClick={() => toggleSection('SECURITY')}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[#F6E8DF]/65 sm:px-5"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-bold text-[#2B1A12]">
                      Account &amp; Security
                    </span>
                    <span className="block text-xs text-[#8A6A5C]">
                      Manage your active HRIDAYA session
                    </span>
                  </span>
                </span>
                {openSection === 'SECURITY' ? (
                  <ChevronDown className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[#8A6A5C]" aria-hidden="true" />
                )}
              </button>
              {openSection === 'SECURITY' && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F6E8DF]/60 px-5 pb-5 pt-2">
                  <p className="text-xs text-[#8A6A5C]">
                    Sign out of this restaurant account on this device.
                  </p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-4 py-2 text-xs font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </RestaurantShell>
  );
}
