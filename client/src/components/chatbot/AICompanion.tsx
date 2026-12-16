import {
  Component,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../types/auth';
import { ChatWindow } from './ChatWindow';
import { Mascot } from './Mascot';
import { useAICompanionContext } from './chatbot.context';
import {
  extractChatbotErrorMessage,
  refreshChatbotAvailability,
  sendChatbotMessage,
} from './chatbot.service';
import type {
  ChatHistoryEntry,
  ChatbotContextPayload,
  ChatMessage,
  MascotExpression,
  SpeechLanguage,
} from './chatbot.types';
import { useSpeechRecognition } from './useSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';
import {
  detectExplicitLanguageSwitch,
  detectMessageLanguage,
  speechLanguageToCode,
} from './chatbot.language';
import { handleLocalCommand } from './chatbot.local';
import { getApprovedChatRoute } from './chatbot.routes';

const WELCOME_MESSAGE =
  "Hi! I'm your HRIDAYA companion. I can open pages, fill & review forms with you, and answer questions in English, Telugu, or Hindi.";
const INACTIVITY_SLEEP_MS = 60_000;
type ChatbotRequest = Parameters<typeof sendChatbotMessage>[0];

interface PendingChatNavigation {
  route: string;
  origin: string;
  label: string;
  successMessage: ChatMessage;
  waitForFormId?: string;
  waitForUpdates?: Array<{
    field: string;
    value: string | number | boolean | null;
  }>;
}

interface PendingFormMessage {
  formId: string;
  updates: Array<{ field: string; value: string | number | boolean | null }>;
  message: ChatMessage;
}

interface FailedChatbotRequest {
  request: ChatbotRequest;
  userMessageId: string;
  errorMessageId: string;
}

function createWelcomeMessages(): ChatMessage[] {
  return [
    {
      id: 'welcome',
      role: 'assistant',
      content: WELCOME_MESSAGE,
      timestamp: new Date().toISOString(),
    },
  ];
}

function isGreetingOrFriendlySuccess(userText: string): boolean {
  const normalized = userText.trim().toLowerCase();
  return /^(hi|hello|hey|namaste|namaskaram|thank|thanks|thank you)\b/.test(
    normalized
  );
}

function computeFormFingerprint(
  formId: string | null | undefined,
  formValues: Record<string, unknown>
): string {
  const sorted = Object.keys(formValues)
    .sort()
    .map((k) => [k, formValues[k]]);
  return `${formId ?? 'none'}:${JSON.stringify(sorted)}`;
}

class ChatbotErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('AICompanion isolated error:', error, info);
    }
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

export function AICompanion() {
  return (
    <ChatbotErrorBoundary>
      <AICompanionInner />
    </ChatbotErrorBoundary>
  );
}

