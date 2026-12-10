import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { StatusBadge } from '../components/common/StatusBadge';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  fetchPlatformUsers,
  toggleUserAccountStatus,
} from '../services/admin.service';
import type {
  EndpointAvailability,
  PlatformUserRow,
  UserRole,
} from '../types/admin';

const ROLE_TABS: ReadonlyArray<{ key: 'ALL' | UserRole; label: string }> = [
  { key: 'ALL', label: 'All Users' },
  { key: 'DONOR', label: 'Donors' },
  { key: 'INSTITUTION_REPRESENTATIVE', label: 'Institutions' },
  { key: 'RESTAURANT_REPRESENTATIVE', label: 'Restaurants' },
  { key: 'VERIFICATION_OFFICER', label: 'Field Officers' },
  { key: 'ADMIN', label: 'Admins' },
];

export function UsersPage() {
  const { user: currentUser } = useAdminAuth();
  const [users, setUsers] = useState<PlatformUserRow[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [search, setSearch] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setActionMsg(null);
    const res = await fetchPlatformUsers();
    setUsers(res.data ?? []);
    setStatus(res.status);
    setMessage(res.message);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const handleToggleStatus = async (target: PlatformUserRow) => {
    if (target.id === currentUser?.id) {
      setActionMsg('You cannot deactivate your own active ADMIN account.');
      return;
    }
    setMutatingId(target.id);
    setActionMsg(null);
    const res = await toggleUserAccountStatus(target.id, !target.isActive);
    if (res.status === 'LIVE' && res.data) {
      setUsers((prev) =>
        prev.map((u) => (u.id === res.data!.id ? res.data! : u))
      );
      setActionMsg(
        `Account ${res.data.name} marked ${res.data.isActive ? 'ACTIVE' : 'INACTIVE'}.`
      );
    } else {
      setActionMsg(res.message || 'Unable to update user status.');
    }
    setMutatingId(null);
  };

  return (
    <div className="space-y-6">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/users"
        message={message}
        onRetry={() => void load()}
      />

      <div className="flex flex-col gap-3 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-4 sm:p-5">
        <div className="flex flex-wrap gap-1.5">
          {ROLE_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setRoleFilter(tab.key)}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold ${
                roleFilter === tab.key
                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                  : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C] hover:text-[#3A2016]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by name, email, or phone..."
            className="h-10 w-full rounded-full border border-[#EBD4C6] bg-[#F6E8DF]/75 pr-4 pl-10 text-xs text-[#2B1A12]"
          />
        </div>
      </div>

      {actionMsg && (
        <p role="status" className="text-xs font-semibold text-[#B85F38]">
          {actionMsg}
        </p>
      )}

      {loading ? (
        <div role="status" className="rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading platform users...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching user accounts"
          description="Registered HRIDAYA users will appear here once /api/admin/users is implemented."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
          <ul className="divide-y divide-[#EBD4C6]">
            {filtered.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#2B1A12]">{u.name}</span>
                    <StatusBadge status={u.isActive ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                    {u.email} · {u.role.replace(/_/g, ' ')} · {u.phone}
                  </p>
                </div>
                {u.role !== 'ADMIN' && (
                  <Button
                    variant={u.isActive ? 'danger' : 'secondary'}
                    disabled={mutatingId === u.id}
                    onClick={() => void handleToggleStatus(u)}
                  >
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
