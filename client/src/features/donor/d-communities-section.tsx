import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  MapPin,
  Package,
  Plus,
  Search,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import type {
  CommunityDrivePreview,
  CreateCommunityDraft,
  CreateDriveDraft,
  DonorCommunityPreview,
  VerifiedInstitutionPreview,
} from './d-donor.types';
import {
  CommunityRoleBadge,
  MembershipStatusBadge,
} from './d-status-badge';

const DRIVE_ITEM_OPTIONS = [
  'Clothing (Shirts, Pants, Etc.)',
  'Blankets',
  'Stationery (Books, Pens, Etc.)',
  'Groceries (Rice, Dal, Oil, Etc.)',
  'Essentials (Soaps, Hygiene, Etc.)',
];

type CommunitySubView = 'home' | 'create_community' | 'discover' | 'create_drive';

export interface CommunitiesSectionProps {
  communities: DonorCommunityPreview[];
  drives: CommunityDrivePreview[];
  institutions: VerifiedInstitutionPreview[];
  onCreateCommunity: (draft: CreateCommunityDraft) => Promise<boolean>;
  onJoinCommunity: (communityId: string) => void;
  onCreateDrive: (draft: CreateDriveDraft) => void;
  onSelectCommunity: (community: DonorCommunityPreview) => void;
  onSelectDrive: (drive: CommunityDrivePreview) => void;
}

