import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SpeechLanguage, VoiceOutputCapability } from './chatbot.types';

function selectVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  language: SpeechLanguage
): SpeechSynthesisVoice | undefined {
  const targetLang = language.toLowerCase();
  const langPrefix = targetLang.split('-')[0];

  if (langPrefix === 'te') {
    const teluguVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('te')
    );
    if (teluguVoices.length === 0) {
      return undefined;
    }

    return (
      teluguVoices.find((v) => v.name.toLowerCase().includes('google')) ??
      teluguVoices.find((v) => {
        const lower = v.name.toLowerCase();
        return (
          lower.includes('natural') ||
          lower.includes('shruti') ||
          lower.includes('mohan')
        );
      }) ??
      teluguVoices.find((v) => v.lang.toLowerCase() === targetLang) ??
      teluguVoices[0]
    );
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === targetLang) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix))
  );
}

export function useSpeechSynthesis(language: SpeechLanguage) {
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    isSupported ? window.speechSynthesis.getVoices() : []
  );
  const [voicesSettled, setVoicesSettled] = useState<boolean>(() =>
    !isSupported || window.speechSynthesis.getVoices().length > 0
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);

  useEffect(() => {
    if (!isSupported) {
      setVoicesSettled(true);
      return;
    }

    const refreshVoices = () => {
      const next = window.speechSynthesis.getVoices();
      setVoices(next);
      if (next.length > 0) {
        setVoicesSettled(true);
      }
    };

    refreshVoices();
    const timer = window.setTimeout(() => setVoicesSettled(true), 1200);
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    return () => {
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener('voiceschanged', refreshVoices);
    };
  }, [isSupported]);

  const stopSpeaking = useCallback(() => {
    if (!isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel failures
    }
    setIsSpeaking(false);
  }, [isSupported]);

  const matchedVoice = useMemo(
    () => selectVoiceForLanguage(voices, language),
    [voices, language]
  );

  const outputCapability = useMemo<VoiceOutputCapability>(() => {
    const langLabel =
      language === 'te-IN' ? 'Telugu' : language === 'hi-IN' ? 'Hindi' : 'English';
    if (!isSupported) {
      return {
        available: false,
        loading: false,
        voiceName: null,
        label: `${langLabel} Spoken Response: Unavailable`,
        detail: 'Speech synthesis is unsupported in this browser. Replies stay readable as text.',
      };
    }
    if (!voicesSettled && voices.length === 0) {
      return {
        available: false,
        loading: true,
        voiceName: null,
        label: `${langLabel} Spoken Response: Checking voices...`,
        detail: 'Waiting for browser voices to finish loading.',
      };
    }
    if (!matchedVoice) {
      return {
        available: false,
        loading: false,
        voiceName: null,
        label: `${langLabel} Spoken Response: Unavailable`,
        detail: `No ${langLabel} TTS voice is installed on this browser/OS. Text replies remain active.`,
      };
    }
    return {
      available: true,
      loading: false,
      voiceName: matchedVoice.name,
      label: `${langLabel} Spoken Response: Ready`,
      detail: `Using voice: ${matchedVoice.name}`,
    };
  }, [isSupported, language, matchedVoice, voices.length, voicesSettled]);

  const speak = useCallback(
    (text: string) => {
      if (!isSupported || isMuted || !text.trim()) return;
      setSpeechError(null);
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language;

        const currentVoices =
          voices.length > 0 ? voices : window.speechSynthesis.getVoices();
        const activeVoice = selectVoiceForLanguage(currentVoices, language);
        if (!activeVoice) {
          const languageName = language.startsWith('te')
            ? 'Telugu'
            : language.startsWith('hi')
              ? 'Hindi'
              : 'English';
          setSpeechError(
            `No ${languageName} spoken voice is available on this device. Your ${languageName} text reply remains visible.`
          );
          return;
        }
        utterance.voice = activeVoice;

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => {
          setIsSpeaking(false);
          setSpeechError(
            'Speech playback failed. You can continue with typed messages.'
          );
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setSpeechError(
          'Speech playback failed. You can continue with typed messages.'
        );
      }
    },
    [isMuted, isSupported, language, voices]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
      }
      return next;
    });
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      if (isSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [isSupported]);

  return {
    isSupported,
    isSpeaking,
    speechError,
    outputCapability,
    clearSpeechError: () => setSpeechError(null),
    isMuted,
    autoSpeak,
    setAutoSpeak,
    toggleMute,
    speak,
    stopSpeaking,
  };
}
