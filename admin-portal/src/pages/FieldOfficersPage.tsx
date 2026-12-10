import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  ClipboardList,
  Plus,
  UserCheck,
} from 'lucide-react';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { EndpointBanner } from '../components/common/EndpointBanner';
import { Input } from '../components/common/Input';
import { StatusBadge } from '../components/common/StatusBadge';
import {
  createFieldOfficerAccount,
  fetchFieldOfficers,
  fetchInspections,
  reassignInspectionOfficer,
} from '../services/admin.service';
import type {
  EndpointAvailability,
  FieldOfficerProfile,
  InspectionAssignment,
} from '../types/admin';

export function FieldOfficersPage() {
  const [officers, setOfficers] = useState<FieldOfficerProfile[]>([]);
  const [inspections, setInspections] = useState<InspectionAssignment[]>([]);
  const [status, setStatus] = useState<EndpointAvailability>('LIVE');
  const [message, setMessage] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [reassignId, setReassignId] = useState<string | null>(null);
  const [reassignOfficerId, setReassignOfficerId] = useState('');
  const [reassignDate, setReassignDate] = useState(() =>
    new Date().toISOString().split('T')[0]
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [offRes, inspRes] = await Promise.all([
      fetchFieldOfficers(),
      fetchInspections(),
    ]);
    setOfficers(offRes.data ?? []);
    setInspections(inspRes.data ?? []);
    setStatus(offRes.status !== 'LIVE' ? offRes.status : inspRes.status);
    setMessage(offRes.message || inspRes.message);
    if (offRes.data?.[0]) {
      setReassignOfficerId(offRes.data[0].id);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateOfficer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !name.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !region.trim() ||
      !tempPassword.trim()
    ) {
      setFeedback('Complete name, email, phone, assigned region, and initial password.');
      return;
    }
    setIsSubmitting(true);
    setFeedback(null);
    const res = await createFieldOfficerAccount({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      assignedRegion: region.trim(),
      password: tempPassword,
    });
    if (res.status === 'LIVE' && res.data) {
      setOfficers((prev) => [res.data!, ...prev]);
      setName('');
      setEmail('');
      setPhone('');
      setRegion('');
      setTempPassword('');
      setShowCreate(false);
      setFeedback('Field Officer account provisioned successfully.');
    } else {
      setFeedback(res.message || 'Unable to provision Field Officer account.');
    }
    setIsSubmitting(false);
  };

  const handleReassign = async (inspectionId: string) => {
    if (!reassignOfficerId) return;
    setIsSubmitting(true);
    const res = await reassignInspectionOfficer(inspectionId, {
      officerId: reassignOfficerId,
      scheduledAt: reassignDate,
    });
    if (res.status === 'LIVE' && res.data) {
      setInspections((prev) =>
        prev.map((i) => (i.id === res.data!.id ? res.data! : i))
      );
      setReassignId(null);
      setFeedback('Inspection reassigned successfully.');
    } else {
      setFeedback(res.message || 'Unable to reassign inspection.');
    }
    setIsSubmitting(false);
  };

  return (
    <div className="space-y-6">
      <EndpointBanner
        status={status}
        endpoint="/api/admin/field-officers"
        message={message}
        onRetry={() => void load()}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-[#2B1A12]">
            Field Officer Directory &amp; Institution Inspections
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            Provision authorized `VERIFICATION_OFFICER` accounts and coordinate
            physical institution visits.
          </p>
        </div>
        <Button
          variant="primary"
          icon={Plus}
          onClick={() => setShowCreate((prev) => !prev)}
        >
          {showCreate ? 'Close Form' : 'Add Field Officer'}
        </Button>
      </div>

      {showCreate && (
        <form
          onSubmit={(e) => void handleCreateOfficer(e)}
          className="grid grid-cols-1 gap-4 rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <Input
            label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ravi Teja"
          />
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="officer@hridaya.org"
          />
          <Input
            label="Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="9876543210"
          />
          <Input
            label="Assigned Region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Vijayawada & Guntur"
          />
          <Input
            label="Initial Password"
            type="password"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
            placeholder="Minimum 8 chars"
          />
          <div className="flex items-end">
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? 'Creating...' : 'Create Officer Account'}
            </Button>
          </div>
        </form>
      )}

      {feedback && (
        <p role="status" className="text-xs font-semibold text-[#B85F38]">
          {feedback}
        </p>
      )}

      {loading ? (
        <div role="status" className="rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center text-sm text-[#8A6A5C]">
          Loading field officers and inspection queue...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-6">
            <h3 className="font-display text-lg text-[#2B1A12]">
              Field Officers ({officers.length})
            </h3>
            {officers.length === 0 ? (
              <EmptyState
                icon={UserCheck}
                title="No Field Officers available"
                description="Officer profiles and active inspection loads will appear once /api/admin/field-officers is connected."
              />
            ) : (
              <div className="overflow-hidden rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE]">
                <div className="overflow-x-auto">
                  <table className="min-w-[520px] w-full text-left text-xs">
                  <thead className="border-b border-[#EBD4C6] bg-[#F6E8DF] text-[11px] font-bold tracking-wider text-[#8A6A5C] uppercase">
                    <tr>
                      <th className="px-4 py-3">Officer</th>
                      <th className="px-4 py-3">Region</th>
                      <th className="px-4 py-3">Load</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBD4C6]">
                    {officers.map((off) => (
                      <tr key={off.id}>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#2B1A12]">{off.name}</p>
                          <p className="text-[11px] text-[#8A6A5C]">{off.email}</p>
                        </td>
                        <td className="px-4 py-3 text-[#3A2016]">
                          {off.assignedRegion ?? 'Unassigned'}
                        </td>
                        <td className="px-4 py-3 text-[#3A2016]">
                          {off.activeAssignmentsCount} active ·{' '}
                          {off.completedInspectionsCount} done
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={off.isActive ? 'ACTIVE' : 'INACTIVE'}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 xl:col-span-6">
            <h3 className="font-display text-lg text-[#2B1A12]">
              Institution Inspection Assignments ({inspections.length})
            </h3>
            {inspections.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No inspection assignments found"
                description="Assigned institution physical inspections and submitted reports will appear here."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE]">
                <ul className="divide-y divide-[#EBD4C6]">
                  {inspections.map((insp) => (
                    <li
                      key={insp.id}
                      className="space-y-2 px-4 py-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#2B1A12]">
                            {insp.institutionName}
                          </p>
                          <p className="text-[11px] text-[#8A6A5C]">
                            Officer: <strong>{insp.officerName}</strong> ·{' '}
                            {insp.scheduledAt}
                          </p>
                        </div>
                        <StatusBadge status={insp.status} />
                      </div>

                      {insp.report && (
                        <div className="rounded-xl bg-[#F6E8DF]/75 px-3 py-2 text-[11px] text-[#3A2016]">
                          <p className="font-bold">
                            Report {insp.report.reportCode ?? insp.report.id}
                            {insp.report.overallOutcome
                              ? ` · ${insp.report.overallOutcome.replace(/_/g, ' ')}`
                              : ''}
                            {insp.report.summaryCounts
                              ? ` (${insp.report.summaryCounts.verified}/${insp.report.summaryCounts.total} verified)`
                              : ''}
                          </p>
                          {(insp.report.overallSummary || insp.report.findings) && (
                            <p className="mt-0.5 text-[#5E4133]">
                              {insp.report.overallSummary || insp.report.findings}
                            </p>
                          )}
                        </div>
                      )}

                      {insp.status !== 'COMPLETED' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {reassignId === insp.id ? (
                            <>
                              <select
                                value={reassignOfficerId}
                                onChange={(e) => setReassignOfficerId(e.target.value)}
                                className="h-9 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 text-xs"
                              >
                                {officers.map((off) => (
                                  <option key={off.id} value={off.id}>
                                    {off.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="date"
                                value={reassignDate}
                                onChange={(e) => setReassignDate(e.target.value)}
                                className="h-9 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 text-xs"
                              />
                              <Button
                                variant="primary"
                                disabled={isSubmitting}
                                onClick={() => void handleReassign(insp.id)}
                              >
                                Confirm
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="secondary"
                              icon={CalendarClock}
                              onClick={() => setReassignId(insp.id)}
                            >
                              Reassign Visit
                            </Button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
