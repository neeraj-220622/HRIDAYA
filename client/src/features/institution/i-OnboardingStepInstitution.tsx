import { useId } from 'react';
import { Building2, Heart, Users } from 'lucide-react';
import { Input } from '../../components/common/Input';
import {
  INSTITUTION_TYPE_OPTIONS,
  type OnboardingFieldErrors,
  type OnboardingFormState,
} from './i-institution.types';

export interface OnboardingStepInstitutionProps {
  form: OnboardingFormState;
  errors: OnboardingFieldErrors;
  disabled?: boolean;
  onUpdateField: <K extends keyof OnboardingFormState>(
    field: K,
    value: OnboardingFormState[K]
  ) => void;
}

export function OnboardingStepInstitution({
  form,
  errors,
  disabled = false,
  onUpdateField,
}: OnboardingStepInstitutionProps) {
  const typeGroupId = useId();
  const descriptionId = useId();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 border-b border-[#EBD4C6] pb-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2D9C9] text-[#B85F38]">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#B85F38]">
            Step 1 of 4
          </p>
          <h2 className="font-display text-2xl text-[#2B1A12]">
            Institution Details
          </h2>
          <p className="text-xs text-[#8A6A5C]">
            Tell us about your orphanage or old-age home and official registration.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        <span
          id={typeGroupId}
          className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
        >
          Institution Type
        </span>
        <div
          role="radiogroup"
          aria-labelledby={typeGroupId}
          className="grid gap-3.5 sm:grid-cols-2"
        >
          {INSTITUTION_TYPE_OPTIONS.map((option) => {
            const isSelected = form.institutionType === option.value;
            const Icon = option.value === 'ORPHANAGE' ? Users : Heart;
            return (
              <label
                key={option.value}
                className={`flex cursor-pointer items-start gap-3.5 rounded-[18px] border p-4 transition-all ${
                  isSelected
                    ? 'border-[#B85F38] bg-[#F2D9C9]/60 shadow-[0_4px_14px_rgba(184,95,56,0.14)]'
                    : 'border-[#EBD4C6] bg-[#FCF4EE] hover:border-[#E9B68F] hover:bg-[#F6E8DF]/40'
                }`}
              >
                <input
                  type="radio"
                  name="institutionType"
                  value={option.value}
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => onUpdateField('institutionType', option.value)}
                  className="sr-only"
                />
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? 'bg-[#B85F38] text-[#FCF4EE]'
                      : 'bg-[#F2D9C9] text-[#3A2016]'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-bold text-[#2B1A12]">
                    {option.label}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#8A6A5C]">
                    {option.summary}
                  </span>
                </div>
              </label>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Official Institution Name"
          name="name"
          placeholder="e.g., Asha Kiran Children Home"
          value={form.name}
          error={errors.name}
          disabled={disabled}
          onChange={(e) => onUpdateField('name', e.target.value)}
        />
        <Input
          label="Government Registration Number"
          name="registrationNumber"
          placeholder="e.g., REG/KA/2021/0042"
          value={form.registrationNumber}
          error={errors.registrationNumber}
          disabled={disabled}
          onChange={(e) => onUpdateField('registrationNumber', e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Institution Email"
          name="contactEmail"
          type="email"
          placeholder="office@institution.org"
          value={form.contactEmail}
          error={errors.contactEmail}
          disabled={disabled}
          onChange={(e) => onUpdateField('contactEmail', e.target.value)}
        />
        <Input
          label="Institution Phone"
          name="contactPhone"
          type="tel"
          placeholder="9876543210"
          value={form.contactPhone}
          error={errors.contactPhone}
          disabled={disabled}
          onChange={(e) => onUpdateField('contactPhone', e.target.value)}
        />
        <Input
          label="Resident Capacity"
          name="residentCapacity"
          type="number"
          min={1}
          max={10000}
          placeholder="e.g., 60"
          value={form.residentCapacity}
          error={errors.residentCapacity}
          disabled={disabled}
          onChange={(e) => onUpdateField('residentCapacity', e.target.value)}
        />
      </div>

      <div className="w-full">
        <label
          htmlFor={descriptionId}
          className="block text-xs font-semibold tracking-wide text-[#8A6A5C]"
        >
          Care Focus &amp; Overview (Optional)
        </label>
        <textarea
          id={descriptionId}
          name="description"
          rows={3}
          disabled={disabled}
          placeholder="Briefly share resident age groups, daily care programs, or key community support priorities..."
          value={form.description}
          onChange={(e) => onUpdateField('description', e.target.value)}
          className="mt-1.5 w-full rounded-[14px] border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#8A6A5C]/70 transition-colors focus-visible:border-[#B85F38] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] disabled:cursor-not-allowed disabled:opacity-55"
        />
      </div>
    </div>
  );
}
