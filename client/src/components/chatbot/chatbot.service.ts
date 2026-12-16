import api from '../../services/api';
import type {
  ChatHistoryEntry,
  ChatbotApiResponse,
  ChatbotContextPayload,
  ChatbotLanguageCode,
} from './chatbot.types';

export const CHATBOT_UNAVAILABLE_FALLBACK =
  "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.";

export async function sendChatbotMessage(params: {
  message: string;
  history: ChatHistoryEntry[];
  language?: ChatbotLanguageCode;
  context?: ChatbotContextPayload;
}): Promise<ChatbotApiResponse> {
  const response = await api.post<{
    success: boolean;
    data: ChatbotApiResponse;
  }>('/chatbot/message', params, { timeout: 20000 });
  return response.data.data;
}

export async function transcribeChatbotAudioApi(params: {
  audioBlob: Blob;
  language: ChatbotLanguageCode;
}): Promise<{ text: string; language: ChatbotLanguageCode; model: string }> {
  const form = new FormData();
  const ext = params.audioBlob.type.includes('ogg')
    ? 'ogg'
    : params.audioBlob.type.includes('wav')
      ? 'wav'
      : 'webm';
  form.append('audio', params.audioBlob, `voice-input.${ext}`);
  form.append('language', params.language);

  const response = await api.post<{
    success: boolean;
    data: { text: string; language: ChatbotLanguageCode; model: string };
  }>('/chatbot/transcribe', form, {
    timeout: 25000,
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.data;
}

export { extractChatbotErrorMessage } from './chatbot.errors';

export async function refreshChatbotAvailability(): Promise<void> {
  await api.get('/health', { timeout: 5000 });
}
