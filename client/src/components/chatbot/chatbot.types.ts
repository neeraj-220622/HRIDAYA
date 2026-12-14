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

export type ChatbotAction = 'NONE' | 'NAVIGATE' | 'SHOW_HELP';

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

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  action?: ChatbotAction;
  route?: string | null;
  isError?: boolean;
  timestamp: string;
}

export interface ChatbotApiResponse {
  reply: string;
  action: ChatbotAction;
  route: string | null;
}

export interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}
