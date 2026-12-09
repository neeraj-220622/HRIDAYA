import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  MapPin,
  PackagePlus,
  Truck,
  Users,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import type { CommunityDrivePreview } from './d-donor.types';

export interface DriveDetailProps {
  drive: CommunityDrivePreview;
  onBack: () => void;
  onLogInventory: (driveId: string, addedItems: number) => void;
  onSchedulePickup: (driveId: string, scheduleLabel: string) => void;
  onCompleteDrive: (driveId: string) => void;
  onViewContributions: () => void;
}

export function DriveDetail({
  drive,
  onBack,
  onLogInventory,
  onSchedulePickup,
  onCompleteDrive,
  onViewContributions,
}: DriveDetailProps) {
  const [activeAction, setActiveAction] = useState<
    'none' | 'inventory' | 'pickup'
  >('none');
  const [addedItemsInput, setAddedItemsInput] = useState('10');
  const [pickupDateInput, setPickupDateInput] = useState('2026-12-14');
  const [pickupSlotInput, setPickupSlotInput] = useState('10:00 AM – 12:00 PM');

  const progressPct =
    drive.targetItems > 0
      ? Math.min(100, Math.round((drive.collectedItems / drive.targetItems) * 100))
      : 0;

  const handleInventorySubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const count = Number(addedItemsInput);
    if (!Number.isInteger(count) || count < 1) return;
    onLogInventory(drive.id, count);
    setActiveAction('none');
  };

  const handlePickupSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSchedulePickup(drive.id, `${pickupDateInput} · ${pickupSlotInput}`);
    setActiveAction('none');
  };

  return (
    <section aria-label="Drive progress and actions" className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016] hover:bg-[#F2D9C9]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Communities
      </button>

      <div className="mx-auto max-w-2xl space-y-5 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE] p-6 shadow-[0_4px_18px_rgba(80,40,20,0.08)] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#B85F38]/40 bg-[#F2D9C9] px-3 py-0.5 text-[11px] font-semibold text-[#3A2016]">
                {drive.status === 'COMPLETED'
                  ? 'Completed'
                  : drive.status === 'PICKUP_SCHEDULED'
                    ? 'Pickup Scheduled'
                    : 'Ongoing'}
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl text-[#2B1A12] sm:text-3xl">
              {drive.title}
            </h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85F38]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {drive.communityName}
            </p>
          </div>
        </div>

        <div className="space-y-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4 text-xs text-[#3A2016]">
          <p className="inline-flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            <span>{drive.collectionPeriod}</span>
          </p>
          <p className="block inline-flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            <span>{drive.collectionLocation}</span>
          </p>
          <p className="block inline-flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            <span>Matched Institution: {drive.targetInstitutionName}</span>
          </p>
          {drive.pickupScheduleLabel && (
            <p className="block inline-flex items-center gap-2 font-semibold text-[#B85F38]">
              <Truck className="h-4 w-4" aria-hidden="true" />
              <span>Pickup scheduled: {drive.pickupScheduleLabel}</span>
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-4">
          <div className="flex items-baseline justify-between text-xs font-semibold">
            <span className="text-[#3A2016]">Collection Progress</span>
            <span className="text-[#B85F38]">{progressPct}%</span>
          </div>
          <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-[#F2D9C9]">
            <div
              className="h-full rounded-full bg-[#B85F38] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#8A6A5C]">
            <strong>{drive.collectedItems}</strong> / {drive.targetItems} items
            collected · Categories: {drive.itemCategories.join(', ')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            disabled={drive.status === 'COMPLETED'}
            onClick={() =>
              setActiveAction((prev) =>
                prev === 'inventory' ? 'none' : 'inventory'
              )
            }
            className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-3 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PackagePlus className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            Inventory
          </button>

          <button
            type="button"
            disabled={drive.status === 'COMPLETED'}
            onClick={() =>
              setActiveAction((prev) => (prev === 'pickup' ? 'none' : 'pickup'))
            }
            className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-3 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Truck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            Schedule Pickup
          </button>

          <button
            type="button"
            disabled={drive.status === 'COMPLETED'}
            onClick={() => onCompleteDrive(drive.id)}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-3 text-xs font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
            Complete Drive
          </button>
        </div>

        {activeAction === 'inventory' && (
          <form
            onSubmit={handleInventorySubmit}
            className="space-y-3 rounded-2xl border border-[#B85F38]/40 bg-[#F6E8DF]/70 p-4"
          >
            <Input
              label="Add collected items to inventory"
              type="number"
              min={1}
              step={1}
              value={addedItemsInput}
              onChange={(e) => setAddedItemsInput(e.target.value)}
            />
            <Button type="submit" variant="primary" className="w-full">
              Update Drive Inventory
            </Button>
          </form>
        )}

        {activeAction === 'pickup' && (
          <form
            onSubmit={handlePickupSubmit}
            className="space-y-3 rounded-2xl border border-[#B85F38]/40 bg-[#F6E8DF]/70 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Pickup date"
                type="date"
                value={pickupDateInput}
                onChange={(e) => setPickupDateInput(e.target.value)}
              />
              <Input
                label="Time window"
                type="text"
                value={pickupSlotInput}
                onChange={(e) => setPickupSlotInput(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" className="w-full">
              Confirm Pickup Schedule
            </Button>
          </form>
        )}

        <Button
          variant="primary"
          icon={ArrowRight}
          onClick={onViewContributions}
          className="w-full"
        >
          View Contributions
        </Button>
      </div>
    </section>
  );
}
