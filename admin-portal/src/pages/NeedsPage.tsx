import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, MapPin, Package, Search } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatusBadge } from '../components/common/StatusBadge';
import { fetchAdminNeeds } from '../services/admin.service';
import type { AdminNeedRow, EndpointAvailability } from '../types/admin';

export function NeedsPage() {
  const [needs, setNeeds] = useState<AdminNeedRow[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [sourceNote, setSourceNote] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'OPEN' | 'PENDING' | 'FULFILLED' | 'EXPIRED'
  >('ALL');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminNeeds();
    setNeeds(res.data ?? []);
    setStatus(res.status);
    setMessage(res.message);
    setSourceNote(res.sourceNote);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return needs.filter((n) => {
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.institutionName.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q) ||
        n.city.toLowerCase().includes(q)
      );
    });
  }, [needs, statusFilter, search]);

  return (
    <div className="space-y-6">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/needs"
        message={message}
        sourceNote={sourceNote}
        onRetry={() => void load()}
      />

      <div className="flex flex-col gap-3 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/90 p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'OPEN', 'PENDING', 'FULFILLED', 'EXPIRED'] as const).map(
            (key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === key
                    ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                    : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C] hover:text-[#3A2016]'
                }`}
              >
                {key}
              </button>
            )
          )}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, institution, city..."
            className="h-10 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 pr-4 pl-10 text-xs text-[#2B1A12]"
          />
        </div>
      </div>

      {loading ? (
        <div
          role="status"
          className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/90 p-10 text-center text-sm text-[#8A6A5C]"
        >
          Loading institutional needs...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No institutional needs found"
          description="Published needs from approved institutions appear live from MongoDB. Pending or expired needs appear once /api/admin/needs is implemented."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((need) => {
            const fulfilled = Math.max(
              0,
              need.requiredQuantity - need.remainingQuantity
            );
            const pct =
              need.requiredQuantity > 0
                ? Math.min(100, Math.round((fulfilled / need.requiredQuantity) * 100))
                : 0;

            return (
              <article
                key={need.id}
                className="admin-card-interactive flex flex-col justify-between rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_2px_12px_rgba(80,40,20,0.05)]"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F2D9C9] px-3 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                      {need.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={need.urgency} />
                      <StatusBadge status={need.status} />
                    </div>
                  </div>

                  <h3 className="mt-3 font-display text-xl text-[#2B1A12]">
                    {need.title}
                  </h3>

                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#8A6A5C]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#3A2016]">
                      <Building2
                        className="h-3.5 w-3.5 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      {need.institutionName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin
                        className="h-3.5 w-3.5 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      {need.area}, {need.city}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-[#EBD4C6] pt-3.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[#B85F38]">
                      {need.remainingQuantity} {need.unit} remaining
                    </span>
                    <span className="text-[#8A6A5C]">
                      {fulfilled} / {need.requiredQuantity} {need.unit} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#F2D9C9]">
                    <div
                      className="h-full rounded-full bg-[#B85F38] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
