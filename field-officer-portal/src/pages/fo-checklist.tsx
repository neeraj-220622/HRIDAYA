import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Save,
  Send,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { OfficerShell } from '../components/fo-shell';
import { Step5EvidenceSection } from '../components/fo-step5-evidence';
import { parseApiError } from '../services/api';
import {
  fetchVisitWorkspace,
  saveVisitChecklist,
  submitInspectionReport,
} from '../services/fieldOfficer.service';
import type {
  ChecklistItemDefinition,
  ChecklistResponseItem,
  InstitutionType,
  VisitWorkspace,
} from '../types/fieldOfficer';

interface StepConfig {
  stepNumber: number;
  shortLabel: string;
  title: string;
  sectionKeys: string[];
}

function getStepsForType(institutionType: InstitutionType): StepConfig[] {
  if (institutionType === 'ORPHANAGE') {
    return [
      {
        stepNumber: 1,
        shortLabel: 'Identity',
        title: 'Institution Identity & Registration',
        sectionKeys: ['IDENTITY_REGISTRATION'],
      },
      {
        stepNumber: 2,
        shortLabel: 'Residents',
        title: 'Residents & Capacity',
        sectionKeys: ['CHILDREN_ACCOMMODATION'],
      },
      {
        stepNumber: 3,
        shortLabel: 'Facilities',
        title: 'Facilities & Living Conditions',
        sectionKeys: ['FOOD_HYGIENE'],
      },
      {
        stepNumber: 4,
        shortLabel: 'Safety & Records',
        title: 'Safety, Staff & Records',
        sectionKeys: ['CHILD_CARE_SAFETY', 'MANAGEMENT_RECORDS'],
      },
      {
        stepNumber: 5,
        shortLabel: 'Review',
        title: 'Observations & Final Review',
        sectionKeys: [],
      },
    ];
  }

  return [
    {
      stepNumber: 1,
      shortLabel: 'Identity',
      title: 'Institution Identity & Registration',
      sectionKeys: ['IDENTITY_REGISTRATION'],
    },
    {
      stepNumber: 2,
      shortLabel: 'Residents',
      title: 'Residents & Capacity',
      sectionKeys: ['RESIDENTS_ACCOMMODATION'],
    },
    {
      stepNumber: 3,
      shortLabel: 'Facilities',
      title: 'Facilities & Living Conditions',
      sectionKeys: ['ACCESSIBILITY_HYGIENE'],
    },
    {
      stepNumber: 4,
      shortLabel: 'Safety & Records',
      title: 'Safety, Staff & Records',
      sectionKeys: ['HEALTH_SAFETY', 'MANAGEMENT_RECORDS'],
    },
    {
      stepNumber: 5,
      shortLabel: 'Review',
      title: 'Observations & Final Review',
      sectionKeys: [],
    },
  ];
}

function isItemAnswered(resp: ChecklistResponseItem | undefined): boolean {
  if (!resp) return false;
  return Boolean(resp.observedValue?.trim());
}

function detectConsistencyWarnings(
  institutionType: InstitutionType,
  responses: ChecklistResponseItem[],
  declaredCapacity?: number
): string[] {
  const warnings: string[] = [];
  const prefix = institutionType === 'ORPHANAGE' ? 'orph' : 'oah';

  const q4 = responses.find((r) => r.itemId === `${prefix}-4`);
  const q6 = responses.find((r) => r.itemId === `${prefix}-6`);
  const q7 = responses.find((r) => r.itemId === `${prefix}-7`);
  const q8 = responses.find((r) => r.itemId === `${prefix}-8`);

  const countVal =
    q7?.observedValue?.trim() !== '' && q7?.observedValue !== undefined
      ? Number(q7.observedValue)
      : null;

  if (q6?.observedValue === 'No' && countVal !== null && countVal > 0) {
    warnings.push(
      `Contradiction: Question 6 ("Are residents currently residing?") is "No", but observed resident count is ${countVal}.`
    );
  }
  if (q6?.observedValue === 'Yes' && countVal !== null && countVal === 0) {
    warnings.push(
      'Contradiction: Question 6 ("Are residents currently residing?") is "Yes", but observed resident count is 0.'
    );
  }
  if (
    declaredCapacity !== undefined &&
    countVal !== null &&
    Number.isFinite(countVal) &&
    countVal > declaredCapacity
  ) {
    if (q8?.observedValue === 'Yes') {
      warnings.push(
        `Contradiction: Observed resident count (${countVal}) exceeds declared capacity (${declaredCapacity}), yet Question 8 ("Within declared capacity?") is "Yes".`
      );
    } else {
      warnings.push(
        `Capacity discrepancy: Observed resident count (${countVal}) exceeds declared capacity (${declaredCapacity}).`
      );
    }
  }
  if (q4?.observedValue === 'No') {
    warnings.push(
      'Discrepancy flagged: Physical registration number does not match the submitted registration certificate (Question 4).'
    );
  }

  return warnings;
}

