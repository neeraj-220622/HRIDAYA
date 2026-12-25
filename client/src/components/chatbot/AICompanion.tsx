import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ChatWindow } from './ChatWindow';
import { Mascot } from './Mascot';
import { useAICompanionContext } from './chatbot.context';
import {
  extractChatbotErrorMessage,
  sendChatbotMessage,
} from './chatbot.service';
import {
  chatbotLangToSpeechLang,
  isRouteAllowedForRole,
  speechLangToChatbotLang,
  type ChatHistoryEntry,
  type ChatMessage,
  type ClientChatAction,
  type DraftSessionState,
  type MascotExpression,
  type SpeechLanguage,
} from './chatbot.types';
import { useSpeechRecognition } from './useSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';

const WELCOME_MESSAGE =
  "Hi! I'm your HRIDAYA companion. Tell me what you'd like to do—donate food, fill a form together, or navigate your dashboard—in English, Telugu, or Hindi.";
const INACTIVITY_SLEEP_MS = 60_000;

function createEmptyDraftSession(): DraftSessionState {
  return {
    formId: null,
    mode: 'GUIDED',
    status: 'IDLE',
    collectedValues: {},
  };
}

function createWelcomeMessages(): ChatMessage[] {
  return [
    {
      id: 'welcome',
      role: 'assistant',
      content: WELCOME_MESSAGE,
      language: 'en',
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

function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
}

const CHATBOT_ELIGIBLE_ROLES = new Set([
  'DONOR',
  'COMMUNITY_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
  'INSTITUTION_REPRESENTATIVE',
]);

function isCompanionVisibleForLocation(
  role: string | undefined,
  pathname: string
): boolean {
  if (!role || !CHATBOT_ELIGIBLE_ROLES.has(role)) return false;
  if (
    pathname.endsWith('/onboarding') ||
    pathname.endsWith('/rejected')
  ) {
    return false;
  }
  return (
    pathname === '/donor' ||
    pathname.startsWith('/donor/') ||
    pathname === '/restaurant' ||
    pathname.startsWith('/restaurant/') ||
    pathname === '/institution' ||
    pathname.startsWith('/institution/')
  );
}

function canonicalizePortalRoute(route: string): string {
  return route === '/donor?tab=home' ? '/donor' : route;
}

function resolveSupportedFormId(
  role: string | undefined,
  currentRoute: string,
  activeFormId: string | null | undefined
): string | null {
  if (role === 'RESTAURANT_REPRESENTATIVE') {
    if (
      activeFormId === 'restaurant_food_offer' ||
      currentRoute === '/restaurant/offers/new'
    ) {
      return 'restaurant_food_offer';
    }
  }
  if (role === 'INSTITUTION_REPRESENTATIVE') {
    if (
      activeFormId === 'institution_create_need' ||
      currentRoute === '/institution/requests/new'
    ) {
      return 'institution_create_need';
    }
  }
  if (role === 'DONOR' || role === 'COMMUNITY_REPRESENTATIVE') {
    if (
      activeFormId === 'donor_direct_offer' ||
      currentRoute === '/donor?action=donate'
    ) {
      return 'donor_direct_offer';
    }
    if (
      role === 'DONOR' &&
      (activeFormId === 'donor_celebrate_occasion' ||
        currentRoute === '/donor?action=occasion')
    ) {
      return 'donor_celebrate_occasion';
    }
  }
  return null;
}

export function AICompanion() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const aiContext = useAICompanionContext();

  const storageKey = useMemo(
    () => (user?.id ? `hridaya_ai_chat_${user.id}` : null),
    [user?.id]
  );
  const draftStorageKey = useMemo(
    () => (user?.id ? `hridaya_ai_draft_${user.id}` : null),
    [user?.id]
  );
  const langStorageKey = useMemo(
    () => (user?.id ? `hridaya_ai_lang_${user.id}` : null),
    [user?.id]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [baseExpression, setBaseExpression] = useState<MascotExpression>('IDLE');
  const [language, setLanguage] = useState<SpeechLanguage>('en-IN');
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    createWelcomeMessages()
  );
  const [draftSession, setDraftSession] = useState<DraftSessionState>(() =>
    createEmptyDraftSession()
  );

  const expressionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastGuidedEntryFormRef = useRef<string | null>(null);
  const autoInitInFlightRef = useRef<string | null>(null);
  const chatbotInitiatedFormRef = useRef<string | null>(null);
  const pendingVerifyRef = useRef<{
    messageId: string;
    nonce: number;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  const draftSessionRef = useRef<DraftSessionState>(draftSession);
  draftSessionRef.current = draftSession;
  const lastInputWasSpeechRef = useRef(false);
  const lastSpeechConfidenceRef = useRef<number | undefined>(undefined);
  const failedRequestIdsRef = useRef<Record<string, string>>({});
  const lastNavDispatchRef = useRef<{ requestId: string; route: string } | null>(
    null
  );

  // Restore conversation, language & draft session per user
  useEffect(() => {
    if (langStorageKey) {
      try {
        const savedLang = sessionStorage.getItem(langStorageKey);
        if (
          savedLang === 'en-IN' ||
          savedLang === 'te-IN' ||
          savedLang === 'hi-IN'
        ) {
          setLanguage(savedLang);
        }
      } catch {
        // Ignore storage errors
      }
    }
    if (!storageKey) return;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        } else {
          setMessages(createWelcomeMessages());
        }
      } else {
        setMessages(createWelcomeMessages());
      }
    } catch {
      setMessages(createWelcomeMessages());
    }

    if (draftStorageKey) {
      try {
        const savedDraft = sessionStorage.getItem(draftStorageKey);
        if (savedDraft) {
          const parsedDraft = JSON.parse(savedDraft) as DraftSessionState;
          if (parsedDraft && typeof parsedDraft.status === 'string') {
            setDraftSession(parsedDraft);
            return;
          }
        }
      } catch {
        // Ignore draft storage errors
      }
    }
    setDraftSession(createEmptyDraftSession());
  }, [storageKey, draftStorageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (!draftStorageKey) return;
    try {
      sessionStorage.setItem(draftStorageKey, JSON.stringify(draftSession));
    } catch {
      // Ignore storage errors
    }
  }, [draftSession, draftStorageKey]);

  useEffect(() => {
    if (!langStorageKey) return;
    try {
      sessionStorage.setItem(langStorageKey, language);
    } catch {
      // Ignore storage errors
    }
  }, [language, langStorageKey]);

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
        language: speechLangToChatbotLang(language),
        timestamp: new Date().toISOString(),
      },
    ]);
    setDraftSession(createEmptyDraftSession());
    lastGuidedEntryFormRef.current = null;
    chatbotInitiatedFormRef.current = null;
    aiContext.clearSubmissionConfirmation();
  }, [aiContext, language]);

  const speechSynth = useSpeechSynthesis(language);
  const speechRec = useSpeechRecognition({
    language,
    onTranscript: (text, confidence) => {
      lastInputWasSpeechRef.current = true;
      lastSpeechConfidenceRef.current =
        typeof confidence === 'number' ? confidence : undefined;
      setInputValue((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
  });

  // Automatic Guided Form Initiation when user opens or returns to a supported form
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const currentRoute = `${location.pathname}${location.search}`;
    const detectedFormId = resolveSupportedFormId(
      user.role,
      currentRoute,
      aiContext?.activeFormId
    );

    if (!detectedFormId) {
      lastGuidedEntryFormRef.current = null;
      chatbotInitiatedFormRef.current = null;
      return;
    }

    if (
      lastGuidedEntryFormRef.current === detectedFormId ||
      chatbotInitiatedFormRef.current === detectedFormId ||
      autoInitInFlightRef.current === detectedFormId
    ) {
      return;
    }

    const preferredLanguage = speechLangToChatbotLang(language);
    const timer = setTimeout(() => {
      if (
        lastGuidedEntryFormRef.current === detectedFormId ||
        autoInitInFlightRef.current === detectedFormId
      ) {
        return;
      }
      autoInitInFlightRef.current = detectedFormId;
      void sendChatbotMessage({
        message: 'Start guided form filling.',
        language: preferredLanguage,
        history: [],
        context: {
          currentRoute,
          activeFormId: aiContext?.activeFormId ?? detectedFormId,
          formValues: aiContext?.formValues ?? {},
          manuallyEditedFields: aiContext?.manuallyEditedFields ?? [],
          preferredLanguage,
          timezone: getBrowserTimeZone(),
          draftSession: draftSessionRef.current,
          clientAction: 'AUTO_INIT_FORM',
        },
      })
        .then((data) => {
          lastGuidedEntryFormRef.current = detectedFormId;
          const text = data.message || data.reply;
          if (data.draftSession) {
            setDraftSession(data.draftSession);
          }
          let queuedNonce: number | null = null;
          if (
            data.populateConfirmed &&
            data.formId &&
            data.fieldUpdates?.length > 0
          ) {
            queuedNonce =
              aiContext?.queueFormPatch(data.formId, data.fieldUpdates) ?? null;
          }
          const msgId = `auto-${Date.now()}`;
          setMessages((prev) => [
            ...prev,
            {
              id: msgId,
              role: 'assistant',
              content: text,
              language: data.language ?? preferredLanguage,
              intent: data.intent,
              intentCategory: data.intentCategory,
              action: data.action,
              route: data.route,
              formId: data.formId,
              fieldUpdates: data.fieldUpdates,
              missingFields: data.missingFields,
              draftSummary: data.draftSummary,
              populateConfirmed: data.populateConfirmed,
              populationPending: queuedNonce !== null,
              populationVerified: false,
              populationFailed: false,
              timestamp: new Date().toISOString(),
            },
          ]);
          if (queuedNonce !== null) {
            if (pendingVerifyRef.current) {
              clearTimeout(pendingVerifyRef.current.timer);
            }
            const verifyTimer = setTimeout(() => {
              pendingVerifyRef.current = null;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === msgId && m.populationPending
                    ? {
                        ...m,
                        populationPending: false,
                        populationVerified: false,
                        populationFailed: true,
                      }
                    : m
                )
              );
            }, 2500);
            pendingVerifyRef.current = {
              messageId: msgId,
              nonce: queuedNonce,
              timer: verifyTimer,
            };
          }
          if (typeof window === 'undefined' || window.innerWidth >= 768) {
            setIsOpen(true);
          }
        })
        .catch(() => {
          // Do not block manual form use if auto-init fails
        })
        .finally(() => {
          autoInitInFlightRef.current = null;
        });
    }, 150);

    return () => clearTimeout(timer);
  }, [
    isAuthenticated,
    user,
    location.pathname,
    location.search,
    aiContext?.activeFormId,
    language,
  ]);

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

  // Verify actual React form state was updated when consumeFormPatch fires
  useEffect(() => {
    const applied = aiContext?.lastAppliedPatch;
    const pending = pendingVerifyRef.current;
    if (!applied || !pending || applied.nonce !== pending.nonce) return;

    clearTimeout(pending.timer);
    pendingVerifyRef.current = null;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === pending.messageId
          ? {
              ...m,
              populationPending: false,
              populationVerified: applied.appliedFields.length > 0,
              populationFailed: applied.appliedFields.length === 0,
              appliedFields: applied.appliedFields,
            }
          : m
      )
    );

    if (applied.appliedFields.length > 0) {
      setDraftSession((prev) => {
        if (prev.formId && prev.formId !== applied.formId) return prev;
        const nextMissing = Array.from(
          new Set([...(prev.missingFields ?? []), ...applied.rejectedFields])
        ).filter((f) => !applied.appliedFields.includes(f));
        return {
          ...prev,
          status:
            applied.rejectedFields.length > 0 && prev.status === 'FORM_READY'
              ? 'COLLECTING'
              : prev.status,
          missingFields: nextMissing,
          collectedValues: {
            ...prev.collectedValues,
            ...applied.verifiedValues,
          },
          uncertainFields: (prev.uncertainFields ?? []).filter(
            (f) => !applied.appliedFields.includes(f)
          ),
        };
      });
    } else if (applied.rejectedFields.length > 0) {
      setDraftSession((prev) => ({
        ...prev,
        status: prev.status === 'FORM_READY' ? 'COLLECTING' : prev.status,
        pendingField: applied.rejectedFields[0],
        missingFields: Array.from(
          new Set([...(prev.missingFields ?? []), ...applied.rejectedFields])
        ),
      }));
    }
  }, [aiContext?.lastAppliedPatch]);

  // Surface genuine validation / application error if form rejects the patch
  useEffect(() => {
    const err = aiContext?.patchError;
    const pending = pendingVerifyRef.current;
    if (!err || !pending || err.nonce !== pending.nonce) return;

    clearTimeout(pending.timer);
    pendingVerifyRef.current = null;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === pending.messageId
          ? {
              ...m,
              populationPending: false,
              populationVerified: false,
              populationFailed: true,
              patchErrorMessage: err.error,
            }
          : m
      )
    );
    setDraftSession((prev) =>
      prev.status === 'FORM_READY' ? { ...prev, status: 'COLLECTING' } : prev
    );
  }, [aiContext?.patchError]);

  useEffect(() => {
    return () => {
      if (expressionTimerRef.current) clearTimeout(expressionTimerRef.current);
      if (winkTimerRef.current) clearTimeout(winkTimerRef.current);
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
      if (pendingVerifyRef.current) clearTimeout(pendingVerifyRef.current.timer);
    };
  }, []);

  const activeExpression: MascotExpression = speechRec.isListening
    ? 'LISTENING'
    : isThinking
      ? 'THINKING'
      : speechSynth.isSpeaking
        ? 'SPEAKING'
        : baseExpression;

  if (
    !isAuthenticated ||
    !user ||
    !isCompanionVisibleForLocation(user.role, location.pathname)
  ) {
    return null;
  }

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
    speechRec.stopListening();
    setIsOpen(false);
    setBaseExpression('IDLE');
  };

  const handleClearConversation = () => {
    speechSynth.stopSpeaking();
    speechSynth.clearAudioError();
    aiContext?.cancelAutofillSession();
    const fresh = createWelcomeMessages();
    const freshDraft = createEmptyDraftSession();
    setMessages(fresh);
    setDraftSession(freshDraft);
    lastGuidedEntryFormRef.current = null;
    chatbotInitiatedFormRef.current = null;
    lastInputWasSpeechRef.current = false;
    if (storageKey) {
      try {
        sessionStorage.setItem(storageKey, JSON.stringify(fresh));
      } catch {
        // Ignore storage errors
      }
    }
    if (draftStorageKey) {
      try {
        sessionStorage.setItem(draftStorageKey, JSON.stringify(freshDraft));
      } catch {
        // Ignore storage errors
      }
    }
    setBaseExpression('HAPPY');
    scheduleBaseReset(1500);
  };

  const handleSendMessage = async (
    overrideText?: string,
    clientAction?: ClientChatAction,
    sourceMessageId?: string
  ) => {
    const trimmed = (overrideText ?? inputValue).trim();
    if (!trimmed || isThinking) return;

    speechRec.clearSpeechError();
    speechSynth.stopSpeaking();
    const inputSource = !overrideText && lastInputWasSpeechRef.current ? 'speech' : 'typed';
    const speechConfidence =
      !overrideText && lastInputWasSpeechRef.current
        ? lastSpeechConfidenceRef.current
        : undefined;
    lastInputWasSpeechRef.current = false;
    lastSpeechConfidenceRef.current = undefined;
    if (!overrideText) {
      setInputValue('');
    }
    const clientRequestId =
      (overrideText && failedRequestIdsRef.current[trimmed]) ||
      `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (import.meta.env.DEV) {
      console.info('[Chatbot Diag][InputSource]', {
        source: inputSource,
        speechConfidence: speechConfidence ?? null,
        clientRequestId,
        charLength: trimmed.length,
        currentRoute: `${location.pathname}${location.search}`,
        activeFormId: aiContext?.activeFormId ?? null,
        pendingField: draftSession.pendingField ?? null,
        draftStatus: draftSession.status,
      });
    }

    const preferredLanguage = speechLangToChatbotLang(language);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      language: preferredLanguage,
      timestamp: new Date().toISOString(),
    };

    const historyForBackend: ChatHistoryEntry[] = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) =>
      [
        ...prev.map((m) =>
          sourceMessageId && m.id === sourceMessageId
            ? { ...m, actionResolved: true }
            : m
        ),
        userMsg,
      ]
    );
    setIsThinking(true);
    setBaseExpression('IDLE');

    const currentRoute = `${location.pathname}${location.search}`;

    try {
      const data = await sendChatbotMessage({
        message: trimmed,
        language: preferredLanguage,
        history: historyForBackend,
        context: {
          currentRoute,
          activeFormId: aiContext?.activeFormId ?? null,
          formValues: aiContext?.formValues ?? {},
          manuallyEditedFields: aiContext?.manuallyEditedFields ?? [],
          preferredLanguage,
          timezone: getBrowserTimeZone(),
          clientRequestId,
          ...(typeof speechConfidence === 'number' ? { speechConfidence } : {}),
          draftSession,
          ...(clientAction ? { clientAction } : {}),
        },
      });
      delete failedRequestIdsRef.current[trimmed];

      const responseText = data.message || data.reply;
      const responseLanguage = data.language ?? preferredLanguage;

      if (responseLanguage !== preferredLanguage) {
        setLanguage(chatbotLangToSpeechLang(responseLanguage));
      }

      if (data.draftSession) {
        setDraftSession(data.draftSession);
      }

      if (data.formId) {
        chatbotInitiatedFormRef.current = data.formId;
        lastGuidedEntryFormRef.current = data.formId;
      }

      let queuedNonce: number | null = null;
      const validRoute = isRouteAllowedForRole(data.route, user.role)
        ? data.route
        : null;
      const canonicalValidRoute = validRoute
        ? canonicalizePortalRoute(validRoute)
        : null;
      const canonicalCurrentRoute = canonicalizePortalRoute(currentRoute);
      let navExecuted = false;
      let modalRequested = false;

      const executeSingleNavigation = (targetRoute: string, canonicalTarget: string) => {
        if (
          lastNavDispatchRef.current &&
          lastNavDispatchRef.current.requestId === clientRequestId &&
          lastNavDispatchRef.current.route === canonicalTarget
        ) {
          return;
        }
        lastNavDispatchRef.current = {
          requestId: clientRequestId,
          route: canonicalTarget,
        };
        if (canonicalTarget !== canonicalCurrentRoute) {
          navigate(targetRoute);
          navExecuted = true;
        } else if (canonicalTarget === '/donor?action=donate') {
          aiContext?.requestOpenForm('donor_direct_offer');
          modalRequested = true;
        } else if (
          canonicalTarget === '/donor' ||
          canonicalTarget === '/donor?action=occasion'
        ) {
          navigate(targetRoute, {
            replace: true,
            state: { chatbotNavNonce: Date.now() },
          });
          navExecuted = true;
        }
      };

      if (data.action === 'CANCEL_ACTION') {
        aiContext?.cancelAutofillSession();
      } else if (
        data.populateConfirmed &&
        data.formId &&
        data.fieldUpdates?.length > 0
      ) {
        queuedNonce =
          aiContext?.queueFormPatch(data.formId, data.fieldUpdates) ?? null;
        if (validRoute && canonicalValidRoute) {
          if (canonicalValidRoute !== canonicalCurrentRoute) {
            executeSingleNavigation(validRoute, canonicalValidRoute);
          } else if (data.formId) {
            aiContext?.requestOpenForm(data.formId);
            modalRequested = true;
          }
        } else if (data.formId) {
          aiContext?.requestOpenForm(data.formId);
          modalRequested = true;
        }
      } else if (
        validRoute &&
        canonicalValidRoute &&
        ['NAVIGATE', 'COLLECT_FORM', 'CONFIRM_FILL', 'FILL_FORM', 'UPDATE_FIELD', 'FORM_READY'].includes(
          data.action
        )
      ) {
        executeSingleNavigation(validRoute, canonicalValidRoute);
      }

      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][Nav]', {
          receivedIntent: data.intentCategory ?? data.intent,
          receivedAction: data.action,
          requestedDestination: data.route,
          currentRoute,
          role: user.role,
          roleAuthorized: validRoute !== null || data.route === null,
          reactRouterNavigateExecuted: navExecuted,
          resultingRoute: navExecuted ? validRoute : currentRoute,
          modalRequested,
          queuedPatchNonce: queuedNonce,
          fieldUpdatesCount: data.fieldUpdates?.length ?? 0,
        });
      }

      const assistantMsgId = `a-${Date.now()}`;
      const awaitingFormVerify = queuedNonce !== null;
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: responseText,
        language: responseLanguage,
        intent: data.intent,
        intentCategory: data.intentCategory,
        action: data.action,
        route: validRoute,
        formId: data.formId,
        fieldUpdates: data.fieldUpdates,
        missingFields: data.missingFields,
        draftSummary: data.draftSummary,
        populateConfirmed: data.populateConfirmed,
        populationPending: awaitingFormVerify,
        populationVerified: false,
        populationFailed: false,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (awaitingFormVerify && queuedNonce !== null) {
        if (pendingVerifyRef.current) {
          clearTimeout(pendingVerifyRef.current.timer);
        }
        const verifyTimer = setTimeout(() => {
          pendingVerifyRef.current = null;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId && m.populationPending
                ? {
                    ...m,
                    populationPending: false,
                    populationVerified: false,
                    populationFailed: true,
                  }
                : m
            )
          );
        }, 2500);
        pendingVerifyRef.current = {
          messageId: assistantMsgId,
          nonce: queuedNonce,
          timer: verifyTimer,
        };
      }

      if (isGreetingOrFriendlySuccess(trimmed)) {
        setBaseExpression('LAUGHING');
        scheduleBaseReset(1400);
      } else {
        setBaseExpression('HAPPY');
        scheduleBaseReset(1600);
      }

      if (speechSynth.autoSpeak && !speechSynth.isMuted) {
        void speechSynth.speak(responseText, responseLanguage, assistantMsgId);
      }
    } catch (error) {
      const parsed = extractChatbotErrorMessage(error);
      if (parsed.isUnauthorized) {
        logout();
        return;
      }

      failedRequestIdsRef.current[trimmed] = clientRequestId;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: parsed.message,
          isError: true,
          retryPrompt: trimmed,
          retryClientRequestId: clientRequestId,
          timestamp: new Date().toISOString(),
        },
      ]);
      setBaseExpression('ERROR');
      scheduleBaseReset(3500);
    } finally {
      setIsThinking(false);
    }
  };

  const handleClientAction = (
    action: ClientChatAction,
    label: string,
    messageId: string
  ) => {
    void handleSendMessage(label, action, messageId);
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
    if (!isRouteAllowedForRole(route, user.role)) return;
    const current = canonicalizePortalRoute(`${location.pathname}${location.search}`);
    const target = canonicalizePortalRoute(route);
    if (route === '/donor?action=donate') {
      aiContext?.requestOpenForm('donor_direct_offer');
    }
    if (target !== current) {
      navigate(route);
    } else if (target === '/donor' || target === '/donor?action=occasion') {
      navigate(route, {
        replace: true,
        state: { chatbotNavNonce: Date.now() },
      });
    }
  };

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-3 lg:bottom-6 lg:right-6">
      {isOpen && (
        <ChatWindow
          expression={activeExpression}
          language={language}
          onChangeLanguage={setLanguage}
          messages={messages}
          inputValue={inputValue}
          onChangeInput={setInputValue}
          onSendMessage={(override) => void handleSendMessage(override)}
          onClientAction={handleClientAction}
          isThinking={isThinking}
          isListening={speechRec.isListening}
          isSpeechRecognitionSupported={speechRec.isSupported}
          speechError={speechRec.speechError}
          onToggleListening={handleToggleListening}
          isSpeaking={speechSynth.isSpeaking}
          isLoadingAudio={speechSynth.isLoadingAudio}
          activeAudioMessageId={speechSynth.activeMessageId}
          audioError={speechSynth.audioError}
          isSpeechSynthSupported={speechSynth.isSupported}
          isMuted={speechSynth.isMuted}
          autoSpeak={speechSynth.autoSpeak}
          onToggleAutoSpeak={() => speechSynth.setAutoSpeak((p) => !p)}
          onToggleMute={speechSynth.toggleMute}
          onSpeakMessage={(text, lang, id) =>
            void speechSynth.speak(text, lang, id)
          }
          onStopSpeaking={speechSynth.stopSpeaking}
          onRetryAudio={speechSynth.retryAudio}
          onClearConversation={handleClearConversation}
          onNavigateRoute={handleNavigateRoute}
          onClose={handleClose}
          role={user.role}
        />
      )}

      <button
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
  );
}
