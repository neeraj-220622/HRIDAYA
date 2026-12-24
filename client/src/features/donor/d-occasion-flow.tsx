import { useEffect, useMemo, useState } from 'react';
import { useAICompanionContext } from '../../components/chatbot/chatbot.context';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Cake,
  Calendar,
  CheckCircle2,
  Heart,
  MoreHorizontal,
  PartyPopper,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import type {
  CreateOccasionDraft,
  OccasionCategory,
  OccasionRequestStatus,
  OccasionScheduleItem,
  SpecialOccasionRequestPreview,
  VerifiedInstitutionPreview,
} from './d-donor.types';
import { OccasionStatusBadge } from './d-status-badge';

const OCCASION_OPTIONS: ReadonlyArray<{
  key: OccasionCategory;
  label: string;
  icon: typeof Cake;
}> = [
  { key: 'BIRTHDAY', label: 'Birthday', icon: Cake },
  { key: 'ANNIVERSARY', label: 'Anniversary', icon: PartyPopper },
  { key: 'FESTIVAL', label: 'Festival', icon: Sparkles },
  { key: 'SPECIAL_EVENT', label: 'Special Event', icon: Calendar },
  { key: 'REMEMBRANCE', label: 'Remembrance', icon: Heart },
  { key: 'OTHER', label: 'Other', icon: MoreHorizontal },
];

const CONTRIBUTION_CHOICES = [
  'Donate Items (Food, Clothes, etc.)',
  'Organize an Activity (Games, Session)',
  'Miscellaneous Support (Gifts, Decor, etc.)',
];

const ACTIVITY_CHOICES = [
  'Games / Fun Activities',
  'Interaction Session',
  'Skill Activity (Drawing, Craft, etc.)',
  'Meal & Refreshment Sharing',
  'Other',
];

export interface SpecialOccasionFlowProps {
  institutions: VerifiedInstitutionPreview[];
  requests: SpecialOccasionRequestPreview[];
  initialScreen?: 'wizard' | 'tracking';
  onBackHome: () => void;
  onSubmitRequest: (
    draft: CreateOccasionDraft
  ) => Promise<SpecialOccasionRequestPreview>;
}

