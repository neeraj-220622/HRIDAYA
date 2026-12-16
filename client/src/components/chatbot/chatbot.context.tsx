import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { ChatbotFieldUpdate, FormMetaPayload } from './chatbot.types';

export interface PendingFormPatch {
  formId: string;
  updates: ChatbotFieldUpdate[];
  nonce: number;
}

export interface RegisteredFormValidationResult {
  valid: boolean;
  errors: string[];
  summary: string[];
}

export interface RegisteredFormSubmitResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export interface RegisteredFormHandlers {
  validate?: () => RegisteredFormValidationResult;
  submit?: () => Promise<RegisteredFormSubmitResult>;
  addItem?: () => boolean;
  removeItem?: (index?: number) => boolean;
}

interface AICompanionContextValue {
  isChatOpen: boolean;
  setChatOpen: (isOpen: boolean) => void;
  hasUnsavedFormChanges: boolean;
  activeFormId: string | null;
  formValues: Record<string, unknown>;
  formMeta?: FormMetaPayload;
  manuallyEditedFields: string[];
  pendingPatch: PendingFormPatch | null;
  submissionConfirmation: {
    formId: string;
    message: string;
    nonce: number;
  } | null;
  notificationsOpenNonce: number;
  triggerOpenNotifications: () => void;
  registerForm: (
    formId: string,
    initialValues: Record<string, unknown>,
    meta?: FormMetaPayload
  ) => void;
  syncFormValues: (
    formId: string,
    values: Record<string, unknown>,
    meta?: FormMetaPayload
  ) => void;
  registerFormHandlers: (
    formId: string,
    handlers: RegisteredFormHandlers
  ) => void;
  unregisterForm: (formId: string) => void;
  markManualEdit: (formId: string, field: string) => void;
  queueFormPatch: (formId: string, updates: ChatbotFieldUpdate[]) => void;
  consumeFormPatch: (formId: string, nonce: number) => void;
  cancelAutofillSession: () => void;
  validateActiveForm: () => RegisteredFormValidationResult | null;
  submitActiveForm: () => Promise<RegisteredFormSubmitResult>;
  addFormItem: () => boolean;
  removeFormItem: (index?: number) => boolean;
  notifySubmissionConfirmed: (formId: string, message: string) => void;
  clearSubmissionConfirmation: () => void;
}

const AICompanionContext = createContext<AICompanionContextValue | null>(null);

export function AICompanionProvider({ children }: { children: ReactNode }) {
  const [isChatOpen, setChatOpen] = useState(false);
  const [hasUnsavedFormChanges, setHasUnsavedFormChanges] = useState(false);
  const [activeFormId, setActiveFormId] = useState<string | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [formMeta, setFormMeta] = useState<FormMetaPayload | undefined>(
    undefined
  );
  const [manuallyEditedFields, setManuallyEditedFields] = useState<string[]>(
    []
  );
  const [pendingPatch, setPendingPatch] = useState<PendingFormPatch | null>(
    null
  );
  const [submissionConfirmation, setSubmissionConfirmation] = useState<{
    formId: string;
    message: string;
    nonce: number;
  } | null>(null);
  const [notificationsOpenNonce, setNotificationsOpenNonce] = useState(0);

  const patchNonceRef = useRef(0);
  const submitNonceRef = useRef(0);
  const activeFormIdRef = useRef<string | null>(null);
  activeFormIdRef.current = activeFormId;
  const formHandlersRef = useRef<Record<string, RegisteredFormHandlers>>({});

  const registerForm = useCallback(
    (
      formId: string,
      initialValues: Record<string, unknown>,
      meta?: FormMetaPayload
    ) => {
      setActiveFormId(formId);
      setFormValues(initialValues);
      setFormMeta(meta);
      setManuallyEditedFields([]);
      setHasUnsavedFormChanges(false);
    },
    []
  );

  const syncFormValues = useCallback(
    (
      formId: string,
      values: Record<string, unknown>,
      meta?: FormMetaPayload
    ) => {
      setActiveFormId((prev) =>
        prev === formId || prev === null ? formId : prev
      );
      setFormValues(values);
      if (meta !== undefined) {
        setFormMeta(meta);
      }
    },
    []
  );

  const registerFormHandlers = useCallback(
    (formId: string, handlers: RegisteredFormHandlers) => {
      formHandlersRef.current[formId] = handlers;
    },
    []
  );

  const unregisterForm = useCallback((formId: string) => {
    delete formHandlersRef.current[formId];
    setActiveFormId((prev) => {
      if (prev !== formId) return prev;
      setFormValues({});
      setFormMeta(undefined);
      setManuallyEditedFields([]);
      setHasUnsavedFormChanges(false);
      return null;
    });
  }, []);

  const markManualEdit = useCallback((formId: string, field: string) => {
    setHasUnsavedFormChanges(true);
    setActiveFormId((prev) =>
      prev === formId || prev === null ? formId : prev
    );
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
    setHasUnsavedFormChanges(true);
    setPendingPatch((prev) => {
      if (!prev || prev.formId !== formId || prev.nonce !== nonce) return prev;
      return null;
    });
  }, []);

  const cancelAutofillSession = useCallback(() => {
    setPendingPatch(null);
  }, []);

  const validateActiveForm =
    useCallback((): RegisteredFormValidationResult | null => {
      const formId = activeFormIdRef.current;
      if (!formId) return null;
      const handler = formHandlersRef.current[formId]?.validate;
      return handler ? handler() : null;
    }, []);

  const submitActiveForm = useCallback(async (): Promise<RegisteredFormSubmitResult> => {
    const formId = activeFormIdRef.current;
    if (!formId) {
      return {
        ok: false,
        error: 'No active form is open right now.',
      };
    }
    const handler = formHandlersRef.current[formId]?.submit;
    if (!handler) {
      return {
        ok: false,
        error: 'Direct submission handler is not registered for this form.',
      };
    }
    return handler();
  }, []);

  const addFormItem = useCallback((): boolean => {
    const formId = activeFormIdRef.current;
    if (!formId) return false;
    return formHandlersRef.current[formId]?.addItem?.() ?? false;
  }, []);

  const removeFormItem = useCallback((index?: number): boolean => {
    const formId = activeFormIdRef.current;
    if (!formId) return false;
    return formHandlersRef.current[formId]?.removeItem?.(index) ?? false;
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
      setHasUnsavedFormChanges(false);
    },
    []
  );

  const clearSubmissionConfirmation = useCallback(() => {
    setSubmissionConfirmation(null);
  }, []);

  const triggerOpenNotifications = useCallback(() => {
    setNotificationsOpenNonce((prev) => prev + 1);
  }, []);

  return (
    <AICompanionContext.Provider
      value={{
        isChatOpen,
        setChatOpen,
        hasUnsavedFormChanges,
        activeFormId,
        formValues,
        formMeta,
        manuallyEditedFields,
        pendingPatch,
        submissionConfirmation,
        notificationsOpenNonce,
        triggerOpenNotifications,
        registerForm,
        syncFormValues,
        registerFormHandlers,
        unregisterForm,
        markManualEdit,
        queueFormPatch,
        consumeFormPatch,
        cancelAutofillSession,
        validateActiveForm,
        submitActiveForm,
        addFormItem,
        removeFormItem,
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
