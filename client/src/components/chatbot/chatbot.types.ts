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
  | 'FILL_FORM'
  | 'UPDATE_FIELD'
  | 'ASK_CLARIFICATION'
  | 'FORM_READY'
  | 'CANCEL_ACTION'
  | 'SHOW_HELP';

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

export interface ChatbotFieldUpdate {
  field: string;
  value: string | number | boolean | null;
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
  isError?: boolean;
  timestamp: string;
}

export interface ChatbotContextPayload {
  currentRoute?: string;
  activeFormId?: string | null;
  formValues?: Record<string, unknown>;
  manuallyEditedFields?: string[];
}

export interface ChatbotApiResponse {
  reply: string;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ChatbotFieldUpdate[];
  missingFields: string[];
  rejectedFields?: Array<{ field: string; reason: string }>;
}

export interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}
