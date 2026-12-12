import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, HandHeart, Package, Utensils } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  fetchAdminComplaints,
  fetchAdminDonations,
  fetchAdminFoodOffers,
  fetchAdminNeeds,
} from '../services/admin.service';
import type {
  AdminComplaintRow,
  AdminDonationRow,
  AdminFoodOfferRow,
  AdminNeedRow,
  EndpointAvailability,
} from '../types/admin';

type MonitorTab = 'needs' | 'donations' | 'food_offers' | 'complaints';
type DonationGroupFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

function classifyDonationGroup(status: string): Exclude<DonationGroupFilter, 'ALL'> {
  const s = status.toUpperCase();
  if (s === 'RECEIPT_CONFIRMED' || s === 'RECEIVED' || s === 'COMPLETED') return 'COMPLETED';
  if (s === 'CANCELLED' || s === 'REJECTED') return 'CANCELLED';
  if (
    s === 'CONTRIBUTION_SUBMITTED' ||
    s === 'SUBMITTED' ||
    s === 'PENDING' ||
    s === 'OFFER_SUBMITTED'
  ) {
    return 'PENDING';
  }
  return 'IN_PROGRESS';
}

export function DonationsPage({
  defaultTab = 'donations',
}: {
  defaultTab?: MonitorTab;
}) {
  const [tab, setTab] = useState<MonitorTab>(defaultTab);
  const [donationGroupFilter, setDonationGroupFilter] =
    useState<DonationGroupFilter>('ALL');
  const [needs, setNeeds] = useState<AdminNeedRow[]>([]);
  const [donations, setDonations] = useState<AdminDonationRow[]>([]);
  const [foodOffers, setFoodOffers] = useState<AdminFoodOfferRow[]>([]);
  const [complaints, setComplaints] = useState<AdminComplaintRow[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [endpoint, setEndpoint] = useState('/api/admin/donations');
  const [message, setMessage] = useState<string | undefined>();
  const [sourceNote, setSourceNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [needsRes, donRes, foRes, cmpRes] = await Promise.all([
      fetchAdminNeeds(),
      fetchAdminDonations(),
      fetchAdminFoodOffers(),
      fetchAdminComplaints(),
    ]);
    setNeeds(needsRes.data ?? []);
    setDonations(donRes.data ?? []);
    setFoodOffers(foRes.data ?? []);
    setComplaints(cmpRes.data ?? []);

    const active =
      tab === 'needs'
        ? needsRes
        : tab === 'donations'
          ? donRes
          : tab === 'food_offers'
            ? foRes
            : cmpRes;
    setStatus(active.status);
    setEndpoint(active.endpoint);
    setMessage(active.message);
    setSourceNote(active.sourceNote);
    setLoading(false);
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const donationCounts = useMemo(() => {
    const groups = { ALL: donations.length, PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
    for (const d of donations) {
      groups[classifyDonationGroup(d.status)] += 1;
    }
    return groups;
  }, [donations]);

  const filteredDonations = useMemo(() => {
    if (donationGroupFilter === 'ALL') return donations;
    return donations.filter((d) => classifyDonationGroup(d.status) === donationGroupFilter);
  }, [donations, donationGroupFilter]);

  return (
    <div className="space-y-4">
      <EndpointBanner
        status={status}
        endpoint={endpoint}
        message={message}
        sourceNote={sourceNote}
        onRetry={() => void load()}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { key: 'donations', label: `Donations (${donations.length})` },
              { key: 'needs', label: `Needs (${needs.length})` },
              { key: 'food_offers', label: `Food Offers (${foodOffers.length})` },
              { key: 'complaints', label: `Disputes (${complaints.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.key
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div role="status" className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading operations feed...
        </div>
      ) : tab === 'needs' ? (
        needs.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No institutional needs recorded"
            description="Published needs from approved institutions appear live from MongoDB."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
            <div className="overflow-x-auto">
              <table className="min-w-[560px] w-full text-left text-xs">
                <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF] text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                  <tr>
                    <th className="px-4 py-3">Need</th>
                  <th className="px-4 py-3">Institution</th>
                  <th className="px-4 py-3">Fulfilment</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBD4C6]">
                {needs.map((n) => {
                  const fulfilled = Math.max(0, n.requiredQuantity - n.remainingQuantity);
                  const pct =
                    n.requiredQuantity > 0
                      ? Math.round((fulfilled / n.requiredQuantity) * 100)
                      : 0;
                  return (
                    <tr key={n.id}>
                      <td className="px-4 py-3.5 font-bold text-[#2B1A12]">
                        {n.title}
                      </td>
                      <td className="px-4 py-3.5 text-[#3A2016]">
                        {n.institutionName} ({n.city})
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#F2D9C9]">
                            <div
                              className="h-full rounded-full bg-[#B85F38]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span>
                            {fulfilled}/{n.requiredQuantity} {n.unit}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={n.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>
        )
      ) : tab === 'donations' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter donations by stage">
            {(
              [
                { key: 'ALL', label: `All (${donationCounts.ALL})` },
                { key: 'PENDING', label: `Pending (${donationCounts.PENDING})` },
                { key: 'IN_PROGRESS', label: `Pickup & Delivery (${donationCounts.IN_PROGRESS})` },
                { key: 'COMPLETED', label: `Completed (${donationCounts.COMPLETED})` },
                { key: 'CANCELLED', label: `Cancelled / Rejected (${donationCounts.CANCELLED})` },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setDonationGroupFilter(f.key)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  donationGroupFilter === f.key
                    ? 'border-[#B85F38] bg-[#B85F38] text-white'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredDonations.length === 0 ? (
            <EmptyState
              icon={HandHeart}
              title="No donation monitoring records"
              description={
                donations.length === 0
                  ? 'Platform-wide donation and fulfilment monitoring will display here when records exist.'
                  : 'No donations match the selected lifecycle stage.'
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredDonations.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#2B1A12] break-words">{d.donorName}</p>
                        <p className="text-[11px] text-[#8A6A5C]">
                          {d.contributionType}
                          {d.communityName ? ` · ${d.communityName}` : ''}
                        </p>
                      </div>
                      <StatusBadge status={d.status} />
                    </div>
                    <p className="text-[#3A2016] break-words">
                      <strong>{d.institutionName}</strong> · {d.needTitle}
                    </p>
                    <p className="font-semibold text-[#8E472A]">
                      {d.quantity} {d.unit}
                    </p>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
                <div className="overflow-x-auto">
                  <table className="min-w-[560px] w-full text-left text-xs">
                    <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF] text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                      <tr>
                        <th className="px-4 py-3">Donor / Attribution</th>
                        <th className="px-4 py-3">Institution &amp; Need</th>
                        <th className="px-4 py-3">Quantity</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBD4C6]">
                      {filteredDonations.map((d) => (
                        <tr key={d.id}>
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-[#2B1A12]">{d.donorName}</p>
                            <p className="text-[11px] text-[#8A6A5C]">
                              {d.contributionType}
                              {d.communityName ? ` · ${d.communityName}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3.5">
                            {d.institutionName} · {d.needTitle}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-[#3A2016]">
                            {d.quantity} {d.unit}
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={d.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      ) : tab === 'food_offers' ? (
        foodOffers.length === 0 ? (
          <EmptyState
            icon={Utensils}
            title="No surplus food offers available"
            description="Surplus food offers appear here when GET /api/admin/food-offers is implemented."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
            <div className="overflow-x-auto">
              <table className="min-w-[540px] w-full text-left text-xs">
                <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF] text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                  <tr>
                    <th className="px-4 py-3">Restaurant &amp; Offer</th>
                  <th className="px-4 py-3">Window</th>
                  <th className="px-4 py-3">Servings</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBD4C6]">
                {foodOffers.map((fo) => (
                  <tr key={fo.id}>
                    <td className="px-4 py-3.5">
                      <span className="font-bold text-[#2B1A12]">
                        {fo.restaurantName}
                      </span>{' '}
                      · {fo.title}
                    </td>
                    <td className="px-4 py-3.5">{fo.collectionWindow}</td>
                    <td className="px-4 py-3.5">{fo.servings}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={fo.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>
        )
      ) : complaints.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No complaints or disputes recorded"
          description="Operational disputes will appear here when GET /api/admin/complaints is implemented."
        />
      ) : (
        <ul className="divide-y divide-[#EBD4C6] overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
          {complaints.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
            >
              <div>
                <p className="font-bold text-[#2B1A12]">
                  {c.category} — {c.targetName}
                </p>
                <p className="text-[#8A6A5C]">
                  {c.summary} · Raised by {c.raisedByName} ({c.createdAt})
                </p>
              </div>
              <StatusBadge status={c.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
