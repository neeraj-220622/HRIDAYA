import { ShieldCheck, UserCheck } from 'lucide-react';
import { Input } from '../../components/common/Input';
import type { AuthUser } from '../../types/auth';
import type {
  OnboardingFieldErrors,
  OnboardingFormState,
} from './i-institution.types';

export interface OnboardingStepRepresentativeProps {
  user: AuthUser | null;
  form: OnboardingFormState;
  errors: OnboardingFieldErrors;
  disabled?: boolean;
  onUpdateField: <K extends keyof OnboardingFormState>(
    field: K,
    value: OnboardingFormState[K]
  ) => void;
}

export function OnboardingStepRepresentative({
  user,
  form,
  errors,
  disabled = false,
  onUpdateField,
}: OnboardingStepRepresentativeProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
          <UserCheck className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
            Step 2 of 4
          </p>
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Representative Details
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            Confirm your role and contact phone. Your account identity is linked automatically.
          </p>
        </div>
      </div>

      <div className="rounded-[18px] border border-[#EBD4C6] bg-[#F6E8DF]/75 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#3A2016]">
          <ShieldCheck className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
          <span>Verified From Your HRIDAYA Account</span>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
              Representative Full Name
            </p>
            <p className="mt-1 text-sm font-semibold text-[#2B1A12]">
              {user?.name ?? 'Authenticated User'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8A6A5C]">
              Official Account Email
            </p>
            <p className="mt-1 break-all text-sm font-medium text-[#2B1A12]">
              {user?.email ?? 'Authenticated Email'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Designation"
          name="representativeDesignation"
          placeholder="e.g., Managing Trustee, Superintendent"
          value={form.representativeDesignation}
          error={errors.representativeDesignation}
          disabled={disabled}
          onChange={(e) =>
            onUpdateField('representativeDesignation', e.target.value)
          }
        />
        <Input
          label="Representative Contact Phone"
          name="representativeContactPhone"
          type="tel"
          placeholder="9845012345"
          value={form.representativeContactPhone}
          error={errors.representativeContactPhone}
          disabled={disabled}
          onChange={(e) =>
            onUpdateField('representativeContactPhone', e.target.value)
          }
        />
      </div>
    </div>
  );
}