export function SpecialOccasionFlow({
  institutions,
  requests,
  initialScreen = 'wizard',
  onBackHome,
  onSubmitRequest,
}: SpecialOccasionFlowProps) {
  const [screen, setScreen] = useState<'wizard' | 'submitted' | 'tracking'>(
    initialScreen
  );
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  const [category, setCategory] = useState<OccasionCategory>('BIRTHDAY');
  const [title, setTitle] = useState('My Birthday Celebration');
  const [occasionDate, setOccasionDate] = useState('2026-12-26');
  const [description, setDescription] = useState(
    'I would like to celebrate my birthday with the children at an institution.'
  );
  const [contributionTypes, setContributionTypes] = useState<string[]>([
    CONTRIBUTION_CHOICES[0],
    CONTRIBUTION_CHOICES[1],
  ]);
  const [proposedActivities, setProposedActivities] = useState<string[]>([
    'Games / Fun Activities',
    'Interaction Session',
  ]);
  const [itinerary, setItinerary] = useState<OccasionScheduleItem[]>([
    { id: 'slot-1', time: '10:00 AM', activity: 'Arrival & Setup' },
    { id: 'slot-2', time: '10:30 AM', activity: 'Activities' },
    { id: 'slot-3', time: '12:00 PM', activity: 'Meal & Sharing Session' },
  ]);
  const [newSlotTime, setNewSlotTime] = useState('01:00 PM');
  const [newSlotActivity, setNewSlotActivity] = useState('');

  const [instSearch, setInstSearch] = useState('');
  const [instFilter, setInstFilter] = useState<
    'ALL' | 'ORPHANAGE' | 'OLD_AGE_HOME'
  >('ALL');
  const [selectedInstId, setSelectedInstId] = useState(
    institutions[0]?.id ?? ''
  );
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] =
    useState<SpecialOccasionRequestPreview | null>(null);
  const [trackingFilter, setTrackingFilter] = useState<
    'ALL' | OccasionRequestStatus
  >('ALL');

  const aiContext = useAICompanionContext();
  const {
    registerForm,
    syncFormValues,
    unregisterForm,
    consumeFormPatch,
    notifySubmissionConfirmed,
    pendingPatch,
  } = aiContext ?? {};

  useEffect(() => {
    registerForm?.('donor_celebrate_occasion', {
      occasionCategory: category,
      title,
      occasionDate,
      description,
    });
    return () => {
      unregisterForm?.('donor_celebrate_occasion');
    };
  }, [registerForm, unregisterForm]);

  useEffect(() => {
    syncFormValues?.('donor_celebrate_occasion', {
      occasionCategory: category,
      title,
      occasionDate,
      description,
    });
  }, [category, title, occasionDate, description, syncFormValues]);

  useEffect(() => {
    if (!pendingPatch || pendingPatch.formId !== 'donor_celebrate_occasion') {
      return;
    }
    for (const upd of pendingPatch.updates) {
      switch (upd.field) {
        case 'occasionCategory':
          if (typeof upd.value === 'string') {
            setCategory(upd.value as OccasionCategory);
          }
          break;
        case 'title':
          setTitle(String(upd.value ?? ''));
          break;
        case 'occasionDate':
          setOccasionDate(String(upd.value ?? ''));
          break;
        case 'description':
          setDescription(String(upd.value ?? ''));
          break;
        default:
          break;
      }
    }
    setScreen('wizard');
    setStep(2);
    consumeFormPatch?.('donor_celebrate_occasion', pendingPatch.nonce);
  }, [pendingPatch, consumeFormPatch]);

  const filteredInstitutions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    return institutions.filter((inst) => {
      if (instFilter !== 'ALL' && inst.institutionType !== instFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inst.name.toLowerCase().includes(q) ||
        inst.area.toLowerCase().includes(q) ||
        inst.city.toLowerCase().includes(q)
      );
    });
  }, [institutions, instFilter, instSearch]);

  const toggleItem = (
    list: string[],
    setter: (next: string[]) => void,
    item: string
  ) => {
    setter(
      list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
    );
  };

  const addScheduleRow = () => {
    if (!newSlotActivity.trim()) return;
    setItinerary((prev) => [
      ...prev,
      {
        id: `slot-${Date.now()}`,
        time: newSlotTime.trim() || 'TBD',
        activity: newSlotActivity.trim(),
      },
    ]);
    setNewSlotActivity('');
  };

  const handleNext = () => {
    setWizardError(null);
    if (step === 2 && (!title.trim() || !occasionDate.trim())) {
      setWizardError('Please enter an occasion title and date.');
      return;
    }
    if (step === 4 && !selectedInstId) {
      setWizardError('Please select a verified institution.');
      return;
    }
    setStep((prev) => Math.min(5, prev + 1) as 1 | 2 | 3 | 4 | 5);
  };

  const handleSubmit = async () => {
    setWizardError(null);
    setIsSubmitting(true);
    try {
      const created = await onSubmitRequest({
        occasionCategory: category,
        title: title.trim(),
        occasionDate,
        description: description.trim(),
        contributionTypes,
        proposedActivities,
        itinerary,
        institutionId: selectedInstId,
      });
      setSubmittedRequest(created);
      setScreen('submitted');
      notifySubmissionConfirmed?.(
        'donor_celebrate_occasion',
        `Your Celebrate with Purpose request "${created.title}" has been submitted!`
      );
    } catch (error: unknown) {
      setWizardError(
        error instanceof Error
          ? error.message
          : 'Unable to submit special occasion request.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // D-OC8. My Occasion Requests Tracking
  if (screen === 'tracking') {
    const filteredReqs =
      trackingFilter === 'ALL'
        ? requests
        : requests.filter((r) => r.status === trackingFilter);

    return (
      <section aria-label="My occasion requests" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Donor Home
          </button>

          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setStep(1);
              setScreen('wizard');
            }}
          >
            Plan Another Occasion
          </Button>
        </div>

        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-[#2B1A12]">
                My Occasion Requests
              </h2>
              <p className="text-xs text-[#8A6A5C]">
                Track institution responses for your Celebrate with Purpose plans.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { key: 'ALL', label: `All (${requests.length})` },
                  {
                    key: 'PENDING',
                    label: `Pending (${requests.filter((r) => r.status === 'PENDING').length})`,
                  },
                  {
                    key: 'APPROVED',
                    label: `Approved (${requests.filter((r) => r.status === 'APPROVED').length})`,
                  },
                  {
                    key: 'REJECTED',
                    label: `Rejected (${requests.filter((r) => r.status === 'REJECTED').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTrackingFilter(tab.key)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold ${
                    trackingFilter === tab.key
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {filteredReqs.length === 0 ? (
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/65 p-5 text-center text-xs text-[#8A6A5C]">
                No occasion requests match this status yet.
              </div>
            ) : (
            filteredReqs.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg text-[#2B1A12]">
                      {req.title}
                    </h3>
                    <p className="text-xs text-[#8A6A5C]">
                      {req.institutionName} · {req.occasionDate}
                    </p>
                  </div>
                  <OccasionStatusBadge status={req.status} />
                </div>
                {req.institutionRemarks && (
                  <p className="mt-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs text-[#3A2016]">
                    <strong>Institution note:</strong> {req.institutionRemarks}
                  </p>
                )}
              </div>
            ))
            )}
          </div>
        </div>
      </section>
    );
  }

  // D-OC7. Request Submitted Confirmation
  if (screen === 'submitted' && submittedRequest) {
    return (
      <section aria-label="Occasion request submitted" className="space-y-5">
        <div className="mx-auto max-w-xl rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-8 text-center shadow-[0_6px_24px_rgba(80,40,20,0.09)]">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
          </span>
          <h2 className="mt-4 font-display text-3xl text-[#2B1A12]">
            Request Submitted!
          </h2>
          <p className="mt-2 text-sm text-[#8A6A5C]">
            Your special occasion request has been sent to{' '}
            <strong>{submittedRequest.institutionName}</strong> for approval.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={() => setScreen('tracking')}
              className="flex-1"
            >
              Track Request
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStep(1);
                setScreen('wizard');
              }}
              className="flex-1"
            >
              Plan Another Occasion
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const selectedInstitution = institutions.find((i) => i.id === selectedInstId);

  // D-OC2 to D-OC6 Wizard
  return (
    <section aria-label="Special occasion wizard" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (step > 1) {
              setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4 | 5);
            } else {
              onBackHome();
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {step > 1 ? 'Previous Step' : 'Back to Donor Home'}
        </button>

        <button
          type="button"
          onClick={() => setScreen('tracking')}
          className="cursor-pointer text-xs font-semibold text-[#B85F38] hover:underline"
        >
          View My Occasion Requests ({requests.length}) →
        </button>
      </div>

      <div className="mx-auto max-w-2xl space-y-6 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
              Celebrate with Purpose · Step {step} of 5
            </p>
            <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">
              {step === 1
                ? 'Choose Occasion'
                : step === 2
                  ? 'Occasion Details'
                  : step === 3
                    ? 'Plan & Itinerary'
                    : step === 4
                      ? 'Select Institution'
                      : 'Review Request'}
            </h2>
          </div>
        </div>

        {step === 1 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {OCCASION_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = category === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setCategory(opt.key)}
                  className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border p-5 text-center transition-colors ${
                    active
                      ? 'border-[#B85F38] bg-[#F2D9C9]/75 text-[#3A2016]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF]/60 text-[#8A6A5C] hover:border-[#B85F38]'
                  }`}
                >
                  <Icon className="h-6 w-6 text-[#B85F38]" aria-hidden="true" />
                  <span className="text-xs font-bold text-[#2B1A12]">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Input
              label="Occasion Title *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label="Occasion Date *"
              type="date"
              value={occasionDate}
              onChange={(e) => setOccasionDate(e.target.value)}
            />
            <div>
              <label
                htmlFor="occasion-desc"
                className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
              >
                Brief Description
              </label>
              <textarea
                id="occasion-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12]"
              />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#8A6A5C]">
                Type of Contribution
              </p>
              {CONTRIBUTION_CHOICES.map((choice) => (
                <label
                  key={choice}
                  className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#2B1A12]"
                >
                  <input
                    type="checkbox"
                    checked={contributionTypes.includes(choice)}
                    onChange={() =>
                      toggleItem(
                        contributionTypes,
                        setContributionTypes,
                        choice
                      )
                    }
                    className="h-4 w-4 accent-[#B85F38]"
                  />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Proposed Activities
              </p>
              {ACTIVITY_CHOICES.map((act) => (
                <label
                  key={act}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3.5 py-2.5 text-xs font-medium text-[#2B1A12]"
                >
                  <input
                    type="checkbox"
                    checked={proposedActivities.includes(act)}
                    onChange={() =>
                      toggleItem(
                        proposedActivities,
                        setProposedActivities,
                        act
                      )
                    }
                    className="h-4 w-4 accent-[#B85F38]"
                  />
                  <span>{act}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Tentative Schedule (Optional)
              </p>
              {itinerary.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#F6E8DF]/60 px-3.5 py-2 text-xs"
                >
                  <span>
                    <strong>{item.time}</strong> — {item.activity}
                  </span>
                  <button
                    type="button"
                    aria-label="Remove schedule item"
                    onClick={() =>
                      setItinerary((prev) =>
                        prev.filter((row) => row.id !== item.id)
                      )
                    }
                    className="cursor-pointer text-[#8A6A5C] hover:text-[#A8382A]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newSlotTime}
                  onChange={(e) => setNewSlotTime(e.target.value)}
                  placeholder="Time"
                  className="h-10 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs sm:w-28"
                />
                <input
                  type="text"
                  value={newSlotActivity}
                  onChange={(e) => setNewSlotActivity(e.target.value)}
                  placeholder="Activity (e.g. Story time)"
                  className="h-10 flex-1 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={addScheduleRow}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#B85F38] bg-[#F2D9C9]/70 px-3 text-xs font-semibold text-[#3A2016]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Activity
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={instSearch}
                onChange={(e) => setInstSearch(e.target.value)}
                placeholder="Search by name or location..."
                className="h-11 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/60 pr-4 pl-11 text-sm"
              />
            </div>
            <div className="flex gap-2">
              {(
                [
                  { key: 'ALL', label: 'All' },
                  { key: 'ORPHANAGE', label: 'Child-care' },
                  { key: 'OLD_AGE_HOME', label: 'Old-age' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setInstFilter(tab.key)}
                  className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold ${
                    instFilter === tab.key
                      ? 'bg-[#3A2016] text-[#FCF4EE]'
                      : 'bg-[#F6E8DF] text-[#8A6A5C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="space-y-2.5">
              {filteredInstitutions.length === 0 ? (
                <p className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4 text-center text-xs text-[#8A6A5C]">
                  No verified institutions match your search.
                </p>
              ) : (
              filteredInstitutions.map((inst) => (
                <label
                  key={inst.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${
                    selectedInstId === inst.id
                      ? 'border-[#B85F38] bg-[#F2D9C9]/55'
                      : 'border-[#EBD4C6] bg-[#F6E8DF]/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="occasionInstitution"
                    checked={selectedInstId === inst.id}
                    onChange={() => setSelectedInstId(inst.id)}
                    className="mt-1 accent-[#B85F38]"
                  />
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-sm font-bold text-[#2B1A12]">
                      <Building2
                        className="h-4 w-4 text-[#B85F38]"
                        aria-hidden="true"
                      />
                      {inst.name}
                    </p>
                    <p className="text-xs text-[#8A6A5C]">
                      {inst.residentLabel} · Verified ·{' '}
                      {typeof inst.distanceKm === 'number'
                        ? `${inst.distanceKm} km away`
                        : `${inst.area}, ${inst.city}`}
                    </p>
                  </div>
                </label>
              ))
              )}
            </div>
          </div>
        )}

        {step === 5 && (
          <dl className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Occasion</dt>
              <dd className="font-semibold text-[#2B1A12]">{title}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Date</dt>
              <dd className="font-semibold text-[#2B1A12]">{occasionDate}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Institution</dt>
              <dd className="font-semibold text-[#B85F38]">
                {selectedInstitution?.name}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Activities</dt>
              <dd className="text-right font-semibold text-[#2B1A12]">
                {proposedActivities.join(', ') || 'None specified'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#8A6A5C]">Contribution</dt>
              <dd className="text-right font-semibold text-[#2B1A12]">
                {contributionTypes.join(', ') || 'None specified'}
              </dd>
            </div>
          </dl>
        )}

        {wizardError && (
          <p role="alert" className="text-xs font-medium text-[#A8382A]">
            {wizardError}
          </p>
        )}

        {step < 5 ? (
          <Button
            variant="primary"
            icon={ArrowRight}
            onClick={handleNext}
            className="w-full"
          >
            {step === 1 ? 'Continue' : 'Next'}
          </Button>
        ) : (
          <Button
            variant="primary"
            icon={ArrowRight}
            disabled={isSubmitting}
            onClick={() => void handleSubmit()}
            className="w-full"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Request'}
          </Button>
        )}
      </div>
    </section>
  );
}
