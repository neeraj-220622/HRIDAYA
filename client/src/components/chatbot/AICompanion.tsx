import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ChatWindow } from './ChatWindow';
import { Mascot } from './Mascot';
import {
  extractChatbotErrorMessage,
  sendChatbotMessage,
} from './chatbot.service';
import type {
  ChatHistoryEntry,
  ChatMessage,
  MascotExpression,
  SpeechLanguage,
} from './chatbot.types';
import { useSpeechRecognition } from './useSpeechRecognition';
import { useSpeechSynthesis } from './useSpeechSynthesis';

const WELCOME_MESSAGE =
  "Hi! I'm your HRIDAYA companion. How can I help you today?";
const INACTIVITY_SLEEP_MS = 60_000;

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

export function AICompanion() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const storageKey = useMemo(
    () => (user?.id ? `hridaya_ai_chat_${user.id}` : null),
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

  const expressionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore conversation across route navigations
  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setMessages(createWelcomeMessages());
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage errors
    }
  }, [messages, storageKey]);

  const speechSynth = useSpeechSynthesis(language);
  const speechRec = useSpeechRecognition({
    language,
    onTranscript: (text) => {
      setInputValue((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
    },
  });

  const scheduleBaseReset = useCallback((ms: number) => {
    if (expressionTimerRef.current) clearTimeout(expressionTimerRef.current);
    expressionTimerRef.current = setTimeout(() => {
      setBaseExpression('IDLE');
    }, ms);
  }, []);

  // Optional SLEEPING state when closed and inactive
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

  // Priority expression resolution
  const activeExpression: MascotExpression = speechRec.isListening
    ? 'LISTENING'
    : isThinking
      ? 'THINKING'
      : speechSynth.isSpeaking
        ? 'SPEAKING'
        : baseExpression;

  if (!isAuthenticated || !user) {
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

  const handleSendMessage = async (overrideText?: string) => {
    const trimmed = (overrideText ?? inputValue).trim();
    if (!trimmed || isThinking) return;

    speechRec.clearSpeechError();
    if (!overrideText) {
      setInputValue('');
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyForBackend: ChatHistoryEntry[] = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setIsThinking(true);
    setBaseExpression('IDLE');

    try {
      const data = await sendChatbotMessage({
        message: trimmed,
        history: historyForBackend,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        action: data.action,
        route: data.route,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);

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
      if (parsed.isUnauthorized) {
        logout();
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: parsed.message,
          isError: true,
          timestamp: new Date().toISOString(),
        },
      ]);
      setBaseExpression('ERROR');
      scheduleBaseReset(3500);
    } finally {
      setIsThinking(false);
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
    navigate(route);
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
          isThinking={isThinking}
          isListening={speechRec.isListening}
          isSpeechRecognitionSupported={speechRec.isSupported}
          speechError={speechRec.speechError}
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
