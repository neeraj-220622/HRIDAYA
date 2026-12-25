import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ChatbotFieldUpdate } from './chatbot.types';

export interface PendingFormPatch {
  formId: string;
  updates: ChatbotFieldUpdate[];
  nonce: number;
}

export interface ConsumeFormPatchAck {
  appliedFields?: string[];
  rejectedFields?: string[];
  verifiedValues?: Record<string, unknown>;
  error?: string;
}

export interface AppliedFormPatch {
  formId: string;
  nonce: number;
  appliedFields: string[];
  rejectedFields: string[];
  verifiedValues: Record<string, unknown>;
  appliedAt: number;
}

export interface FormPatchError {
  formId: string;
  nonce: number;
  error: string;
  at: number;
}

export interface OpenFormRequest {
  formId: string;
  nonce: number;
}

interface AICompanionContextValue {
  activeFormId: string | null;
  formValues: Record<string, unknown>;
  manuallyEditedFields: string[];
  pendingPatch: PendingFormPatch | null;
  lastAppliedPatch: AppliedFormPatch | null;
  patchError: FormPatchError | null;
  openFormRequest: OpenFormRequest | null;
  submissionConfirmation: { formId: string; message: string; nonce: number } | null;
  registerForm: (formId: string, initialValues: Record<string, unknown>) => void;
  syncFormValues: (formId: string, values: Record<string, unknown>) => void;
  unregisterForm: (formId: string) => void;
  markManualEdit: (formId: string, field: string) => void;
  queueFormPatch: (formId: string, updates: ChatbotFieldUpdate[]) => number | null;
  consumeFormPatch: (
    formId: string,
    nonce: number,
    ack?: ConsumeFormPatchAck
  ) => void;
  clearPatchError: () => void;
  requestOpenForm: (formId: string) => void;
  clearOpenFormRequest: (nonce: number) => void;
  cancelAutofillSession: () => void;
  notifySubmissionConfirmed: (formId: string, message: string) => void;
  clearSubmissionConfirmation: () => void;
}

const AICompanionContext = createContext<AICompanionContextValue | null>(null);