export function OfficerChecklistPage() {
  const { visitId } = useParams<{ visitId: string }>();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState<VisitWorkspace | null>(null);
  const [responses, setResponses] = useState<ChecklistResponseItem[]>([]);
  const [overallObservations, setOverallObservations] = useState('');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!visitId) return;

    setLoading(true);
    fetchVisitWorkspace(visitId)
      .then((ws) => {
        setWorkspace(ws);
        setResponses(ws.visit.checklistResponses);
        setOverallObservations(ws.visit.overallObservations || '');
        setHasUnsavedChanges(false);
      })
      .catch((err) => setError(parseApiError(err, 'Unable to load inspection checklist.')))
      .finally(() => setLoading(false));
  }, [visitId]);

  const steps = useMemo(
    () =>
      workspace
        ? getStepsForType(workspace.visit.institutionType)
        : getStepsForType('ORPHANAGE'),
    [workspace]
  );

  const getItemsForStep = (stepNum: number): ChecklistItemDefinition[] => {
    if (!workspace) return [];
    const cfg = steps.find((s) => s.stepNumber === stepNum);
    if (!cfg || cfg.sectionKeys.length === 0) return [];
    return workspace.checklistDefinitions.filter((d) =>
      cfg.sectionKeys.includes(d.sectionKey)
    );
  };

  const isStepCompleted = (stepNum: number): boolean => {
    if (stepNum === 5) return false;
    const items = getItemsForStep(stepNum);
    if (items.length === 0) return false;
    return items.every((def) => {
      if (!def.required) return true;
      return isItemAnswered(responses.find((r) => r.itemId === def.itemId));
    });
  };

  const setAnswer = (
    itemId: string,
    choice: 'YES' | 'NO' | 'NA'
  ) => {
    setSaveNotice(null);
    setHasUnsavedChanges(true);
    setResponses((prev) =>
      prev.map((item) => {
        if (item.itemId !== itemId) return item;
        if (choice === 'YES') {
          return { ...item, result: 'VERIFIED', observedValue: 'Yes' };
        }
        if (choice === 'NO') {
          return { ...item, result: 'NOT_VERIFIED', observedValue: 'No' };
        }
        return { ...item, result: 'NOT_APPLICABLE', observedValue: 'Not Applicable' };
      })
    );
  };

  const setNumericAnswer = (itemId: string, val: string) => {
    setSaveNotice(null);
    setHasUnsavedChanges(true);
    setResponses((prev) =>
      prev.map((item) =>
        item.itemId === itemId
          ? {
              ...item,
              observedValue: val,
              result: val.trim().length > 0 ? 'VERIFIED' : 'NOT_APPLICABLE',
            }
          : item
      )
    );
  };

  const setRemarks = (itemId: string, remarks: string) => {
    setSaveNotice(null);
    setHasUnsavedChanges(true);
    setResponses((prev) =>
      prev.map((item) => (item.itemId === itemId ? { ...item, remarks } : item))
    );
  };

  const consistencyWarnings = useMemo(
    () =>
      workspace
        ? detectConsistencyWarnings(
            workspace.visit.institutionType,
            responses,
            workspace.institution.residentCapacity
          )
        : [],
    [workspace, responses]
  );

  const unansweredItems = useMemo(() => {
    if (!workspace) return [];
    return workspace.checklistDefinitions.filter(
      (def) => def.required && !isItemAnswered(responses.find((r) => r.itemId === def.itemId))
    );
  }, [workspace, responses]);

  const totalQuestions = workspace?.checklistDefinitions.length ?? 0;
  const answeredCount = totalQuestions - unansweredItems.length;

  const persistProgress = async (): Promise<boolean> => {
    if (!visitId) return false;

    setSaving(true);
    try {
      const saved = await saveVisitChecklist(visitId, {
        checklistResponses: responses.map((r) => ({
          itemId: r.itemId,
          observedValue: r.observedValue,
          result: r.result,
          remarks: r.remarks,
          evidenceIds: r.evidenceIds,
        })),
        overallObservations,
      });
      setResponses(saved);
      setHasUnsavedChanges(false);
      setSaveNotice('Checklist progress saved to database.');
      return true;
    } catch (err) {
      setError(parseApiError(err, 'Unable to save checklist progress.'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleNextStep = async () => {
    setError(null);
    const stepItems = getItemsForStep(currentStep);
    const missing = stepItems.find(
      (def) => def.required && !isItemAnswered(responses.find((r) => r.itemId === def.itemId))
    );
    if (missing) {
      setError(
        `Please answer Question ${missing.questionNumber}: "${missing.label}" before continuing.`
      );
      return;
    }

    await persistProgress();
    setCurrentStep((prev) => Math.min(5, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitFinal = async () => {
    setError(null);
    if (unansweredItems.length > 0) {
      setError(
        `Cannot submit: ${unansweredItems.length} required question(s) are still unanswered.`
      );
      return;
    }
    if (!visitId) return;

    const saved = await persistProgress();
    if (!saved) return;

    setSubmitting(true);
    try {
      const report = await submitInspectionReport(visitId, {
        overallObservations: overallObservations.trim(),
      });
      navigate(`/history/${report.id}`, { replace: true });
    } catch (err) {
      setError(parseApiError(err, 'Failed to submit inspection report.'));
    } finally {
      setSubmitting(false);
    }
  };

  const activeStepCfg = steps.find((s) => s.stepNumber === currentStep) ?? steps[0];
  const currentStepItems = getItemsForStep(currentStep);
  const completedStepsCount = [1, 2, 3, 4].filter(isStepCompleted).length;
  const stepperProgressPercent =
    currentStep >= 5 ? 100 : ((currentStep - 1) / 4) * 100;

  return (
    <OfficerShell
      activeSection="assignments"
      title={
        workspace
          ? `${workspace.visit.institutionType === 'ORPHANAGE' ? 'Orphanage' : 'Old-Age Home'} Inspection`
          : 'Inspection Checklist'
      }
      subtitle={
        workspace
          ? `${workspace.institution.name} • Step ${currentStep} of 5: ${activeStepCfg.title}`
          : 'Five-step physical verification checklist'
      }
      backTo={
        workspace
          ? `/assignments/${workspace.visit.assignmentId}/visit`
          : '/assignments'
      }
    >
      {loading ? (
        <div className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-8 text-center text-sm text-[#8A6A5C]">
          Loading five-step inspection checklist...
        </div>
      ) : !workspace ? (
        <div className="rounded-[24px] border border-[#A8382A]/35 bg-[#FCF4EE]/95 p-6 text-center text-sm text-[#A8382A]">
          {error || 'Visit workspace not found.'}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Horizontal 5-Step Progress Stepper */}
          <section
            aria-label="Inspection progress"
            className="rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-4 shadow-[0_4px_18px_rgba(58,32,22,0.05)] sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-[#B85F38]">
                Step {currentStep} of 5 — {activeStepCfg.title}
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    hasUnsavedChanges
                      ? 'bg-[#E9B68F]/60 text-[#8F4322]'
                      : 'bg-[#F6E8DF] text-[#3A2016]'
                  }`}
                >
                  {hasUnsavedChanges ? 'Unsaved local changes' : 'Saved'}
                </span>
                <span className="rounded-full bg-[#3A2016] px-3 py-0.5 text-[10px] font-bold text-[#FCF4EE]">
                  {answeredCount} / {totalQuestions} Qs
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div className="relative min-w-[520px] px-2 pt-1">
                <div
                  aria-hidden="true"
                  className="absolute left-[10%] right-[10%] top-[21px] h-0.5 bg-[#EBD4C6]"
                >
                  <div
                    className="h-full bg-[#B85F38] transition-all duration-300"
                    style={{ width: `${stepperProgressPercent}%` }}
                  />
                </div>

                <div className="relative z-10 grid grid-cols-5 gap-2">
                  {steps.map((step) => {
                    const isCurrent = step.stepNumber === currentStep;
                    const isCompleted =
                      step.stepNumber < 5 && isStepCompleted(step.stepNumber);
                    const canJump =
                      step.stepNumber <= currentStep ||
                      step.stepNumber <= completedStepsCount + 1;

                    return (
                      <button
                        key={step.stepNumber}
                        type="button"
                        disabled={!canJump}
                        onClick={() => {
                          if (canJump) {
                            setError(null);
                            setCurrentStep(step.stepNumber);
                          }
                        }}
                        className="flex flex-col items-center text-center disabled:cursor-not-allowed"
                      >
                        <span
                          className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-bold transition-all ${
                            isCurrent
                              ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE] ring-4 ring-[#E9B68F]/75'
                              : isCompleted
                                ? 'border-[#B85F38] bg-[#B85F38] text-[#FCF4EE]'
                                : 'border-[#D9C0B0] bg-[#FCF4EE] text-[#8A6A5C]'
                          }`}
                        >
                          {isCompleted && !isCurrent ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            step.stepNumber
                          )}
                        </span>
                        <span
                          className={`mt-1.5 text-[11px] leading-tight ${
                            isCurrent
                              ? 'font-bold text-[#2B1A12]'
                              : isCompleted
                                ? 'font-semibold text-[#B85F38]'
                                : 'font-medium text-[#8A6A5C]'
                          }`}
                        >
                          {step.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Prefilled Registered Institution Reference */}
          <section className="rounded-[22px] border border-[#EBD4C6] bg-[#FCF4EE]/95 px-4 py-3.5 text-xs text-[#5F4336] shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#B85F38]">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                Registered Reference
              </span>
              <button
                type="button"
                onClick={() => setCurrentStep(5)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-[11px] font-semibold text-[#3A2016] hover:bg-[#E9B68F]/45"
              >
                <Camera className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                <span>Evidence ({workspace.evidence.length})</span>
              </button>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <p>
                <strong className="text-[#2B1A12]">Reg. No:</strong>{' '}
                {workspace.institution.registrationNumber || 'Not specified'}
              </p>
              <p>
                <strong className="text-[#2B1A12]">Declared Capacity:</strong>{' '}
                {workspace.institution.residentCapacity ?? 'Not specified'}
              </p>
              <p>
                <strong className="text-[#2B1A12]">Representative:</strong>{' '}
                {workspace.institution.representativeName || 'On file'}
              </p>
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-[#A8382A]/35 bg-[#FCF4EE] px-4 py-3 text-xs font-medium text-[#A8382A]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {saveNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-[#B85F38]/40 bg-[#FCF4EE] px-4 py-3 text-xs font-semibold text-[#3A2016]"
            >
              <CheckCircle2 className="h-4 w-4 text-[#B85F38]" aria-hidden="true" />
              <span>{saveNotice}</span>
            </div>
          )}

          {/* Consistency / Contradiction Warnings on Steps 1-2 (Step 5 renders its own ordered section below) */}
          {consistencyWarnings.length > 0 && (currentStep === 1 || currentStep === 2) && (
            <div
              role="status"
              className="space-y-1.5 rounded-2xl border border-[#B85F38]/55 bg-[#E9B68F]/35 px-4 py-3 text-xs text-[#3A2016]"
            >
              <p className="flex items-center gap-1.5 font-bold text-[#8F4322]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Consistency Check — Please Review</span>
              </p>
              <ul className="list-disc space-y-1 pl-5">
                {consistencyWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* STEPS 1–4: Category Questions */}
          {currentStep < 5 ? (
            <section className="rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] sm:p-6">
              <h2 className="flex items-center gap-2 font-display text-xl text-[#2B1A12]">
                <ClipboardCheck className="h-5 w-5 text-[#B85F38]" aria-hidden="true" />
                <span>
                  Step {currentStep}: {activeStepCfg.title}
                </span>
              </h2>

              <div className="mt-4 space-y-3.5">
                {currentStepItems.map((def) => {
                  const resp = responses.find((r) => r.itemId === def.itemId);
                  if (!resp) return null;

                  const isYes = resp.observedValue === 'Yes';
                  const isNo = resp.observedValue === 'No';
                  const isNa = resp.observedValue === 'Not Applicable';

                  return (
                    <div
                      key={def.itemId}
                      className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/60 p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#2B1A12]">
                            {def.questionNumber}. {def.label}
                            {def.required && <span className="ml-1 text-[#B85F38]">*</span>}
                          </p>
                          {resp.registeredValue && (
                            <p className="mt-1 text-xs text-[#8A6A5C]">
                              Registered:{' '}
                              <strong className="text-[#3A2016]">
                                {resp.registeredValue}
                              </strong>
                            </p>
                          )}
                          {def.helperText && (
                            <p className="mt-0.5 text-[11px] text-[#8A6A5C]">
                              {def.helperText}
                            </p>
                          )}
                        </div>

                        {def.inputType === 'YES_NO' ? (
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              aria-pressed={isYes}
                              onClick={() => setAnswer(def.itemId, 'YES')}
                              className={`min-h-[40px] min-w-[66px] rounded-full border px-3.5 text-xs font-bold transition-colors ${
                                isYes
                                  ? 'border-[#3A2016] bg-[#3A2016] text-[#FCF4EE]'
                                  : 'border-[#D9C0B0] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#E9B68F]/45'
                              }`}
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              aria-pressed={isNo}
                              onClick={() => setAnswer(def.itemId, 'NO')}
                              className={`min-h-[40px] min-w-[66px] rounded-full border px-3.5 text-xs font-bold transition-colors ${
                                isNo
                                  ? 'border-[#A8382A] bg-[#A8382A] text-[#FCF4EE]'
                                  : 'border-[#D9C0B0] bg-[#FCF4EE] text-[#3A2016] hover:bg-[#A8382A]/10'
                              }`}
                            >
                              No
                            </button>
                            <button
                              type="button"
                              aria-pressed={isNa}
                              onClick={() => setAnswer(def.itemId, 'NA')}
                              className={`min-h-[40px] rounded-full border px-3 text-xs font-semibold transition-colors ${
                                isNa
                                  ? 'border-[#8A6A5C] bg-[#8A6A5C] text-[#FCF4EE]'
                                  : 'border-[#D9C0B0] bg-[#FCF4EE] text-[#8A6A5C] hover:bg-[#EBD4C6]/60'
                              }`}
                            >
                              N/A
                            </button>
                          </div>
                        ) : (
                          <div className="w-full shrink-0 sm:w-44">
                            <input
                              type="number"
                              min={0}
                              value={resp.observedValue ?? ''}
                              onChange={(e) => setNumericAnswer(def.itemId, e.target.value)}
                              placeholder="Enter count..."
                              className="h-11 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-sm font-bold text-[#2B1A12] focus:border-[#B85F38] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>

                      {isNo && (
                        <input
                          type="text"
                          value={resp.remarks ?? ''}
                          onChange={(e) => setRemarks(def.itemId, e.target.value)}
                          placeholder="Short note on discrepancy (optional)..."
                          className="mt-2.5 h-9 w-full rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C]/70 focus:border-[#B85F38] focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentStep === 1}
                    onClick={() => {
                      setError(null);
                      setCurrentStep((prev) => Math.max(1, prev - 1));
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2.5 text-xs font-semibold text-[#3A2016] hover:bg-[#F6E8DF] disabled:opacity-45"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistProgress()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-xs font-semibold text-[#3A2016] hover:bg-[#E9B68F]/45 disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{saving ? 'Saving...' : 'Save'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleNextStep()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#3A2016] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </section>
          ) : (
            /* STEP 5: Observations, Inline Evidence Upload & Final Review */
            <div className="space-y-5">
              <section className="space-y-5 rounded-[26px] border border-[#EBD4C6] bg-[#FCF4EE]/95 p-5 shadow-[0_6px_22px_rgba(58,32,22,0.06)] sm:p-6">
                <div>
                  <h2 className="font-display text-xl text-[#2B1A12]">
                    Step 5: Observations, Evidence &amp; Final Review
                  </h2>
                  <p className="mt-1 text-xs text-[#8A6A5C]">
                    Add observations, upload inspection evidence, review all 25 answers,
                    and submit your report for Admin review.
                  </p>
                </div>

                {/* 1. Additional Observations */}
                <div>
                  <label
                    htmlFor="fo-overall-obs"
                    className="block text-xs font-bold text-[#3A2016]"
                  >
                    1. Additional Observations / Other Important Information (Optional)
                  </label>
                  <textarea
                    id="fo-overall-obs"
                    rows={4}
                    value={overallObservations}
                    onChange={(e) => {
                      setHasUnsavedChanges(true);
                      setOverallObservations(e.target.value);
                    }}
                    placeholder="Record any important observations not covered above..."
                    className="mt-1.5 w-full rounded-2xl border border-[#EBD4C6] bg-[#FCF4EE] p-3.5 text-xs text-[#2B1A12] focus:border-[#B85F38] focus:outline-none sm:text-sm"
                  />
                </div>

                {/* 2 & 3. Inline Evidence Upload + Uploaded Evidence Preview */}
                {visitId && (
                  <Step5EvidenceSection
                    visitId={visitId}
                    uploadedEvidence={workspace.evidence}
                    onEvidenceChange={(nextEvidence) =>
                      setWorkspace((prev) =>
                        prev ? { ...prev, evidence: nextEvidence } : prev
                      )
                    }
                  />
                )}

                {/* 4. Inspection Summary */}
                <div className="space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                    4. Inspection Summary ({answeredCount} / {totalQuestions} Answered)
                  </h3>
                  {steps
                    .filter((s) => s.stepNumber < 5)
                    .map((step) => {
                      const items = getItemsForStep(step.stepNumber);
                      return (
                        <div
                          key={step.stepNumber}
                          className="rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF]/55 p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#3A2016]">
                              Step {step.stepNumber} — {step.title}
                            </h4>
                            <button
                              type="button"
                              onClick={() => setCurrentStep(step.stepNumber)}
                              className="text-xs font-semibold text-[#B85F38] hover:underline"
                            >
                              Edit Step
                            </button>
                          </div>

                          <div className="mt-2.5 space-y-1.5">
                            {items.map((def) => {
                              const r = responses.find((x) => x.itemId === def.itemId);
                              const ans = r?.observedValue?.trim() || 'UNANSWERED';
                              return (
                                <div
                                  key={def.itemId}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2 text-xs"
                                >
                                  <span className="text-[#2B1A12]">
                                    {def.questionNumber}. {def.label}
                                  </span>
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                      ans === 'UNANSWERED'
                                        ? 'bg-[#A8382A]/15 text-[#A8382A]'
                                        : ans === 'No'
                                          ? 'bg-[#A8382A] text-[#FCF4EE]'
                                          : ans === 'Not Applicable'
                                            ? 'bg-[#8A6A5C] text-[#FCF4EE]'
                                            : 'bg-[#3A2016] text-[#FCF4EE]'
                                    }`}
                                  >
                                    {ans}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* 5. Contradiction Warnings */}
                {consistencyWarnings.length > 0 && (
                  <div
                    role="status"
                    className="space-y-1.5 rounded-2xl border border-[#B85F38]/55 bg-[#E9B68F]/35 px-4 py-3 text-xs text-[#3A2016]"
                  >
                    <p className="flex items-center gap-1.5 font-bold text-[#8F4322]">
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>5. Contradiction &amp; Discrepancy Warnings</span>
                    </p>
                    <ul className="list-disc space-y-1 pl-5">
                      {consistencyWarnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 6. Unanswered Questions */}
                {unansweredItems.length > 0 && (
                  <div className="rounded-2xl border border-[#A8382A]/35 bg-[#A8382A]/10 p-4 text-xs text-[#A8382A]">
                    <p className="font-bold">
                      6. {unansweredItems.length} Unanswered Mandatory Question(s):
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {unansweredItems.slice(0, 8).map((item) => (
                        <li key={item.itemId}>
                          Q{item.questionNumber}: {item.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 7 & 8. Final Confirmation & Submit Inspection Report */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EBD4C6] pt-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(4)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#FCF4EE] px-4 py-2.5 text-xs font-semibold text-[#3A2016] hover:bg-[#F6E8DF]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void persistProgress()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-4 py-2.5 text-xs font-semibold text-[#3A2016] hover:bg-[#E9B68F]/45 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{saving ? 'Saving...' : 'Save Progress'}</span>
                    </button>
                  </div>

                  {!confirmSubmitOpen ? (
                    <button
                      type="button"
                      disabled={unansweredItems.length > 0 || saving || submitting}
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="inline-flex items-center gap-2 rounded-full bg-[#B85F38] px-6 py-2.5 text-xs font-semibold text-[#FCF4EE] hover:bg-[#3A2016] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Submit Inspection Report</span>
                    </button>
                  ) : (
                    <div className="w-full rounded-2xl border-2 border-[#B85F38] bg-[#F6E8DF] p-4">
                      <p className="font-display text-lg text-[#2B1A12]">
                        7. Final Confirmation — Submit Report to Admin
                      </p>
                      <p className="mt-1 text-xs text-[#5F4336]">
                        Finalizes the report and generates the official HRIDAYA PDF for Admin review.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSubmitFinal()}
                          className="rounded-full bg-[#3A2016] px-5 py-2 text-xs font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-60"
                        >
                          {submitting ? 'Submitting...' : 'Confirm & Submit Report'}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmSubmitOpen(false)}
                          className="rounded-full border border-[#D9C0B0] bg-[#FCF4EE] px-4 py-2 text-xs font-semibold text-[#3A2016]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </OfficerShell>
  );
}
