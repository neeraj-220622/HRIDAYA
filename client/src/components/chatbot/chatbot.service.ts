import axios from 'axios';
import api from '../../services/api';
import type {
  ChatHistoryEntry,
  ChatbotApiResponse,
  ChatbotContextPayload,
} from './chatbot.types';

export const CHATBOT_UNAVAILABLE_FALLBACK =
  "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.";

export async function sendChatbotMessage(params: {
  message: string;
  history: ChatHistoryEntry[];
  context?: ChatbotContextPayload;
}): Promise<ChatbotApiResponse> {
  const response = await api.post<{
    success: boolean;
    data: ChatbotApiResponse;
  }>('/chatbot/message', params, {
    timeout: 20000,
  });
  return response.data.data;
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
