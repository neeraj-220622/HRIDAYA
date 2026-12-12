import { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Calendar,
  MapPin,
  Share2,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { InstitutionCoverIllustration } from '../components/r-illustrations';
import { RestaurantRequestCard } from '../components/r-request-card';
import { RestaurantShell } from '../components/r-shell';
import { useRestaurant } from '../data/r-restaurant-context';
import { formatRestaurantDistance } from '../data/r-service';

type InstitutionTab = 'ABOUT' | 'REQUESTS' | 'GALLERY';

export function RestaurantInstitutionDetailsPage() {
  const { institutionId } = useParams<{ institutionId: string }>();
  const { basePath, getInstitutionById, requests } = useRestaurant();
  const [activeTab, setActiveTab] = useState<InstitutionTab>('ABOUT');
  const [shareNote, setShareNote] = useState<string | null>(null);

  const institution = institutionId ? getInstitutionById(institutionId) : undefined;
  const institutionRequests = requests.filter(
    (req) => req.institutionId === institution?.id
  );

  const handleShare = async () => {
    if (!institution) return;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(window.location.href);
        setShareNote('Link copied to clipboard.');
        setTimeout(() => setShareNote(null), 2500);
      }
    } catch {
      setShareNote('Ready to share.');
      setTimeout(() => setShareNote(null), 2500);
    }
  };

  if (!institution) {
    return (
      <RestaurantShell
        activeSection="explore"
        title="Institution Details"
        backTo={`${basePath}/explore`}
      >
        <div className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center shadow-[0_6px_22px_rgba(58,32,22,0.06)]">
          <p className="font-display text-xl text-[#2B1A12]">
            Institution not found
          </p>
          <p className="mt-2 text-sm text-[#8A6A5C]">
            This demo institution profile may have been moved or removed.
          </p>
          <Link
            to={`${basePath}/explore`}
            className="mt-5 inline-flex items-center justify-center rounded-full bg-[#3A2016] px-6 py-2.5 text-sm font-semibold text-[#FCF4EE]"
          >
            Back to Food Requests
          </Link>
        </div>
      </RestaurantShell>
    );
  }

  return (
    <RestaurantShell
      activeSection="explore"
      title={institution.name}
      backTo={`${basePath}/explore`}
      headerRight={
        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Share institution profile"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
      }
    >
      <div className="space-y-5">
        {shareNote && (
          <p role="status" className="text-right text-xs font-semibold text-[#B85F38]">
            {shareNote}
          </p>
        )}

        <div className="overflow-hidden rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_6px_22px_rgba(58,32,22,0.06)] backdrop-blur-[2px]">
          <InstitutionCoverIllustration
            variant={institution.coverVariant}
            title={institution.name}
          />

          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl text-[#2B1A12]">
                {institution.name}
              </h2>
              {institution.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E9B68F]/45 px-2.5 py-0.5 text-xs font-semibold text-[#3A2016]">
                  <BadgeCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                  Verified
                </span>
              )}
            </div>

            <p className="mt-1 text-xs font-medium text-[#8A6A5C] sm:text-sm">
              {institution.categoryLabel} • {institution.verified ? 'Verified' : 'Pending'}
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#3A2016]">
              <MapPin className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
              {formatRestaurantDistance(institution.distanceKm, institution.distanceLabel)}
            </p>

            <div
              role="tablist"
              aria-label="Institution sections"
              className="mt-5 grid grid-cols-3 border-b border-[#EBD4C6]"
            >
              {(
                [
                  { id: 'ABOUT', label: 'About' },
                  { id: 'REQUESTS', label: 'Food Requests' },
                  { id: 'GALLERY', label: 'Gallery' },
                ] as const
              ).map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`border-b-2 pb-3 text-xs font-semibold transition-colors sm:text-sm ${
                      selected
                        ? 'border-[#3A2016] text-[#2B1A12]'
                        : 'border-transparent text-[#8A6A5C] hover:text-[#2B1A12]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-5">
              {activeTab === 'ABOUT' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#2B1A12]">About Us</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#8A6A5C]">
                      {institution.about}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5">
                      <Users className="h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                      <div>
                        <p className="text-[11px] font-semibold text-[#8A6A5C]">
                          Residents
                        </p>
                        <p className="text-sm font-bold text-[#2B1A12]">
                          {institution.residentsLabel}
                        </p>
                      </div>
                    </div>

                    {typeof institution.establishedYear === 'number' && (
                      <div className="flex items-center gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5">
                        <Calendar
                          className="h-5 w-5 shrink-0 text-[#B85F38]"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-[11px] font-semibold text-[#8A6A5C]">
                            Established
                          </p>
                          <p className="text-sm font-bold text-[#2B1A12]">
                            {institution.establishedYear}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-3.5">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#B85F38]" aria-hidden="true" />
                    <div>
                      <p className="text-[11px] font-semibold text-[#8A6A5C]">Address</p>
                      <p className="text-sm font-bold text-[#2B1A12]">
                        {institution.address}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'REQUESTS' && (
                <div className="space-y-3.5">
                  {institutionRequests.length === 0 ? (
                    <p className="text-sm text-[#8A6A5C]">
                      No open food requests for this institution right now.
                    </p>
                  ) : (
                    institutionRequests.map((req) => (
                      <RestaurantRequestCard key={req.id} request={req} />
                    ))
                  )}
                </div>
              )}

              {activeTab === 'GALLERY' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {institution.galleryItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4"
                    >
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[#FCF4EE] text-[#B85F38]">
                        <Building2 className="h-8 w-8" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-sm font-bold text-[#2B1A12]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#8A6A5C]">{item.caption}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {activeTab !== 'REQUESTS' && (
              <div className="mt-6">
                <Button
                  type="button"
                  variant="primary"
                  icon={ArrowRight}
                  onClick={() => setActiveTab('REQUESTS')}
                  className="w-full"
                >
                  View Food Requests
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </RestaurantShell>
  );
}
