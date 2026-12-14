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

interface AICompanionContextValue {
  activeFormId: string | null;
  formValues: Record<string, unknown>;
  manuallyEditedFields: string[];
  pendingPatch: PendingFormPatch | null;
  submissionConfirmation: { formId: string; message: string; nonce: number } | null;
  registerForm: (formId: string, initialValues: Record<string, unknown>) => void;
  syncFormValues: (formId: string, values: Record<string, unknown>) => void;
  unregisterForm: (formId: string) => void;
  markManualEdit: (formId: string, field: string) => void;
  queueFormPatch: (formId: string, updates: ChatbotFieldUpdate[]) => void;
  consumeFormPatch: (formId: string, nonce: number) => void;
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
  const [submissionConfirmation, setSubmissionConfirmation] = useState<{
    formId: string;
    message: string;
    nonce: number;
  } | null>(null);

  const patchNonceRef = useRef(0);
  const submitNonceRef = useRef(0);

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
    (formId: string, updates: ChatbotFieldUpdate[]) => {
      if (updates.length === 0) return;
      patchNonceRef.current += 1;
      setPendingPatch({
        formId,
        updates,
        nonce: patchNonceRef.current,
      });
    },
    []
  );

  const consumeFormPatch = useCallback((formId: string, nonce: number) => {
    setPendingPatch((prev) => {
      if (!prev || prev.formId !== formId || prev.nonce !== nonce) return prev;
      return null;
    });
  }, []);

  const cancelAutofillSession = useCallback(() => {
    setPendingPatch(null);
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
      setPendingPatch(null);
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
        submissionConfirmation,
        registerForm,
        syncFormValues,
        unregisterForm,
        markManualEdit,
        queueFormPatch,
        consumeFormPatch,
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
