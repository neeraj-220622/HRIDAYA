import axios from 'axios';
import type { ChatbotErrorCategory } from './chatbot.types';

export interface ChatbotErrorInfo {
  message: string;
  category: ChatbotErrorCategory;
  canRetry: boolean;
  canRefresh: boolean;
  requiresSignIn: boolean;
  retryAfterSeconds?: number;
}

export function extractChatbotErrorMessage(error: unknown): ChatbotErrorInfo {
  if (!axios.isAxiosError(error)) {
    return {
      message:
        "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.",
      category: 'unknown',
      canRetry: true,
      canRefresh: true,
      requiresSignIn: false,
    };
  }

  const status = error.response?.status;
  const payload = error.response?.data as
    | {
        code?: string;
        message?: string;
        diagnostics?: {
          category?: string;
          retryAfterSeconds?: number;
        };
      }
    | undefined;
  const code = payload?.code;
  const retryAfterSeconds = payload?.diagnostics?.retryAfterSeconds;

  if (status === 401) {
    return {
      message: 'Your session expired. Sign in again to continue.',
      category: 'auth_expired',
      canRetry: false,
      canRefresh: false,
      requiresSignIn: true,
    };
  }
  if (code === 'CHATBOT_QUOTA_EXHAUSTED') {
    return {
      message:
        'The AI service quota is temporarily unavailable. Local navigation, language commands, and form controls still work.',
      category: 'quota_exhausted',
      canRetry: false,
      canRefresh: false,
      requiresSignIn: false,
      retryAfterSeconds,
    };
  }
  if (
    status === 429 ||
    code === 'CHATBOT_RATE_LIMITED' ||
    code === 'CHATBOT_PROVIDER_RATE_LIMIT'
  ) {
    const waitHint = retryAfterSeconds
      ? ` Wait about ${retryAfterSeconds} seconds, then retry.`
      : ' Wait a moment, then retry.';
    return {
      message: `The assistant is temporarily rate-limited.${waitHint} Local navigation and form controls still work.`,
      category: 'rate_limit',
      canRetry: true,
      canRefresh: false,
      requiresSignIn: false,
      retryAfterSeconds,
    };
  }
  if (code === 'CHATBOT_PROVIDER_AUTH') {
    return {
      message:
        'The AI provider authentication could not be verified on the server. Local navigation and form controls remain active.',
      category: 'provider_auth',
      canRetry: false,
      canRefresh: true,
      requiresSignIn: false,
    };
  }
  if (code === 'CHATBOT_CONTEXT_TOO_LARGE') {
    return {
      message:
        'The conversation context was too large for the AI model. Clear the chat history or send a shorter prompt.',
      category: 'context_too_large',
      canRetry: false,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  if (code === 'CHATBOT_MODEL_UNAVAILABLE') {
    return {
      message:
        'The configured AI model is temporarily unavailable. Local navigation and form controls remain available.',
      category: 'model_unavailable',
      canRetry: true,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  if (
    status === 400 ||
    code === 'CHATBOT_INVALID_FORM' ||
    code === 'CHATBOT_INVALID_CONTEXT' ||
    code === 'CHATBOT_PROVIDER_INVALID_REQUEST'
  ) {
    return {
      message:
        'I could not use that request. Check the form details and try again.',
      category: 'validation',
      canRetry: false,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    status === 408 ||
    status === 504 ||
    code === 'CHATBOT_TIMEOUT'
  ) {
    return {
      message: 'The assistant request timed out. You can retry it.',
      category: 'timeout',
      canRetry: true,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  if (!error.response) {
    return {
      message:
        'Unable to connect right now. Check your internet connection and try again.',
      category: 'network',
      canRetry: true,
      canRefresh: true,
      requiresSignIn: false,
    };
  }
  if (
    code === 'CHATBOT_PROVIDER_FAILURE' ||
    code === 'CHATBOT_INVALID_RESPONSE' ||
    code === 'CHATBOT_NETWORK_FAILURE'
  ) {
    return {
      message: 'The assistant could not process that request right now.',
      category: 'provider_failure',
      canRetry: true,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  if (typeof status === 'number' && status >= 500) {
    return {
      message: 'The HRIDAYA service is temporarily unavailable.',
      category: 'backend_unavailable',
      canRetry: true,
      canRefresh: true,
      requiresSignIn: false,
    };
  }
  if (status === 403) {
    return {
      message: 'This request is not available for your account.',
      category: 'invalid_request',
      canRetry: false,
      canRefresh: false,
      requiresSignIn: false,
    };
  }
  return {
    message: 'Something went wrong while contacting the assistant.',
    category: 'unknown',
    canRetry: true,
    canRefresh: true,
    requiresSignIn: false,
  };
}