export function AICompanionProvider({ children }: { children: ReactNode }) {
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [manuallyEditedFields, setManuallyEditedFields] = useState<string[]>([]);
  const [pendingPatch, setPendingPatch] = useState<PendingFormPatch | null>(null);
  const [lastAppliedPatch, setLastAppliedPatch] =
    useState<AppliedFormPatch | null>(null);
  const [patchError, setPatchError] = useState<FormPatchError | null>(null);
  const [openFormRequest, setOpenFormRequest] = useState<OpenFormRequest | null>(
    null
  );
  const [submissionConfirmation, setSubmissionConfirmation] = useState<{
    formId: string;
    message: string;
    nonce: number;
  } | null>(null);

  const patchNonceRef = useRef(0);
  const openNonceRef = useRef(0);
  const submitNonceRef = useRef(0);
  const pendingPatchRef = useRef<PendingFormPatch | null>(null);

  const registerForm = useCallback(
    (formId: string, initialValues: Record<string, unknown>) => {
      setActiveFormId(formId);
      setFormValues(initialValues);
      setManuallyEditedFields([]);
    },
    []
  );

  const syncFormValues = useCallback(
    (formId: string, values: Record<string, unknown>) => {
      setActiveFormId((prev) => (prev === formId || prev === null ? formId : prev));
      setFormValues(values);
    },
    []
  );

  const unregisterForm = useCallback((formId: string) => {
    setActiveFormId((prev) => {
      if (prev !== formId) return prev;
      setFormValues({});
      setManuallyEditedFields([]);
      return null;
    });
  }, []);

  const markManualEdit = useCallback((formId: string, field: string) => {
    setActiveFormId((prev) => (prev === formId || prev === null ? formId : prev));
    setManuallyEditedFields((prev) =>
      prev.includes(field) ? prev : [...prev, field]
    );
  }, []);

  const queueFormPatch = useCallback(
    (formId: string, updates: ChatbotFieldUpdate[]): number | null => {
      if (updates.length === 0) return null;
      patchNonceRef.current += 1;
      const nonce = patchNonceRef.current;
      const nextPatch: PendingFormPatch = {
        formId,
        updates,
        nonce,
      };
      pendingPatchRef.current = nextPatch;
      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][PatchQueue]', {
          event: 'QUEUED',
          formId,
          nonce,
          activeFormId,
          fields: updates.map((u) => u.field),
          updates,
        });
      }
      setPatchError(null);
      setPendingPatch(nextPatch);
      return nonce;
    },
    [activeFormId]
  );

  const consumeFormPatch = useCallback(
    (formId: string, nonce: number, ack?: ConsumeFormPatchAck) => {
      const current = pendingPatchRef.current;
      if (!current || current.formId !== formId || current.nonce !== nonce) {
        if (import.meta.env.DEV) {
          console.warn('[Chatbot Diag][PatchAck]', {
            event: 'IGNORED_MISMATCH',
            formId,
            nonce,
            pendingNonce: current?.nonce ?? null,
          });
        }
        return;
      }

      const appliedFields =
        ack?.appliedFields ?? current.updates.map((u) => u.field);
      const rejectedFields = ack?.rejectedFields ?? [];

      pendingPatchRef.current = null;
      setPendingPatch(null);

      if (ack?.error || appliedFields.length === 0) {
        const errMsg =
          ack?.error ??
          'No valid form fields were applied. Please check the entered values.';
        if (import.meta.env.DEV) {
          console.warn('[Chatbot Diag][PatchAck]', {
            event: 'FAILED',
            formId,
            nonce,
            rejectedFields,
            error: errMsg,
          });
        }
        setPatchError({
          formId,
          nonce,
          error: errMsg,
          at: Date.now(),
        });
        return;
      }

      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][PatchAck]', {
          event: 'ACKNOWLEDGED',
          formId,
          nonce,
          appliedFields,
          rejectedFields,
          verifiedValues: ack?.verifiedValues ?? {},
          patchCleared: true,
        });
      }

      setPatchError(null);
      setLastAppliedPatch({
        formId,
        nonce,
        appliedFields,
        rejectedFields,
        verifiedValues: ack?.verifiedValues ?? {},
        appliedAt: Date.now(),
      });
    },
    []
  );

  const clearPatchError = useCallback(() => {
    setPatchError(null);
  }, []);

  const requestOpenForm = useCallback((formId: string) => {
    openNonceRef.current += 1;
    setOpenFormRequest({ formId, nonce: openNonceRef.current });
  }, []);

  const clearOpenFormRequest = useCallback((nonce: number) => {
    setOpenFormRequest((prev) => (prev && prev.nonce === nonce ? null : prev));
  }, []);

  const cancelAutofillSession = useCallback(() => {
    pendingPatchRef.current = null;
    setPendingPatch(null);
    setPatchError(null);
  }, []);

  const notifySubmissionConfirmed = useCallback(
    (formId: string, message: string) => {
      submitNonceRef.current += 1;
      setSubmissionConfirmation({
        formId,
        message,
        nonce: submitNonceRef.current,
      });
      setManuallyEditedFields([]);
      pendingPatchRef.current = null;
      setPendingPatch(null);
      setPatchError(null);
    },
    []
  );

  const clearSubmissionConfirmation = useCallback(() => {
    setSubmissionConfirmation(null);
  }, []);

  return (
    <AICompanionContext.Provider
      value={{
        activeFormId,
        formValues,
        manuallyEditedFields,
        pendingPatch,
        lastAppliedPatch,
        patchError,
        openFormRequest,
        submissionConfirmation,
        registerForm,
        syncFormValues,
        unregisterForm,
        markManualEdit,
        queueFormPatch,
        consumeFormPatch,
        clearPatchError,
        requestOpenForm,
        clearOpenFormRequest,
        cancelAutofillSession,
        notifySubmissionConfirmed,
        clearSubmissionConfirmation,
      }}
    >
      {children}
    </AICompanionContext.Provider>
  );
}

export function useAICompanionContext(): AICompanionContextValue | null {
  return useContext(AICompanionContext);
}