function AICompanionInner() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const aiContext = useAICompanionContext();

  const storageKey = useMemo(
    () => (user?.id ? `hridaya_ai_chat_${user.id}` : null),
    [user?.id]
  );

  const [isOpen, setIsOpen] = useState(() => {
    if (!storageKey) return false;
    try {
      return sessionStorage.getItem(`${storageKey}_open`) === 'true';
    } catch {
      return false;
    }
  });
  const [baseExpression, setBaseExpression] = useState<MascotExpression>('IDLE');
  const [language, setLanguage] = useState<SpeechLanguage>(() =>
    readStoredLanguage(storageKey)
  );
  const [conversationFormId, setConversationFormId] = useState<string | null>(
    () => readStoredFormId(storageKey)
  );
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    readStoredMessages(storageKey)
  );
  const [pendingNavigation, setPendingNavigation] =
    useState<PendingChatNavigation | null>(() =>
      readPendingNavigation(storageKey, user?.role)
    );
  const [pendingFormMessage, setPendingFormMessage] =
    useState<PendingFormMessage | null>(null);

  const expressionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mascotButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);
  const failedRequestRef = useRef<FailedChatbotRequest | null>(null);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(`${storageKey}_open`, String(isOpen));
    } catch {
      // Ignore storage errors
    }
  }, [isOpen, storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(`${storageKey}_language`, language);
    } catch {
      // Ignore storage errors
    }
  }, [language, storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      if (conversationFormId) {
        sessionStorage.setItem(`${storageKey}_form`, conversationFormId);
      } else {
        sessionStorage.removeItem(`${storageKey}_form`);
      }
    } catch {
      // Ignore storage errors
    }
  }, [conversationFormId, storageKey]);

  useEffect(() => {
    aiContext?.setChatOpen(isOpen);
  }, [aiContext?.setChatOpen, isOpen]);

  useEffect(() => {
    if (wasOpenRef.current && !isOpen) mascotButtonRef.current?.focus();
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Supersede pending submission confirmation if form values change after review
  useEffect(() => {
    const activeId = aiContext?.activeFormId;
    const currentFp = computeFormFingerprint(
      activeId,
      aiContext?.formValues ?? {}
    );
    setMessages((prev) => {
      const hasStale = prev.some(
        (m) =>
          m.pendingSubmissionConfirm?.status === 'pending' &&
          m.pendingSubmissionConfirm.fingerprint !== currentFp
      );
      if (!hasStale) return prev;
      return prev.map((m) =>
        m.pendingSubmissionConfirm?.status === 'pending' &&
        m.pendingSubmissionConfirm.fingerprint !== currentFp
          ? {
              ...m,
              pendingSubmissionConfirm: {
                ...m.pendingSubmissionConfirm,
                status: 'superseded',
              },
            }
          : m
      );
    });
  }, [aiContext?.activeFormId, aiContext?.formValues]);

  // Listen for backend-confirmed form submissions
  useEffect(() => {
    if (!aiContext?.submissionConfirmation) return;
    const { message, nonce } = aiContext.submissionConfirmation;
    setMessages((prev) => [
      ...prev,
      {
        id: `sub-${nonce}`,
        role: 'assistant',
        content: message,
        timestamp: new Date().toISOString(),
      },
    ]);
    aiContext.clearSubmissionConfirmation();
    setConversationFormId(null);
  }, [aiContext]);

  const speechSynth = useSpeechSynthesis(language);
  const speechRec = useSpeechRecognition({
    language,
    onTranscript: (text) => {
      const detected = detectMessageLanguage(text, language);
      if (detected.language && !detected.ambiguous) {
        setLanguage(detected.language);
      }
      setInputValue((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
  });

  useEffect(() => {
    if (
      !pendingFormMessage ||
      aiContext?.activeFormId !== pendingFormMessage.formId
    ) {
      return;
    }
    if (
      !pendingFormMessage.updates.every(
        ({ field, value }) =>
          String(aiContext.formValues[field] ?? '') === String(value ?? '')
      )
    ) {
      return;
    }
    setMessages((previous) => [...previous, pendingFormMessage.message]);
    if (speechSynth.autoSpeak && !speechSynth.isMuted) {
      speechSynth.speak(pendingFormMessage.message.content);
    }
    setPendingFormMessage(null);
  }, [
    pendingFormMessage,
    aiContext?.activeFormId,
    aiContext?.formValues,
    speechSynth.autoSpeak,
    speechSynth.isMuted,
    speechSynth.speak,
  ]);

  useEffect(() => {
    if (!pendingNavigation) return;
    const currentRoute = `${location.pathname}${location.search}`;
    const routeArrived = currentRoute === pendingNavigation.route;
    if (!routeArrived && currentRoute === pendingNavigation.origin) return;
    if (
      routeArrived &&
      pendingNavigation.waitForFormId &&
      aiContext?.activeFormId !== pendingNavigation.waitForFormId
    ) {
      return;
    }
    if (
      routeArrived &&
      pendingNavigation.waitForUpdates &&
      (!aiContext ||
        !pendingNavigation.waitForUpdates.every(
          ({ field, value }) =>
            String(aiContext.formValues[field] ?? '') === String(value ?? '')
        ))
    ) {
      return;
    }
    setPendingNavigation(null);
    if (storageKey) {
      try {
        sessionStorage.removeItem(`${storageKey}_pending_navigation`);
      } catch {
        // Ignore storage errors
      }
    }
    if (currentRoute === pendingNavigation.route) {
      setMessages((previous) => [...previous, pendingNavigation.successMessage]);
      if (speechSynth.autoSpeak && !speechSynth.isMuted) {
        speechSynth.speak(pendingNavigation.successMessage.content);
      }
    } else {
      setMessages((previous) => [
        ...previous,
        {
          id: `nav-${Date.now()}`,
          role: 'assistant',
          content: `${pendingNavigation.label} is not available for this account right now. HRIDAYA kept you on an available page.`,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  }, [
    location.pathname,
    location.search,
    pendingNavigation,
    aiContext?.activeFormId,
    aiContext?.formValues,
    speechSynth.autoSpeak,
    speechSynth.isMuted,
    speechSynth.speak,
    storageKey,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      speechSynth.stopSpeaking();
      speechRec.cancelListening();
      setIsOpen(false);
      setBaseExpression('IDLE');
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, speechRec.cancelListening, speechSynth.stopSpeaking]);

  const scheduleBaseReset = useCallback((ms: number) => {
    if (expressionTimerRef.current) clearTimeout(expressionTimerRef.current);
    expressionTimerRef.current = setTimeout(() => {
      setBaseExpression('IDLE');
    }, ms);
  }, []);

  useEffect(() => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (isOpen) {
      if (baseExpression === 'SLEEPING') {
        setBaseExpression('IDLE');
      }
      return;
    }
    sleepTimerRef.current = setTimeout(() => {
      setBaseExpression('SLEEPING');
    }, INACTIVITY_SLEEP_MS);

    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, [isOpen, baseExpression]);

  useEffect(() => {
    return () => {
      if (expressionTimerRef.current) clearTimeout(expressionTimerRef.current);
      if (winkTimerRef.current) clearTimeout(winkTimerRef.current);
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, []);

  const activeExpression: MascotExpression = speechRec.isListening
    ? 'LISTENING'
    : isThinking || speechRec.isTranscribing
      ? 'THINKING'
      : speechSynth.isSpeaking
        ? 'SPEAKING'
        : baseExpression;

  if (!isAuthenticated || !user) {
    return null;
  }

  const executeLiveSubmission = async (
    targetMessageId?: string,
    targetFormId?: string
  ) => {
    if (!aiContext || !aiContext.activeFormId || (targetFormId && aiContext.activeFormId !== targetFormId)) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sub-err-${Date.now()}`,
          role: 'assistant',
          content: 'The form is no longer open. Reopen the form before submitting.',
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    const validation = aiContext.validateActiveForm();
    if (validation && !validation.valid) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sub-val-${Date.now()}`,
          role: 'assistant',
          content: `Please fix these details before submitting: ${validation.errors.join(' ')}`,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    if (targetMessageId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === targetMessageId && m.pendingSubmissionConfirm
            ? {
                ...m,
                pendingSubmissionConfirm: {
                  ...m.pendingSubmissionConfirm,
                  status: 'confirmed',
                },
              }
            : m
        )
      );
    }

    setIsThinking(true);
    try {
      const result = await aiContext.submitActiveForm();
      if (!result.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `sub-fail-${Date.now()}`,
            role: 'assistant',
            content:
              result.error ||
              'The server could not complete submission. Check the form values and try again.',
            isError: true,
            timestamp: new Date().toISOString(),
          },
        ]);
        setBaseExpression('ERROR');
        scheduleBaseReset(3000);
      } else {
        setBaseExpression('LAUGHING');
        scheduleBaseReset(1800);
      }
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sub-exc-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Submission failed unexpectedly. Your entries remain untouched in the form.',
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      setBaseExpression('ERROR');
      scheduleBaseReset(3000);
    } finally {
      setIsThinking(false);
    }
  };

  const handleMascotClick = () => {
    if (isOpen) {
      speechSynth.stopSpeaking();
      setIsOpen(false);
      setBaseExpression('IDLE');
      return;
    }

    setBaseExpression('WINK');
    if (winkTimerRef.current) clearTimeout(winkTimerRef.current);
    winkTimerRef.current = setTimeout(() => {
      setIsOpen(true);
      setBaseExpression('HAPPY');
      scheduleBaseReset(1800);
    }, 240);
  };

  const handleClose = () => {
    speechSynth.stopSpeaking();
    speechRec.cancelListening();
    setIsOpen(false);
    setBaseExpression('IDLE');
  };

  const handleClearConversation = () => {
    speechSynth.stopSpeaking();
    speechRec.cancelListening();
    aiContext?.cancelAutofillSession();
    setConversationFormId(null);
    const fresh = createWelcomeMessages();
    setMessages(fresh);
    if (storageKey) {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(fresh));
      } catch {
        // Ignore storage errors
      }
    }
    setBaseExpression('HAPPY');
    scheduleBaseReset(1500);
  };

  const handleSendMessage = async (
    overrideText?: string,
    retryErrorId?: string
  ) => {
    if (isThinking) return;
    const failed =
      retryErrorId &&
      failedRequestRef.current?.errorMessageId === retryErrorId
        ? failedRequestRef.current
        : null;
    const trimmed =
      failed?.request.message ?? (overrideText ?? inputValue).trim();
    if (!trimmed) return;
    const explicitLanguage = detectExplicitLanguageSwitch(trimmed);
    const detectedLanguage = detectMessageLanguage(trimmed, language);
    const responseLanguage =
      explicitLanguage ?? detectedLanguage.language ?? language;
    if (
      explicitLanguage ||
      (detectedLanguage.language && !detectedLanguage.ambiguous)
    ) {
      setLanguage(responseLanguage);
    }

    speechRec.clearSpeechError();
    if (!failed && !overrideText) {
      setInputValue('');
    }

    const userMessageId = failed?.userMessageId ?? `u-${Date.now()}`;
    if (!failed) {
      const userMessage: ChatMessage = {
        id: userMessageId,
        role: 'user',
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);
      if (storageKey) {
        try {
          sessionStorage.setItem(
            storageKey,
            JSON.stringify([...messages, userMessage].slice(-24))
          );
        } catch {
          // Ignore storage errors
        }
      }
    } else {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === retryErrorId
            ? { ...message, content: 'Retrying your request…' }
            : message
        )
      );
    }

    const historyForBackend: ChatHistoryEntry[] =
      failed?.request.history ??
      messages
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .slice(-4)
        .map((m) => ({ role: m.role, content: redactPersonalData(m.content) }));

    setIsThinking(true);
    setBaseExpression('IDLE');

    const currentRoute = `${location.pathname}${location.search}`;
    const activeFormId = aiContext?.activeFormId ?? conversationFormId;
    const formValues =
      aiContext?.activeFormId === activeFormId ? aiContext.formValues : {};
    const currentFp = computeFormFingerprint(activeFormId, formValues);
    const activePendingConfirm = [...messages]
      .reverse()
      .find(
        (m) =>
          m.pendingSubmissionConfirm?.status === 'pending' &&
          m.pendingSubmissionConfirm.fingerprint === currentFp
      );

    const previousDraft = [...messages]
      .reverse()
      .find(
        (message) =>
          message.descriptionDraft &&
          message.formId === activeFormId &&
          message.descriptionDraftStatus !== 'rejected' &&
          message.descriptionDraftStatus !== 'superseded'
      );
    const draftInfo = previousDraft?.descriptionDraft;
    const latestDescription =
      draftInfo && typeof formValues[draftInfo.field] === 'string'
        ? String(formValues[draftInfo.field])
        : null;
    const manuallyEditedDraft = Boolean(
      draftInfo &&
        aiContext?.manuallyEditedFields.includes(draftInfo.field) &&
        latestDescription !== draftInfo.text
    );
    const descriptionDraft: ChatbotContextPayload['descriptionDraft'] =
      draftInfo && activeFormId
        ? {
            formId: activeFormId,
            field: draftInfo.field,
            original: manuallyEditedDraft
              ? latestDescription ?? draftInfo.original
              : draftInfo.original,
            text: latestDescription ?? draftInfo.text,
          }
        : undefined;

    const request: ChatbotRequest = failed?.request ?? {
      message: trimmed,
      language: speechLanguageToCode(responseLanguage),
      history: historyForBackend,
      context: {
        currentRoute,
        activeFormId,
        activeFormMounted: Boolean(aiContext?.activeFormId),
        conversationFormActive: Boolean(
          conversationFormId && conversationFormId === aiContext?.activeFormId
        ),
        pendingSubmissionReview: Boolean(activePendingConfirm),
        formValues,
        formMeta: aiContext?.formMeta,
        manuallyEditedFields: aiContext?.manuallyEditedFields ?? [],
        descriptionDraft,
      },
    };

    const local = failed
      ? null
      : handleLocalCommand(
          trimmed,
          user.role,
          responseLanguage,
          Boolean(aiContext?.activeFormId)
        );
    if (local) {
      if (local.action === 'CANCEL_ACTION') {
        aiContext?.cancelAutofillSession();
        setConversationFormId(null);
      }
      if (local.action === 'OPEN_NOTIFICATIONS') {
        aiContext?.triggerOpenNotifications();
      }
      if (local.route) {
        const approved = getApprovedChatRoute(user.role, local.route);
        navigateFromChat(local.route, {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: approved
            ? local.reply || `Opening ${approved.label}.`
            : 'That page is not available for your account.',
          action: approved ? 'NAVIGATE' : 'ANSWER',
          route: local.route,
          timestamp: new Date().toISOString(),
        });
      }
      if (!local.route) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: local.reply,
            action: local.action,
            route: local.route,
            language: local.language,
            providerUsage: local.providerUsage,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
      setBaseExpression('HAPPY');
      scheduleBaseReset(1400);
      if (!local.route && speechSynth.autoSpeak && !speechSynth.isMuted) {
        speechSynth.speak(local.reply);
      }
      setIsThinking(false);
      return;
    }

    try {
      const data = await sendChatbotMessage(request);

      if (failed) {
        failedRequestRef.current = null;
        setMessages((prev) =>
          prev.filter((message) => message.id !== failed.errorMessageId)
        );
      }

      if (data.action === 'OPEN_NOTIFICATIONS') {
        aiContext?.triggerOpenNotifications();
      } else if (data.action === 'ADD_FORM_ITEM') {
        aiContext?.addFormItem();
      } else if (data.action === 'REMOVE_FORM_ITEM') {
        aiContext?.removeFormItem();
      }

      // If user requested submission, validate live React form state cleanly before showing confirmation card
      let liveErrors: string[] = [];
      let liveSummary = data.reviewSummary;
      if (
        (data.action === 'REQUEST_SUBMIT' || data.action === 'REVIEW_FORM') &&
        aiContext?.activeFormId === data.formId
      ) {
        const validation = aiContext?.validateActiveForm();
        if (validation) {
          liveSummary =
            validation.summary.length > 0 ? validation.summary : liveSummary;
          if (!validation.valid) {
            liveErrors = validation.errors;
          }
        }
      }

      const willRequestSubmitConfirm =
        data.action === 'REQUEST_SUBMIT' &&
        liveErrors.length === 0 &&
        Boolean(data.formId) &&
        (data.missingFields?.length ?? 0) === 0;

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content:
          liveErrors.length > 0
            ? `Cannot submit yet — please fix: ${liveErrors.join(' ')}`
            : data.reply,
        action: liveErrors.length > 0 ? 'REVIEW_FORM' : data.action,
        route: data.route,
        formId: data.formId,
        fieldUpdates: data.fieldUpdates,
        missingFields: data.missingFields,
        rejectedFields: data.rejectedFields,
        reviewSummary: liveSummary,
        pendingSubmissionConfirm: willRequestSubmitConfirm
          ? {
              formId: data.formId!,
              fingerprint: currentFp,
              status: 'pending',
            }
          : null,
        descriptionDraft: data.descriptionDraft,
        language: data.language,
        providerUsage: data.providerUsage,
        timestamp: new Date().toISOString(),
      };

      if (data.action === 'CONFIRM_SUBMIT' && data.formId) {
        setMessages((prev) => [...prev, assistantMsg]);
        setIsThinking(false);
        await executeLiveSubmission(activePendingConfirm?.id, data.formId);
        return;
      }

      let appliedUpdates = data.fieldUpdates ?? [];
      let replacementDeclined = false;
      if (
        data.action !== 'UPDATE_FIELD' &&
        data.formId &&
        appliedUpdates.length > 0 &&
        aiContext?.activeFormId === data.formId
      ) {
        const replacements = appliedUpdates.filter((update) => {
          const current = aiContext.formValues[update.field];
          return (
            current !== undefined &&
            current !== null &&
            String(current) !== '' &&
            String(current) !== String(update.value ?? '')
          );
        });
        if (
          replacements.length > 0 &&
          !window.confirm(
            `Replace existing form value${replacements.length > 1 ? 's' : ''} for ${replacements.map((item) => item.field).join(', ')}?`
          )
        ) {
          const declined = new Set(replacements.map((item) => item.field));
          appliedUpdates = appliedUpdates.filter(
            (item) => !declined.has(item.field)
          );
          replacementDeclined = true;
        }
      }
      if (replacementDeclined && appliedUpdates.length === 0) {
        assistantMsg.content =
          'I left the existing form values unchanged because you did not confirm replacing them.';
        assistantMsg.fieldUpdates = [];
      } else if (replacementDeclined) {
        assistantMsg.content = `${assistantMsg.content} I left the existing values you declined to replace unchanged.`;
        assistantMsg.fieldUpdates = appliedUpdates;
      }

      const actionNeedsNavigation =
        ['NAVIGATE', 'FILL_FORM', 'FORM_READY', 'DRAFT_DESCRIPTION'].includes(
          data.action
        ) ||
        (data.action === 'ASK_CLARIFICATION' &&
          Boolean(data.descriptionDraft?.text === '' && data.route));
      if (actionNeedsNavigation && data.route) {
        const approved = getApprovedChatRoute(user.role, data.route);
        const successMessage =
          data.action === 'NAVIGATE' && approved
            ? { ...assistantMsg, content: `Opening ${approved.label}.` }
            : assistantMsg;
        const formToVerify =
          data.formId &&
          ['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY', 'DRAFT_DESCRIPTION'].includes(
            data.action
          )
            ? data.formId
            : undefined;
        const updatesToVerify =
          appliedUpdates.length > 0 ? appliedUpdates : undefined;
        if (
          !navigateFromChat(
            data.route,
            successMessage,
            formToVerify,
            updatesToVerify
          )
        ) {
          if (appliedUpdates.length > 0) aiContext?.cancelAutofillSession();
          return;
        }
      } else if (data.action === 'NAVIGATE') {
        setMessages((prev) => [
          ...prev,
          {
            id: `nav-${Date.now()}`,
            role: 'assistant',
            content:
              'I could not verify that destination. Please choose an available HRIDAYA page.',
            isError: true,
            timestamp: new Date().toISOString(),
          },
        ]);
        return;
      }

      if (data.action === 'CANCEL_ACTION') {
        aiContext?.cancelAutofillSession();
        setConversationFormId(null);
      } else {
        if (
          data.formId &&
          appliedUpdates.length > 0 &&
          ['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY'].includes(data.action)
        ) {
          aiContext?.queueFormPatch(data.formId, appliedUpdates);
        }
        if (
          data.formId &&
          ['FILL_FORM', 'FORM_READY', 'UPDATE_FIELD', 'DRAFT_DESCRIPTION'].includes(
            data.action
          )
        ) {
          setConversationFormId(data.formId);
        }
        if (
          data.formId &&
          data.action === 'ASK_CLARIFICATION' &&
          data.descriptionDraft
        ) {
          setConversationFormId(data.formId);
        }
      }

      if (actionNeedsNavigation && data.route) {
        setBaseExpression('HAPPY');
        scheduleBaseReset(1600);
        return;
      }

      if (
        data.formId &&
        appliedUpdates.length > 0 &&
        aiContext?.activeFormId === data.formId
      ) {
        setPendingFormMessage({
          formId: data.formId,
          updates: appliedUpdates,
          message: assistantMsg,
        });
        setBaseExpression('HAPPY');
        scheduleBaseReset(1600);
        return;
      }

      setMessages((prev) => [
        ...prev.map((message) =>
          data.descriptionDraft &&
          message.descriptionDraft &&
          message.formId === data.formId &&
          !message.descriptionDraftStatus
            ? { ...message, descriptionDraftStatus: 'superseded' as const }
            : message
        ),
        assistantMsg,
      ]);

      if (isGreetingOrFriendlySuccess(trimmed)) {
        setBaseExpression('LAUGHING');
        scheduleBaseReset(1400);
      } else {
        setBaseExpression('HAPPY');
        scheduleBaseReset(1600);
      }

      if (speechSynth.autoSpeak && !speechSynth.isMuted) {
        speechSynth.speak(data.reply);
      }
    } catch (error) {
      const parsed = extractChatbotErrorMessage(error);
      const errorMessageId = failed?.errorMessageId ?? `err-${Date.now()}`;
      const errorMessage: ChatMessage = {
        id: errorMessageId,
        role: 'assistant',
        content: parsed.message,
        isError: true,
        errorRecovery: {
          category: parsed.category,
          retry: parsed.canRetry,
          refresh: parsed.canRefresh,
          signIn: parsed.requiresSignIn,
          retryAfterSeconds: parsed.retryAfterSeconds,
        },
        timestamp: new Date().toISOString(),
      };
      failedRequestRef.current = parsed.canRetry
        ? { request, userMessageId, errorMessageId }
        : null;
      setMessages((prev) =>
        failed
          ? prev.map((message) =>
              message.id === errorMessageId ? errorMessage : message
            )
          : [...prev, errorMessage]
      );
      setBaseExpression('ERROR');
      scheduleBaseReset(3500);
    } finally {
      setIsThinking(false);
    }
  };

  const handleRetryError = (errorMessageId: string) => {
    const failed = failedRequestRef.current;
    if (isThinking || !failed || failed.errorMessageId !== errorMessageId) return;
    void handleSendMessage(failed.request.message, errorMessageId);
  };

  const handleRefreshError = async (errorMessageId: string) => {
    if (isThinking) return;
    setIsThinking(true);
    try {
      await refreshChatbotAvailability();
      setMessages((prev) =>
        prev.map((message) =>
          message.id === errorMessageId && message.errorRecovery
            ? {
                ...message,
                isError: false,
                content:
                  'The HRIDAYA service is responding. Retry your message to continue.',
                errorRecovery: { ...message.errorRecovery, refresh: false },
              }
            : message
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === errorMessageId
            ? {
                ...message,
                content:
                  'The HRIDAYA service is still unavailable. You can try again shortly.',
              }
            : message
        )
      );
    } finally {
      setIsThinking(false);
    }
  };

  const handleSignIn = () => {
    if (
      aiContext?.hasUnsavedFormChanges &&
      !window.confirm(
        'You have unsaved form changes. Sign out and leave this page?'
      )
    ) {
      return;
    }
    logout();
    navigate('/login');
  };

  const navigateFromChat = (
    route: string,
    successMessage: ChatMessage,
    waitForFormId?: string,
    waitForUpdates?: Array<{
      field: string;
      value: string | number | boolean | null;
    }>
  ): boolean => {
    const approved = getApprovedChatRoute(user.role, route);
    if (!approved) {
      setMessages((previous) => [
        ...previous,
        {
          id: `nav-${Date.now()}`,
          role: 'assistant',
          content:
            'That page is not available for your account. I stayed on the current page.',
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      return false;
    }

    const origin = `${location.pathname}${location.search}`;
    if (route === origin) {
      if (
        (waitForFormId && aiContext?.activeFormId !== waitForFormId) ||
        (waitForUpdates &&
          (!aiContext ||
            !waitForUpdates.every(
              ({ field, value }) =>
                String(aiContext.formValues[field] ?? '') ===
                String(value ?? '')
            )))
      ) {
        const pending = {
          route,
          origin,
          label: approved.label,
          successMessage,
          waitForFormId,
          waitForUpdates,
        };
        setPendingNavigation(pending);
        if (storageKey) {
          try {
            sessionStorage.setItem(
              `${storageKey}_pending_navigation`,
              JSON.stringify(pending)
            );
          } catch {
            // Ignore
          }
        }
        return true;
      }
      setMessages((previous) => [
        ...previous,
        {
          ...successMessage,
          content:
            successMessage.action === 'NAVIGATE'
              ? `You are already viewing ${approved.label}.`
              : successMessage.content,
        },
      ]);
      return true;
    }

    if (
      aiContext?.hasUnsavedFormChanges &&
      !window.confirm(
        `You have unsaved changes in your form. Leave this page and discard them to open ${approved.label}?`
      )
    ) {
      setMessages((previous) => [
        ...previous,
        {
          id: `nav-${Date.now()}`,
          role: 'assistant',
          content: 'I stayed on this page. Your form values are unchanged.',
          timestamp: new Date().toISOString(),
        },
      ]);
      return false;
    }

    const pending = {
      route,
      origin,
      label: approved.label,
      successMessage,
      waitForFormId,
      waitForUpdates,
    };
    setPendingNavigation(pending);
    if (storageKey) {
      try {
        sessionStorage.setItem(
          `${storageKey}_pending_navigation`,
          JSON.stringify(pending)
        );
      } catch {
        // Ignore
      }
    }
    try {
      navigate(route);
      return true;
    } catch {
      setPendingNavigation(null);
      if (storageKey) {
        try {
          sessionStorage.removeItem(`${storageKey}_pending_navigation`);
        } catch {
          // Ignore
        }
      }
      setMessages((previous) => [
        ...previous,
        {
          id: `nav-${Date.now()}`,
          role: 'assistant',
          content: `I couldn't open ${approved.label}. Your form values are still available.`,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      return false;
    }
  };

  const handleToggleListening = () => {
    if (speechRec.isListening) {
      speechRec.stopListening();
    } else {
      speechSynth.stopSpeaking();
      speechRec.startListening();
    }
  };

  const handleNavigateRoute = (route: string) => {
    const approved = getApprovedChatRoute(user.role, route);
    navigateFromChat(route, {
      id: `nav-${Date.now()}`,
      role: 'assistant',
      content: approved
        ? `Opening ${approved.label}.`
        : 'That page is not available for your account.',
      action: approved ? 'NAVIGATE' : 'ANSWER',
      route,
      timestamp: new Date().toISOString(),
    });
  };

  return createPortal(
    <div className="hridaya-chatbot-portal" data-hridaya-chatbot>
      <div className="hridaya-chatbot-dock">
        {isOpen && (
          <ChatWindow
            expression={activeExpression}
            language={language}
            onChangeLanguage={setLanguage}
            messages={messages}
            inputValue={inputValue}
            onChangeInput={setInputValue}
            onSendMessage={(override) => void handleSendMessage(override)}
            isThinking={isThinking}
            isListening={speechRec.isListening}
            isTranscribing={speechRec.isTranscribing}
            isSpeechRecognitionSupported={speechRec.isSupported}
            speechError={speechRec.speechError ?? speechSynth.speechError}
            voiceInputCapability={speechRec.inputCapability}
            voiceOutputCapability={speechSynth.outputCapability}
            onToggleListening={handleToggleListening}
            isSpeaking={speechSynth.isSpeaking}
            isSpeechSynthSupported={speechSynth.isSupported}
            isMuted={speechSynth.isMuted}
            autoSpeak={speechSynth.autoSpeak}
            onToggleAutoSpeak={() => speechSynth.setAutoSpeak((p) => !p)}
            onToggleMute={speechSynth.toggleMute}
            onSpeakMessage={speechSynth.speak}
            onStopSpeaking={speechSynth.stopSpeaking}
            onClearConversation={handleClearConversation}
            onNavigateRoute={handleNavigateRoute}
            onRetryError={handleRetryError}
            onRefreshError={handleRefreshError}
            onSignIn={handleSignIn}
            onConfirmSubmission={(messageId, formId) =>
              void executeLiveSubmission(messageId, formId)
            }
            onCancelSubmissionConfirm={(messageId) =>
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === messageId && m.pendingSubmissionConfirm
                    ? {
                        ...m,
                        pendingSubmissionConfirm: {
                          ...m.pendingSubmissionConfirm,
                          status: 'cancelled',
                        },
                      }
                    : m
                )
              )
            }
            onAcceptDescriptionDraft={(messageId, formId, field, value) => {
              if (
                aiContext?.activeFormId === formId &&
                /description/i.test(field) &&
                value.trim()
              ) {
                aiContext.markManualEdit(formId, field);
                aiContext.queueFormPatch(formId, [
                  { field, value: value.trim().slice(0, 700) },
                ]);
                setMessages((previous) =>
                  previous.map((message) =>
                    message.id === messageId
                      ? { ...message, descriptionDraftStatus: 'accepted' }
                      : message
                  )
                );
              }
            }}
            onRejectDescriptionDraft={(messageId) =>
              setMessages((previous) =>
                previous.map((message) =>
                  message.id === messageId
                    ? { ...message, descriptionDraftStatus: 'rejected' }
                    : message
                )
              )
            }
            onClose={handleClose}
            role={user.role}
          />
        )}

        <button
          ref={mascotButtonRef}
          type="button"
          onClick={handleMascotClick}
          title="Ask HRIDAYA Assistant"
          aria-label={isOpen ? 'Close HRIDAYA Assistant' : 'Ask HRIDAYA Assistant'}
          aria-expanded={isOpen}
          className="group relative flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-2 border-[#EBD4C6] bg-[#FCF4EE]/95 shadow-[0_12px_28px_rgba(43,26,18,0.22)] backdrop-blur-xs transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <Mascot expression={activeExpression} size="md" />
          <span className="pointer-events-none absolute right-full mr-2.5 hidden whitespace-nowrap rounded-full border border-[#EBD4C6] bg-[#3A2016] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] opacity-0 shadow-md transition-opacity group-hover:opacity-100 sm:block">
            Ask HRIDAYA Assistant
          </span>
        </button>
      </div>
    </div>,
    document.body
  );
}

function redactPersonalData(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email omitted]')
    .replace(/(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g, '[phone omitted]');
}

function readPendingNavigation(
  storageKey: string | null,
  role?: UserRole
): PendingChatNavigation | null {
  if (!storageKey || !role) return null;
  try {
    const value = JSON.parse(
      sessionStorage.getItem(`${storageKey}_pending_navigation`) ?? 'null'
    ) as Partial<PendingChatNavigation> | null;
    if (
      !value ||
      typeof value.route !== 'string' ||
      !getApprovedChatRoute(role, value.route) ||
      typeof value.origin !== 'string' ||
      typeof value.label !== 'string'
    ) {
      return null;
    }
    if (
      !value.successMessage ||
      typeof value.successMessage.id !== 'string' ||
      value.successMessage.role !== 'assistant' ||
      typeof value.successMessage.content !== 'string'
    ) {
      return null;
    }
    if (
      value.waitForFormId !== undefined &&
      typeof value.waitForFormId !== 'string'
    ) {
      return null;
    }
    return value as PendingChatNavigation;
  } catch {
    return null;
  }
}

function readStoredMessages(storageKey: string | null): ChatMessage[] {
  if (!storageKey) return createWelcomeMessages();
  try {
    const value = JSON.parse(
      sessionStorage.getItem(storageKey) ?? 'null'
    ) as ChatMessage[] | null;
    return Array.isArray(value) && value.length > 0
      ? value
      : createWelcomeMessages();
  } catch {
    return createWelcomeMessages();
  }
}

function readStoredLanguage(storageKey: string | null): SpeechLanguage {
  if (!storageKey) return 'en-IN';
  try {
    const value = sessionStorage.getItem(`${storageKey}_language`);
    return value === 'te-IN' || value === 'hi-IN' ? value : 'en-IN';
  } catch {
    return 'en-IN';
  }
}

function readStoredFormId(storageKey: string | null): string | null {
  if (!storageKey) return null;
  try {
    return sessionStorage.getItem(`${storageKey}_form`);
  } catch {
    return null;
  }
}
