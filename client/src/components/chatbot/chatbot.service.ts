import axios from 'axios';
import api from '../../services/api';
import type {
  ChatHistoryEntry,
  ChatbotApiResponse,
  ChatbotContextPayload,
  ChatbotLanguage,
} from './chatbot.types';

export const CHATBOT_UNAVAILABLE_FALLBACK =
  "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.";

export async function sendChatbotMessage(params: {
  message: string;
  language?: ChatbotLanguage;
  history: ChatHistoryEntry[];
  context?: ChatbotContextPayload;
}): Promise<ChatbotApiResponse & { frontendMs?: number }> {
  const startedAt = performance.now();
  const response = await api.post<{
    success: boolean;
    data: ChatbotApiResponse;
  }>('/chatbot/message', params, {
    timeout: 45000,
  });
  const frontendMs = Math.round(performance.now() - startedAt);
  return {
    ...response.data.data,
    frontendMs,
  };
}

export async function synthesizeChatbotAudio(params: {
  text: string;
  language: ChatbotLanguage;
  signal?: AbortSignal;
}): Promise<Blob> {
  const safeText = params.text.trim().slice(0, 1500);
  const response = await api.post<Blob>(
    '/chatbot/tts',
    {
      text: safeText,
      language: params.language,
    },
    {
      responseType: 'blob',
      timeout: 35000,
      signal: params.signal,
      headers: {
        Accept: 'audio/wav, audio/*;q=0.9',
      },
    }
  );

  const blob = response.data;
  if (!(blob instanceof Blob) || blob.size < 44) {
    throw new Error('Invalid or empty audio response received.');
  }

  const headerMime = String(response.headers?.['content-type'] ?? blob.type ?? '').toLowerCase();
  if (headerMime && (headerMime.includes('application/json') || headerMime.includes('text/html'))) {
    throw new Error('Unexpected non-audio response received from TTS endpoint.');
  }

  const riffSignature = await blob.slice(0, 4).text();
  if (riffSignature !== 'RIFF') {
    throw new Error('Invalid WAV audio header received.');
  }

  return blob.type && blob.type.includes('audio/')
    ? blob
    : new Blob([blob], { type: 'audio/wav' });
}

export function extractChatbotErrorMessage(error: unknown): {
  message: string;
  isUnauthorized: boolean;
} {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) {
      return {
        message: 'Your session expired. Please sign in again.',
        isUnauthorized: true,
      };
    }
    const serverMessage = (
      error.response?.data as { message?: string } | undefined
    )?.message;
    if (typeof serverMessage === 'string' && serverMessage.trim()) {
      return {
        message: serverMessage,
        isUnauthorized: false,
      };
    }
  }
  return {
    message: CHATBOT_UNAVAILABLE_FALLBACK,
    isUnauthorized: false,
  };
}
