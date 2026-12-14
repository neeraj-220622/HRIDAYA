import { useCallback, useEffect, useState } from 'react';
import type { SpeechLanguage } from './chatbot.types';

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
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);

  useEffect(() => {
    if (!isSupported) return;

    const refreshVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };

    refreshVoices();
    window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener(
        'voiceschanged',
        refreshVoices
      );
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

  const speak = useCallback(
    (text: string) => {
      if (!isSupported || isMuted || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = language;

        const currentVoices =
          voices.length > 0 ? voices : window.speechSynthesis.getVoices();
        const matchedVoice = selectVoiceForLanguage(currentVoices, language);
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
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
    isMuted,
    autoSpeak,
    setAutoSpeak,
    toggleMute,
    speak,
    stopSpeaking,
  };
}
