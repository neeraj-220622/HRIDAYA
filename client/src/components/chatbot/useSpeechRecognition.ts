import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpeechLanguage } from './chatbot.types';

interface SpeechRecognitionErrorEventLike extends Event {
  error?: string;
}

interface SpeechRecognitionResultAlternativeLike {
  transcript?: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  results?: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function useSpeechRecognition(params: {
  language: SpeechLanguage;
  onTranscript: (text: string, confidence?: number | null) => void;
}) {
  const { language, onTranscript } = params;
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const isSupported = getSpeechRecognitionCtor() !== null;
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Voice input is not supported in this browser. Please type your message instead.'
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors
      }
    }

    const recognition = new Ctor();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      const alt = event.results?.[0]?.[0];
      const transcript = alt?.transcript?.trim() ?? '';
      const confidence =
        typeof alt?.confidence === 'number'
          ? Number(alt.confidence.toFixed(3))
          : null;
      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][Speech]', {
          event: 'onresult',
          language,
          hasTranscript: Boolean(transcript),
          transcriptLength: transcript.length,
          wordCount: transcript ? transcript.split(/\s+/).filter(Boolean).length : 0,
          confidence,
        });
      }
      if (transcript) {
        onTranscriptRef.current(transcript, confidence);
      } else {
        setSpeechError(
          'Could not hear speech clearly. Please try again or type your message.'
        );
      }
    };

    recognition.onerror = (event) => {
      const code = event.error ?? 'unknown';
      if (import.meta.env.DEV) {
        console.warn('[Chatbot Diag][Speech]', {
          event: 'onerror',
          language,
          errorCode: code,
        });
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setSpeechError(
          'Microphone permission was denied. Allow microphone access or type your message.'
        );
      } else if (code === 'no-speech') {
        setSpeechError('No speech was detected. Please try again.');
      } else if (code === 'network') {
        setSpeechError(
          'Speech recognition requires an active connection. You can type your message.'
        );
      } else if (code !== 'aborted') {
        setSpeechError(
          'Voice recognition could not complete. Please type your message.'
        );
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechError('Unable to start microphone input right now.');
    }
  }, [language]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    startListening,
    stopListening,
  };
}
