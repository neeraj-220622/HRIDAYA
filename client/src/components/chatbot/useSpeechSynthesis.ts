import { useCallback, useEffect, useState } from 'react';
import type { SpeechLanguage } from './chatbot.types';

export function useSpeechSynthesis(language: SpeechLanguage) {
  const isSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);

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

        const voices = window.speechSynthesis.getVoices();
        const langPrefix = language.split('-')[0].toLowerCase();
        const matchedVoice =
          voices.find(
            (v) => v.lang.toLowerCase() === language.toLowerCase()
          ) ??
          voices.find((v) =>
            v.lang.toLowerCase().startsWith(langPrefix)
          );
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
    [isMuted, isSupported, language]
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
