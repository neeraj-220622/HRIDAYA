import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { synthesizeChatbotAudio } from './chatbot.service';
import {
  speechLangToChatbotLang,
  type ChatbotLanguage,
  type SpeechLanguage,
} from './chatbot.types';

export interface AudioPlaybackError {
  messageId: string;
  text: string;
  language: ChatbotLanguage;
  message: string;
}

export function useSpeechSynthesis(language: SpeechLanguage) {
  const isSupported = typeof window !== 'undefined' && typeof Audio !== 'undefined';

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<AudioPlaybackError | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const playbackWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);

  const clearPlaybackWatchdog = useCallback(() => {
    if (playbackWatchdogRef.current) {
      clearTimeout(playbackWatchdogRef.current);
      playbackWatchdogRef.current = null;
    }
  }, []);

  const releaseResources = useCallback(() => {
    clearPlaybackWatchdog();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (audioRef.current) {
      const audio = audioRef.current;
      audio.onplay = null;
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      audio.onabort = null;
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Ignore media element teardown errors
      }
      audioRef.current = null;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    setIsSpeaking(false);
    setIsLoadingAudio(false);
    setActiveMessageId(null);
  }, [clearPlaybackWatchdog]);

  const stopSpeaking = useCallback(() => {
    requestSeqRef.current += 1;
    releaseResources();
  }, [releaseResources]);

  const clearAudioError = useCallback(() => {
    setAudioError(null);
  }, []);

  const speak = useCallback(
    async (
      text: string,
      overrideLanguage?: ChatbotLanguage,
      messageId = 'latest'
    ) => {
      if (!isSupported || isMuted || !text.trim()) return;

      const seq = ++requestSeqRef.current;
      releaseResources();
      setAudioError(null);

      const resolvedLang =
        overrideLanguage ?? speechLangToChatbotLang(language);
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setActiveMessageId(messageId);
      setIsLoadingAudio(true);

      if (import.meta.env.DEV) {
        console.info('[Chatbot Diag][TTS]', {
          event: 'request_start',
          language: resolvedLang,
          textLength: text.length,
          messageId,
        });
      }

      try {
        const wavBlob = await synthesizeChatbotAudio({
          text,
          language: resolvedLang,
          signal: controller.signal,
        });

        if (seq !== requestSeqRef.current) {
          return;
        }
        if (controller.signal.aborted) {
          releaseResources();
          return;
        }

        if (import.meta.env.DEV) {
          console.info('[Chatbot Diag][TTS]', {
            event: 'wav_received',
            language: resolvedLang,
            blobSize: wavBlob.size,
            contentType: wavBlob.type,
            messageId,
          });
        }

        const url = URL.createObjectURL(wavBlob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        audio.preload = 'auto';
        audioRef.current = audio;

        const markPlaying = () => {
          if (seq !== requestSeqRef.current) return;
          clearPlaybackWatchdog();
          setIsLoadingAudio(false);
          setIsSpeaking(true);
        };

        audio.onplay = markPlaying;
        audio.onplaying = markPlaying;

        audio.onended = () => {
          if (seq !== requestSeqRef.current) return;
          if (import.meta.env.DEV) {
            console.info('[Chatbot Diag][TTS]', {
              event: 'playback_completed',
              language: resolvedLang,
              messageId,
            });
          }
          releaseResources();
        };

        audio.onerror = () => {
          if (seq !== requestSeqRef.current) return;
          if (import.meta.env.DEV) {
            console.warn('[Chatbot Diag][TTS]', {
              event: 'audio_element_error',
              language: resolvedLang,
              mediaErrorCode: audio.error?.code ?? null,
              messageId,
            });
          }
          releaseResources();
          setAudioError({
            messageId,
            text,
            language: resolvedLang,
            message: 'Unable to play audio response. You can retry listening.',
          });
        };

        audio.onabort = () => {
          if (seq !== requestSeqRef.current) return;
          releaseResources();
        };

        playbackWatchdogRef.current = setTimeout(() => {
          if (seq !== requestSeqRef.current) return;
          if (audio.paused && audio.currentTime === 0) {
            releaseResources();
            setAudioError({
              messageId,
              text,
              language: resolvedLang,
              message: 'Audio playback timed out. Click Retry to play.',
            });
          }
        }, 8000);

        await audio.play();
        if (seq === requestSeqRef.current && !audio.paused) {
          markPlaying();
        }
      } catch (error) {
        if (seq !== requestSeqRef.current) {
          return;
        }

        releaseResources();

        const wasCancelledByUser =
          controller.signal.aborted || axios.isCancel(error);
        if (wasCancelledByUser) {
          return;
        }

        if (import.meta.env.DEV) {
          console.warn('[Chatbot Diag][TTS]', {
            event: 'tts_failed',
            language: resolvedLang,
            error: error instanceof Error ? error.message : String(error),
            messageId,
          });
        }

        const isAutoplayBlocked =
          error instanceof DOMException && error.name === 'NotAllowedError';
        setAudioError({
          messageId,
          text,
          language: resolvedLang,
          message: isAutoplayBlocked
            ? 'Autoplay was blocked by your browser. Click Listen to play.'
            : 'Voice playback unavailable right now.',
        });
      }
    },
    [clearPlaybackWatchdog, isMuted, isSupported, language, releaseResources]
  );

  const retryAudio = useCallback(() => {
    if (!audioError) return;
    void speak(audioError.text, audioError.language, audioError.messageId);
  }, [audioError, speak]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
        setAudioError(null);
      }
      return next;
    });
  }, [stopSpeaking]);

  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      releaseResources();
    };
  }, [releaseResources]);

  return {
    isSupported,
    isSpeaking,
    isLoadingAudio,
    activeMessageId,
    audioError,
    isMuted,
    autoSpeak,
    setAutoSpeak,
    toggleMute,
    clearAudioError,
    retryAudio,
    speak,
    stopSpeaking,
  };
}
