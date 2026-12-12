import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { DecisionWatermark, StatusBadge } from '../components/common/StatusBadge';
import {
  fetchPrivateDocumentBlob,
  fetchRestaurants,
  submitRestaurantDecision,
} from '../services/admin.service';
import type {
  EndpointAvailability,
  RestaurantApplication,
  RestaurantApplicationStatus,
} from '../types/admin';

export function RestaurantsPage() {
  const [restaurants, setRestaurants] = useState<RestaurantApplication[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const [filterStatus, setFilterStatus] = useState<
    'ALL' | RestaurantApplicationStatus
  >('ALL');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const handleSelectRestaurant = (id: string) => {
    setSelectedId(id);
    if (window.innerWidth < 1280) {
      requestAnimationFrame(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };
  const [remarks, setRemarks] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    const res = await fetchRestaurants();
    setRestaurants(res.data ?? []);
    setStatus(res.status);
    setMessage(res.message);
    if (res.data && res.data.length > 0) {
      setSelectedId((prev) => prev ?? res.data![0].id);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (filterStatus === 'PENDING') {
        if (
          r.applicationStatus !== 'PENDING' &&
          r.applicationStatus !== 'SUBMITTED' &&
          r.applicationStatus !== 'UNDER_REVIEW'
        ) {
          return false;
        }
      } else if (
        filterStatus !== 'ALL' &&
        r.applicationStatus !== filterStatus
      ) {
        return false;
      }
      if (!q) return true;
      return (
        r.restaurantName.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.fssaiNumber.toLowerCase().includes(q)
      );
    });
  }, [restaurants, filterStatus, search]);

  const selected =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const handleViewDocument = async (restaurantId: string, docId: string) => {
    setFeedback(null);
    const res = await fetchPrivateDocumentBlob(
      `/api/admin/restaurants/${restaurantId}/documents/${docId}`
    );
    if (res.status === 'LIVE' && res.data) {
      const popup = window.open(res.data.objectUrl, '_blank', 'noopener,noreferrer');
      if (!popup) {
        setFeedback('Document loaded, but browser popup blocker prevented opening a new tab.');
      }
    } else {
      setFeedback(res.message || 'Unable to retrieve document.');
    }
  };

  const handleDecision = async (
    decision: Extract<
      RestaurantApplicationStatus,
      'APPROVED' | 'REJECTED' | 'CORRECTIONS_REQUIRED'
    >
  ) => {
    if (!selected) return;
    const trimmed = remarks.trim();
    if (decision === 'CORRECTIONS_REQUIRED' && !trimmed) {
      setFeedback('Enter review remarks before requesting corrections.');
      return;
    }
    const remarksPayload =
      trimmed ||
      (decision === 'APPROVED'
        ? 'Approved by Admin after document verification.'
        : 'Rejected by Admin after document verification.');

    setIsMutating(true);
    setFeedback(null);
    const res = await submitRestaurantDecision(selected.id, {
      decision,
      remarks: remarksPayload,
    });
    if (res.status === 'LIVE' && res.data) {
      const updated = res.data;
      setRestaurants((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      setSelectedId(updated.id);
      if (
        filterStatus !== 'ALL' &&
        filterStatus !== updated.applicationStatus
      ) {
        setFilterStatus('ALL');
      }
      setRemarks('');
      setFeedback(`Restaurant updated to ${decision}.`);
    } else {
      setFeedback(res.message || 'Unable to submit decision.');
    }
    setIsMutating(false);
  };

  return (
    <div className="space-y-4">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/restaurants"
        message={message}
        onRetry={() => void load()}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'PENDING', label: 'Pending' },
              { key: 'CORRECTIONS_REQUIRED', label: 'Corrections' },
              { key: 'APPROVED', label: 'Verified' },
              { key: 'REJECTED', label: 'Rejected' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterStatus(tab.key)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                filterStatus === tab.key
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8A6A5C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search restaurant or FSSAI..."
            className="h-9 w-full rounded-full border border-[#EBD4C6] bg-[#FCF4EE] pr-4 pl-9 text-xs text-[#2B1A12]"
          />
        </div>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading restaurant applications...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="No restaurant applications available"
          description="Submitted restaurant partners and their FSSAI / KYC documents will appear here once /api/admin/restaurants is connected."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] xl:col-span-5">
            <ul className="divide-y divide-[#EBD4C6]">
              {filtered.map((rest) => {
                const isSelected = selected?.id === rest.id;
                return (
                  <li key={rest.id} className="relative overflow-hidden">
                    <DecisionWatermark
                      key={`rest-card-wm-${rest.id}-${rest.applicationStatus}`}
                      status={rest.applicationStatus}
                      compact
                    />
                    <button
                      type="button"
                      onClick={() => handleSelectRestaurant(rest.id)}
                      className={`relative z-10 w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? 'border-l-4 border-l-[#B85F38] bg-[#F2D9C9]/45'
                          : 'hover:bg-[#F6E8DF]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#2B1A12]">
                            {rest.restaurantName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                            {rest.city}, {rest.state} · FSSAI {rest.fssaiNumber}
                          </p>
                        </div>
                        <StatusBadge status={rest.applicationStatus} />
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {selected && (
            <div
              ref={inspectorRef}
              className="relative scroll-mt-24 space-y-5 overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-6 xl:sticky xl:top-20 xl:col-span-7"
            >
              <DecisionWatermark
                key={`rest-detail-wm-${selected.id}-${selected.applicationStatus}`}
                status={selected.applicationStatus}
              />
              <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 border-b border-[#EBD4C6] pb-4">
                <div>
                  <h2 className="font-display text-2xl text-[#2B1A12]">
                    {selected.restaurantName}
                  </h2>
                  <p className="text-xs text-[#8A6A5C]">
                    {selected.businessType} · Submitted {selected.submittedAt}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F2D9C9] px-3 py-1 text-[11px] font-semibold text-[#3A2016]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#B85F38]" />
                  Document Review Only
                </span>
              </div>

              <dl className="relative z-10 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#8A6A5C]">Owner</dt>
                  <dd className="font-semibold text-[#2B1A12]">
                    {selected.ownerFullName || selected.ownerName} ({selected.mobileNumber})
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8A6A5C]">FSSAI License</dt>
                  <dd className="font-semibold text-[#2B1A12]">
                    {selected.fssaiNumber} ({selected.fssaiCategory || 'Standard'})
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8A6A5C]">Location</dt>
                  <dd className="font-semibold text-[#2B1A12]">
                    {[selected.city, selected.district, selected.state, selected.pinCode]
                      .filter(Boolean)
                      .join(', ')}
                  </dd>
                </div>
                {selected.description && (
                  <div>
                    <dt className="text-[#8A6A5C]">Description</dt>
                    <dd className="font-semibold text-[#2B1A12]">
                      {selected.description}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="relative z-10 space-y-2 border-t border-[#EBD4C6] pt-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3A2016]">
                  <Lock className="h-3.5 w-3.5 text-[#B85F38]" />
                  FSSAI &amp; Owner KYC Documents ({(selected.privateDocuments ?? []).length})
                </p>
                {(selected.privateDocuments ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#EBD4C6] bg-[#F6E8DF]/40 px-3.5 py-2.5 text-xs text-[#8A6A5C]">
                    No private KYC documents attached.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#EBD4C6] rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/40">
                    {(selected.privateDocuments ?? []).map((doc) => (
                      <li
                        key={doc.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      >
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-[#2B1A12]">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-[#B85F38]" />
                          <span className="truncate">{doc.originalFileName}</span>
                          {doc.fileAvailable === false && (
                            <span className="rounded-full border border-[#A8382A]/35 bg-[#A8382A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A8382A]">
                              Missing on server
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleViewDocument(selected.id, doc.id)}
                          className="cursor-pointer font-semibold text-[#B85F38] hover:underline"
                        >
                          Inspect
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {(selected.verificationHistory ?? []).length > 0 && (
                <div className="relative z-10 space-y-2 border-t border-[#EBD4C6] pt-4">
                  <p className="text-xs font-bold text-[#3A2016]">
                    Verification History
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-[#5E4133]">
                    {(selected.verificationHistory ?? []).map((entry) => (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F6E8DF]/45 px-3 py-2"
                      >
                        <span>
                          <strong className="text-[#2B1A12]">{entry.action}</strong>{' '}
                          by {entry.actorName}
                          {entry.remarks ? ` — "${entry.remarks}"` : ''}
                        </span>
                        <span className="text-[#8A6A5C]">{entry.timestamp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="relative z-10 space-y-3 border-t border-[#EBD4C6] pt-4">
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Record FSSAI validity or required corrections..."
                  className="w-full rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/50 p-3 text-xs text-[#2B1A12]"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    icon={CheckCircle2}
                    disabled={isMutating || selected.applicationStatus === 'APPROVED'}
                    onClick={() => void handleDecision('APPROVED')}
                  >
                    {selected.applicationStatus === 'APPROVED' ? 'Approved' : 'Approve'}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={isMutating}
                    onClick={() => void handleDecision('CORRECTIONS_REQUIRED')}
                  >
                    Request Corrections
                  </Button>
                  <Button
                    variant="danger"
                    icon={XCircle}
                    disabled={isMutating || selected.applicationStatus === 'REJECTED'}
                    onClick={() => void handleDecision('REJECTED')}
                  >
                    {selected.applicationStatus === 'REJECTED' ? 'Rejected' : 'Reject'}
                  </Button>
                </div>
              </div>

              {feedback && (
                <p role="status" className="text-xs font-semibold text-[#B85F38]">
                  {feedback}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
