import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { speechLanguageToCode } from './chatbot.language';
import { transcribeChatbotAudioApi } from './chatbot.service';
import type { SpeechLanguage, VoiceInputCapability } from './chatbot.types';

interface SpeechRecognitionErrorEventLike extends Event {
  error?: string;
}

interface SpeechRecognitionResultAlternativeLike {
  transcript?: string;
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

function canUseMediaRecorderFallback(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function useSpeechRecognition(params: {
  language: SpeechLanguage;
  onTranscript: (text: string) => void;
}) {
  const { language, onTranscript } = params;
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartedAtRef = useRef<number>(0);
  const discardRecordingRef = useRef<boolean>(false);

  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const hasBrowserStt = getSpeechRecognitionCtor() !== null;
  const hasRecorderFallback = canUseMediaRecorderFallback();
  const isSupported = hasBrowserStt || hasRecorderFallback;

  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [unsupportedLanguages, setUnsupportedLanguages] = useState<
    Record<string, boolean>
  >({});

  const useServerFallback =
    !hasBrowserStt || Boolean(unsupportedLanguages[language]);

  const stopMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if already ended
      }
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      discardRecordingRef.current = false;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopMediaStream();
      }
    }
    setIsListening(false);
  }, [stopMediaStream]);

  const cancelListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore cleanup errors
      }
    }
    recognitionRef.current = null;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      discardRecordingRef.current = true;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
    stopMediaStream();
    setIsListening(false);
  }, [stopMediaStream]);

  const startRecorderTranscription = useCallback(async () => {
    if (!canUseMediaRecorderFallback()) {
      setSpeechError(
        'Voice recording is unavailable in this browser. Please type your message.'
      );
      return;
    }

    setSpeechError(null);
    discardRecordingRef.current = false;
    audioChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recordStartedAtRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstart = () => {
        setIsListening(true);
      };

      recorder.onstop = async () => {
        setIsListening(false);
        stopMediaStream();
        const durationMs = Date.now() - recordStartedAtRef.current;
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        audioChunksRef.current = [];

        if (discardRecordingRef.current) return;
        if (durationMs < 400 || blob.size < 1800) {
          setSpeechError(
            'Recording was too short or silent. Hold or speak clearly before stopping.'
          );
          return;
        }

        setIsTranscribing(true);
        try {
          const result = await transcribeChatbotAudioApi({
            audioBlob: blob,
            language: speechLanguageToCode(language),
          });
          if (result.text.trim()) {
            onTranscriptRef.current(result.text.trim());
          } else {
            setSpeechError(
              'No speech could be recognized from the recording. Please try again.'
            );
          }
        } catch {
          setSpeechError(
            'Speech transcription could not complete right now. Telugu text input remains ready.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
    } catch (error) {
      stopMediaStream();
      setIsListening(false);
      const name = (error as { name?: string })?.name;
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setSpeechError(
          'Microphone permission was denied. Allow microphone access or type your message.'
        );
      } else {
        setSpeechError('Unable to access microphone for voice input.');
      }
    }
  }, [language, stopMediaStream]);

  const startListening = useCallback(() => {
    if (isTranscribing) return;
    setSpeechError(null);

    if (useServerFallback) {
      void startRecorderTranscription();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      void startRecorderTranscription();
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
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) {
        onTranscriptRef.current(transcript);
      } else {
        setSpeechError(
          'Could not hear speech clearly. Please try again or type your message.'
        );
      }
    };

    recognition.onerror = (event) => {
      const code = event.error ?? 'unknown';
      if (code === 'language-not-supported') {
        setUnsupportedLanguages((prev) => ({ ...prev, [language]: true }));
        setIsListening(false);
        if (hasRecorderFallback) {
          setSpeechError(
            `Browser speech recognition does not support ${language}. Click the mic again to record via HRIDAYA server transcription.`
          );
        } else {
          setSpeechError(
            `Browser voice input is unsupported for ${language}. Please type your message instead.`
          );
        }
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setSpeechError(
          'Microphone permission or browser speech service was denied. Allow mic access or type your message.'
        );
      } else if (code === 'no-speech') {
        setSpeechError('No speech was detected. Please try again.');
      } else if (code === 'network') {
        if (hasRecorderFallback) {
          setUnsupportedLanguages((prev) => ({ ...prev, [language]: true }));
          setSpeechError(
            'Browser speech service is unavailable. Click mic again to use HRIDAYA audio transcription fallback.'
          );
        } else {
          setSpeechError(
            'Speech recognition requires an active connection. You can type your message.'
          );
        }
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
  }, [
    hasRecorderFallback,
    isTranscribing,
    language,
    startRecorderTranscription,
    useServerFallback,
  ]);

  useEffect(() => {
    return () => {
      cancelListening();
    };
  }, [cancelListening]);

  const inputCapability = useMemo<VoiceInputCapability>(() => {
    const langLabel =
      language === 'te-IN' ? 'Telugu' : language === 'hi-IN' ? 'Hindi' : 'English';
    if (!isSupported) {
      return {
        mode: 'unavailable',
        available: false,
        label: `${langLabel} Voice Input: Unavailable`,
        detail: 'Neither Web Speech API nor audio recording is supported in this browser.',
      };
    }
    if (useServerFallback) {
      return {
        mode: 'server_fallback',
        available: true,
        label: `${langLabel} Voice Input: Audio Transcription`,
        detail:
          'Uses microphone recording + server Whisper transcription when browser speech recognition is unavailable.',
      };
    }
    return {
      mode: 'browser',
      available: true,
      label: `${langLabel} Voice Input: Ready`,
      detail: 'Browser speech recognition active for this language.',
    };
  }, [isSupported, language, useServerFallback]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    useServerFallback,
    inputCapability,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    startListening,
    stopListening,
    cancelListening,
  };
}
