export type MascotExpression =
  | 'IDLE'
  | 'WINK'
  | 'HAPPY'
  | 'LAUGHING'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'ERROR'
  | 'SLEEPING';

export type ChatbotAction =
  | 'ANSWER'
  | 'NONE'
  | 'NAVIGATE'
  | 'OPEN_NOTIFICATIONS'
  | 'FILL_FORM'
  | 'UPDATE_FIELD'
  | 'ASK_CLARIFICATION'
  | 'REVIEW_FORM'
  | 'FORM_READY'
  | 'REQUEST_SUBMIT'
  | 'CONFIRM_SUBMIT'
  | 'ADD_FORM_ITEM'
  | 'REMOVE_FORM_ITEM'
  | 'CANCEL_ACTION'
  | 'SHOW_HELP'
  | 'DRAFT_DESCRIPTION';

export type ChatbotLanguageCode = 'en' | 'te' | 'hi';

export type SpeechLanguage = 'en-IN' | 'te-IN' | 'hi-IN';

export const SPEECH_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: SpeechLanguage;
  label: string;
  shortLabel: string;
}> = [
  { code: 'en-IN', label: 'English (India)', shortLabel: 'EN' },
  { code: 'te-IN', label: 'Telugu (తెలుగు)', shortLabel: 'TE' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)', shortLabel: 'HI' },
] as const;

export interface DynamicOptionMeta {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface FormMetaPayload {
  dynamicOptions?: Record<string, DynamicOptionMeta[]>;
  flags?: Record<string, boolean | number | string>;
}

export interface ChatbotFieldUpdate {
  field: string;
  value: string | number | boolean | null;
}

export interface VoiceInputCapability {
  mode: 'browser' | 'server_fallback' | 'unavailable';
  available: boolean;
  label: string;
  detail: string;
}

export interface VoiceOutputCapability {
  available: boolean;
  loading: boolean;
  voiceName: string | null;
  label: string;
  detail: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  action?: ChatbotAction;
  route?: string | null;
  formId?: string | null;
  fieldUpdates?: ChatbotFieldUpdate[];
  missingFields?: string[];
  rejectedFields?: Array<{ field: string; reason: string }>;
  reviewSummary?: string[];
  pendingSubmissionConfirm?: {
    formId: string;
    fingerprint: string;
    status?: 'pending' | 'confirmed' | 'cancelled' | 'superseded';
  } | null;
  descriptionDraft?: { field: string; original: string; text: string } | null;
  descriptionDraftStatus?: 'accepted' | 'rejected' | 'superseded';
  language?: ChatbotLanguageCode;
  providerUsage?: {
    provider: 'local' | 'groq';
    promptTokens?: number;
    completionTokens?: number;
    model?: string;
    durationMs?: number;
  };
  isError?: boolean;
  errorRecovery?: {
    category: ChatbotErrorCategory;
    retry: boolean;
    refresh: boolean;
    signIn?: boolean;
    retryAfterSeconds?: number;
  };
  timestamp: string;
}

export interface ChatbotContextPayload {
  currentRoute?: string;
  activeFormId?: string | null;
  activeFormMounted?: boolean;
  conversationFormActive?: boolean;
  pendingSubmissionReview?: boolean;
  formValues?: Record<string, unknown>;
  formMeta?: FormMetaPayload;
  manuallyEditedFields?: string[];
  language?: ChatbotLanguageCode;
  descriptionDraft?: {
    formId: string;
    field: string;
    original: string;
    text: string;
  };
}

export type ChatbotErrorCategory =
  | 'network'
  | 'timeout'
  | 'backend_unavailable'
  | 'provider_failure'
  | 'provider_auth'
  | 'quota_exhausted'
  | 'context_too_large'
  | 'model_unavailable'
  | 'auth_expired'
  | 'rate_limit'
  | 'invalid_request'
  | 'validation'
  | 'unknown';

export interface ChatbotApiResponse {
  reply: string;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ChatbotFieldUpdate[];
  missingFields: string[];
  rejectedFields?: Array<{ field: string; reason: string }>;
  language?: ChatbotLanguageCode;
  reviewSummary?: string[];
  descriptionDraft?: { field: string; original: string; text: string } | null;
  providerUsage?: {
    provider: 'local' | 'groq';
    promptTokens?: number;
    completionTokens?: number;
    model?: string;
    durationMs?: number;
  };
}

export interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}