export function CommunitiesSection({
  communities,
  drives,
  institutions,
  onCreateCommunity,
  onJoinCommunity,
  onCreateDrive,
  onSelectCommunity,
  onSelectDrive,
}: CommunitiesSectionProps) {
  const [subView, setSubView] = useState<CommunitySubView>('home');
  const [searchTerm, setSearchTerm] = useState('');

  // Create Community form state
  const [commName, setCommName] = useState('');
  const [commArea, setCommArea] = useState('');
  const [commCity, setCommCity] = useState('');
  const [commDescription, setCommDescription] = useState('');
  const [commError, setCommError] = useState<string | null>(null);
  const [isCreatingCommunity, setIsCreatingCommunity] = useState(false);

  // Create Drive 4-step wizard state (C2 -> C3 -> C4 -> Review)
  const activeCommunities = useMemo(
    () => communities.filter((c) => c.currentUserStatus === 'ACTIVE'),
    [communities]
  );
  const [driveStep, setDriveStep] = useState<1 | 2 | 3 | 4>(1);
  const [driveTitle, setDriveTitle] = useState('');
  const [driveCommunityId, setDriveCommunityId] = useState(
    activeCommunities[0]?.id ?? ''
  );
  const [driveDescription, setDriveDescription] = useState('');
  const [drivePeriod, setDrivePeriod] = useState('20 Jan – 26 Jan');
  const [driveLocation, setDriveLocation] = useState('');
  const [driveItems, setDriveItems] = useState<string[]>([
    'Clothing (Shirts, Pants, Etc.)',
    'Blankets',
  ]);
  const [driveNotes, setDriveNotes] = useState('');
  const [driveTargetItems, setDriveTargetItems] = useState('150');
  const [driveInstitutionId, setDriveInstitutionId] = useState(
    institutions[0]?.id ?? ''
  );
  const [driveError, setDriveError] = useState<string | null>(null);

  const myCommunities = communities.filter((c) => Boolean(c.currentUserStatus));
  const discoverCommunities = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return communities.filter((c) => {
      if (c.currentUserStatus === 'ACTIVE') return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.area.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [communities, searchTerm]);

  const handleCreateCommunitySubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (
      !commName.trim() ||
      !commArea.trim() ||
      !commCity.trim() ||
      commDescription.trim().length < 10
    ) {
      setCommError(
        'Please enter community name, area, city, and a short description (at least 10 characters).'
      );
      return;
    }
    setCommError(null);
    setIsCreatingCommunity(true);
    try {
      const ok = await onCreateCommunity({
        name: commName.trim(),
        area: commArea.trim(),
        city: commCity.trim(),
        description: commDescription.trim(),
      });
      if (ok) {
        setCommName('');
        setCommArea('');
        setCommCity('');
        setCommDescription('');
        setSubView('home');
      } else {
        setCommError('Unable to create community. Please verify details and retry.');
      }
    } finally {
      setIsCreatingCommunity(false);
    }
  };

  const toggleDriveItem = (item: string) => {
    setDriveItems((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleDriveNext = () => {
    setDriveError(null);
    if (driveStep === 1) {
      if (
        !driveTitle.trim() ||
        !(driveCommunityId || activeCommunities[0]?.id) ||
        !drivePeriod.trim() ||
        !driveLocation.trim()
      ) {
        setDriveError('Please complete drive title, community, period, and location.');
        return;
      }
      if (!driveCommunityId && activeCommunities[0]) {
        setDriveCommunityId(activeCommunities[0].id);
      }
      setDriveStep(2);
      return;
    }

    if (driveStep === 2) {
      if (driveItems.length === 0) {
        setDriveError('Select at least one donation item category.');
        return;
      }
      setDriveStep(3);
      return;
    }

    if (driveStep === 3) {
      if (!driveInstitutionId) {
        setDriveError('Please match your drive with a verified institution.');
        return;
      }
      setDriveStep(4);
    }
  };

  const handleDriveCreateSubmit = () => {
    const resolvedCommId = driveCommunityId || activeCommunities[0]?.id || '';
    if (!resolvedCommId || !driveInstitutionId) {
      setDriveError('Missing community or target institution.');
      return;
    }
    const targetCount = Math.max(10, Number(driveTargetItems) || 150);
    onCreateDrive({
      title: driveTitle.trim(),
      communityId: resolvedCommId,
      description:
        driveDescription.trim() || 'Community-led essentials collection drive.',
      collectionPeriod: drivePeriod.trim(),
      collectionLocation: driveLocation.trim(),
      itemCategories: driveItems.map((i) => i.split(' (')[0]),
      additionalNotes: driveNotes.trim() || undefined,
      targetInstitutionId: driveInstitutionId,
      targetItems: targetCount,
    });
    setDriveStep(1);
    setDriveTitle('');
    setDriveDescription('');
    setDriveLocation('');
    setDriveNotes('');
    setSubView('home');
  };

  // C2–C4. Create a Drive 4-Step Wizard
  if (subView === 'create_drive') {
    const selectedCommunity = activeCommunities.find(
      (c) => c.id === (driveCommunityId || activeCommunities[0]?.id)
    );
    const selectedInstitution = institutions.find(
      (inst) => inst.id === driveInstitutionId
    );

    return (
      <section aria-label="Create a community drive" className="space-y-5">
        <button
          type="button"
          onClick={() => {
            if (driveStep > 1) {
              setDriveStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
            } else {
              setSubView('home');
            }
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {driveStep > 1 ? 'Previous Step' : 'Back to Communities'}
        </button>

        <div className="mx-auto max-w-2xl space-y-6 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-[#2B1A12]">
              Create a Drive
            </h2>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[
              { step: 1, label: 'Details' },
              { step: 2, label: 'Items' },
              { step: 3, label: 'Institution' },
              { step: 4, label: 'Review' },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div
                  className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold ${
                    driveStep >= item.step
                      ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                      : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#8A6A5C]'
                  }`}
                >
                  {item.step}
                </div>
                <p className="mt-1 text-[11px] font-semibold text-[#3A2016]">
                  {item.label}
                </p>
              </div>
            ))}
          </div>

          {driveStep === 1 && (
            <div className="space-y-4">
              <Input
                label="Drive Title *"
                placeholder="e.g. Winter Essentials Drive"
                value={driveTitle}
                onChange={(e) => setDriveTitle(e.target.value)}
              />
              <div>
                <label
                  htmlFor="drive-community-select"
                  className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
                >
                  Community *
                </label>
                <select
                  id="drive-community-select"
                  value={driveCommunityId || activeCommunities[0]?.id || ''}
                  onChange={(e) => setDriveCommunityId(e.target.value)}
                  className="mt-1.5 h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 text-sm text-[#2B1A12]"
                >
                  {activeCommunities.map((comm) => (
                    <option key={comm.id} value={comm.id}>
                      {comm.name}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Description"
                placeholder="Collecting clothes, blankets, and daily essentials..."
                value={driveDescription}
                onChange={(e) => setDriveDescription(e.target.value)}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Collection Period *"
                  value={drivePeriod}
                  onChange={(e) => setDrivePeriod(e.target.value)}
                />
                <Input
                  label="Collection Location *"
                  placeholder="e.g. Community Hall Block A"
                  value={driveLocation}
                  onChange={(e) => setDriveLocation(e.target.value)}
                />
              </div>
            </div>
          )}

          {driveStep === 2 && (
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Choose what to collect
              </p>
              <div className="space-y-2.5">
                {DRIVE_ITEM_OPTIONS.map((option) => (
                  <label
                    key={option}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 text-sm ${
                      driveItems.includes(option)
                        ? 'border-[#B85F38] bg-[#F2D9C9]/55 font-semibold text-[#2B1A12]'
                        : 'border-[#EBD4C6] bg-[#F6E8DF]/60 text-[#2B1A12]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={driveItems.includes(option)}
                      onChange={() => toggleDriveItem(option)}
                      className="h-4 w-4 accent-[#B85F38]"
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Target Item Goal"
                  type="number"
                  min={10}
                  value={driveTargetItems}
                  onChange={(e) => setDriveTargetItems(e.target.value)}
                />
                <Input
                  label="Additional Notes (Optional)"
                  placeholder="Only clean and usable items"
                  value={driveNotes}
                  onChange={(e) => setDriveNotes(e.target.value)}
                />
              </div>
            </div>
          )}

          {driveStep === 3 && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                Match your drive with a verified institution
              </p>
              {institutions.map((inst) => (
                <label
                  key={inst.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${
                    driveInstitutionId === inst.id
                      ? 'border-[#B85F38] bg-[#F2D9C9]/55'
                      : 'border-[#EBD4C6] bg-[#F6E8DF]/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="driveInstitution"
                    checked={driveInstitutionId === inst.id}
                    onChange={() => setDriveInstitutionId(inst.id)}
                    className="mt-1 accent-[#B85F38]"
                  />
                  <div>
                    <p className="text-sm font-bold text-[#2B1A12]">
                      {inst.name}
                    </p>
                    <p className="text-xs text-[#8A6A5C]">
                      Needs: {inst.needsSummary.join(', ') || 'General support'} ·{' '}
                      {typeof inst.distanceKm === 'number'
                        ? `${inst.distanceKm} km away`
                        : `${inst.area}, ${inst.city}`}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          )}

          {driveStep === 4 && (
            <dl className="space-y-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Drive Title</dt>
                <dd className="font-semibold text-[#2B1A12]">{driveTitle}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Community</dt>
                <dd className="font-semibold text-[#2B1A12]">
                  {selectedCommunity?.name}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Collection Window</dt>
                <dd className="font-semibold text-[#2B1A12]">{drivePeriod}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Location</dt>
                <dd className="font-semibold text-[#2B1A12]">{driveLocation}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Matched Institution</dt>
                <dd className="font-semibold text-[#B85F38]">
                  {selectedInstitution?.name}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#8A6A5C]">Goal &amp; Categories</dt>
                <dd className="text-right font-semibold text-[#2B1A12]">
                  {driveTargetItems} items ·{' '}
                  {driveItems.map((i) => i.split(' (')[0]).join(', ')}
                </dd>
              </div>
            </dl>
          )}

          {driveError && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {driveError}
            </p>
          )}

          {driveStep < 4 ? (
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={handleDriveNext}
              className="w-full"
            >
              {driveStep === 1
                ? 'Next: Select Items'
                : driveStep === 2
                  ? 'Next: Choose Institution'
                  : 'Next: Review Drive'}
            </Button>
          ) : (
            <Button
              variant="primary"
              icon={ArrowRight}
              onClick={handleDriveCreateSubmit}
              className="w-full"
            >
              Launch Community Drive
            </Button>
          )}
        </div>
      </section>
    );
  }

  // Create Community Form
  if (subView === 'create_community') {
    return (
      <section aria-label="Create community" className="space-y-5">
        <button
          type="button"
          onClick={() => setSubView('home')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Communities
        </button>

        <form
          onSubmit={(e) => void handleCreateCommunitySubmit(e)}
          noValidate
          className="mx-auto max-w-2xl space-y-4 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8"
        >
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Create a Community
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            You become the CREATOR with permission to approve member requests and
            coordinate community drives.
          </p>

          <Input
            label="Community Name *"
            placeholder="e.g. Indiranagar Caring Neighbours"
            value={commName}
            onChange={(e) => setCommName(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Area / Neighbourhood *"
              placeholder="e.g. Indiranagar"
              value={commArea}
              onChange={(e) => setCommArea(e.target.value)}
            />
            <Input
              label="City *"
              placeholder="e.g. Bengaluru"
              value={commCity}
              onChange={(e) => setCommCity(e.target.value)}
            />
          </div>
          <div>
            <label
              htmlFor="comm-desc"
              className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
            >
              Description *
            </label>
            <textarea
              id="comm-desc"
              rows={3}
              value={commDescription}
              onChange={(e) => setCommDescription(e.target.value)}
              placeholder="Describe your community focus and drives..."
              className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-sm text-[#2B1A12] focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
            />
          </div>

          {commError && (
            <p role="alert" className="text-xs font-medium text-[#A8382A]">
              {commError}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            disabled={isCreatingCommunity}
            className="w-full"
          >
            {isCreatingCommunity ? 'Creating Community...' : 'Create Community'}
          </Button>
        </form>
      </section>
    );
  }

  // Join / Discover Communities
  if (subView === 'discover') {
    return (
      <section aria-label="Discover communities" className="space-y-5">
        <button
          type="button"
          onClick={() => setSubView('home')}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Communities
        </button>

        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Join a Community
          </h2>
          <div className="relative mt-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#8A6A5C]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search communities by name, area, or city..."
              className="h-12 w-full rounded-[14px] border border-[#EBD4C6] bg-[#F6E8DF]/60 pr-4 pl-11 text-sm text-[#2B1A12]"
            />
          </div>
        </div>

        {discoverCommunities.length === 0 ? (
          <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-10 text-center text-sm text-[#8A6A5C]">
            No open communities match your search right now. Create a new
            neighbourhood community to start collaborating.
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {discoverCommunities.map((comm) => (
            <article
              key={comm.id}
              className="hridaya-card-interactive flex flex-col justify-between rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE] p-6"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {comm.currentUserStatus ? (
                    <MembershipStatusBadge status={comm.currentUserStatus} />
                  ) : (
                    <span className="rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6A5C]">
                      Open to Join
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-xl text-[#2B1A12]">
                  {comm.name}
                </h3>
                <p className="mt-1 text-xs text-[#8A6A5C]">
                  <MapPin className="mr-1 inline h-3.5 w-3.5 text-[#B85F38]" />
                  {comm.area}, {comm.city} · {comm.activeMemberCount} members
                </p>
                <p className="mt-2 text-sm text-[#8A6A5C]">{comm.description}</p>
              </div>
              <div className="mt-4 flex gap-2 border-t border-[#EBD4C6] pt-4">
                <Button
                  variant="secondary"
                  onClick={() => onSelectCommunity(comm)}
                  className="flex-1"
                >
                  Details
                </Button>
                {comm.currentUserStatus !== 'PENDING' && (
                  <Button
                    variant="primary"
                    icon={UserPlus}
                    onClick={() => onJoinCommunity(comm.id)}
                    className="flex-1"
                  >
                    Request Join
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
        )}
      </section>
    );
  }

  // C1. Community Home
  return (
    <section aria-label="Communities home" className="space-y-6">
      <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                Communities
              </p>
            </div>
            <h2 className="mt-1 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              Be part of collective impact
            </h2>
            <p className="mt-1 text-sm text-[#8A6A5C]">
              Join a community or start a new neighbourhood collection drive.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setSubView('create_community')}
            className="hridaya-card-interactive flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm font-bold text-[#3A2016] hover:border-[#B85F38]"
          >
            <Plus className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            Create a Community
          </button>
          <button
            type="button"
            onClick={() => setSubView('discover')}
            className="hridaya-card-interactive flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-sm font-bold text-[#3A2016] hover:border-[#B85F38]"
          >
            <Users className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
            Join a Community
          </button>
          <button
            type="button"
            disabled={activeCommunities.length === 0}
            onClick={() => {
              setDriveStep(1);
              setSubView('create_drive');
            }}
            className="hridaya-card-interactive flex cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#3A2016] p-4 text-sm font-bold text-[#FCF4EE] hover:bg-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Package className="h-5 w-5" aria-hidden="true" />
            Create a Drive
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)] lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl text-[#2B1A12]">
              My Communities
            </h3>
            <button
              type="button"
              onClick={() => setSubView('discover')}
              className="cursor-pointer text-xs font-semibold text-[#B85F38] hover:underline"
            >
              Discover more
            </button>
          </div>

          <div className="space-y-3">
            {myCommunities.length === 0 ? (
              <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-5 text-center text-xs text-[#8A6A5C]">
                You haven&apos;t joined any communities yet. Create one or request
                to join an active neighbourhood circle.
              </div>
            ) : (
            myCommunities.map((comm) => (
              <button
                key={comm.id}
                type="button"
                onClick={() => onSelectCommunity(comm)}
                className="hridaya-card-interactive flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 p-4 text-left"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#2B1A12]">{comm.name}</p>
                    {comm.currentUserRole && (
                      <CommunityRoleBadge role={comm.currentUserRole} />
                    )}
                    {comm.currentUserStatus && (
                      <MembershipStatusBadge status={comm.currentUserStatus} />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#8A6A5C]">
                    <Shield className="mr-1 inline h-3.5 w-3.5 text-[#B85F38]" />
                    {comm.activeMemberCount} members · {comm.activeDriveCount} active
                    drives
                  </p>
                </div>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-[#8A6A5C]"
                  aria-hidden="true"
                />
              </button>
            ))
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_2px_10px_rgba(80,40,20,0.06)] lg:col-span-5">
          <h3 className="font-display text-xl text-[#2B1A12]">Active Drives</h3>
          {drives.length === 0 ? (
            <div className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-5 text-center text-xs text-[#8A6A5C]">
              No active community drives yet. Active community members can launch
              a drive above.
            </div>
          ) : (
          drives.map((drive) => {
            const pct =
              drive.targetItems > 0
                ? Math.min(
                    100,
                    Math.round((drive.collectedItems / drive.targetItems) * 100)
                  )
                : 0;
            return (
              <button
                key={drive.id}
                type="button"
                onClick={() => onSelectDrive(drive)}
                className="hridaya-card-interactive w-full cursor-pointer space-y-3 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/70 p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#2B1A12]">
                      {drive.title}
                    </p>
                    <p className="text-xs text-[#8A6A5C]">
                      {drive.communityName}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#B85F38]">{pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBD4C6]">
                  <div
                    className="h-full rounded-full bg-[#B85F38]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#3A2016]">
                  <Building2
                    className="h-3.5 w-3.5 text-[#B85F38]"
                    aria-hidden="true"
                  />
                  {drive.targetInstitutionName} ({drive.collectedItems}/
                  {drive.targetItems} items)
                </p>
              </button>
            );
          })
          )}
        </div>
      </div>
    </section>
  );
}
