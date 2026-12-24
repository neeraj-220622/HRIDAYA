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

export type ChatbotIntentCategory =
  | 'GENERAL_QUERY'
  | 'NAVIGATION'
  | 'DONATION_GUIDANCE'
  | 'CREATE_DONATION'
  | 'FILL_FORM'
  | 'UPDATE_FORM'
  | 'KEEP_EXISTING_VALUE'
  | 'SUBMISSION_REQUEST'
  | 'FORM_CONFIRMATION'
  | 'FORM_CANCELLATION'
  | 'FORM_SUBMISSION_GUIDANCE'
  | 'HISTORY_QUERY'
  | 'DONATION_TRACKING'
  | 'OTHER_APPLICATION_ACTION';

export type ChatbotAction =
  | 'ANSWER'
  | 'NONE'
  | 'NAVIGATE'
  | 'COLLECT_FORM'
  | 'CONFIRM_FILL'
  | 'CONFIRM_SWITCH'
  | 'FILL_FORM'
  | 'UPDATE_FIELD'
  | 'ASK_CLARIFICATION'
  | 'FORM_READY'
  | 'CANCEL_ACTION'
  | 'SHOW_HELP';

export type DraftMode = 'GUIDED' | 'AUTONOMOUS';

export type DraftStatus =
  | 'IDLE'
  | 'GUIDANCE_OFFERED'
  | 'COLLECTING'
  | 'READY_FOR_CONFIRMATION'
  | 'CONFIRMED_POPULATED'
  | 'FORM_READY'
  | 'SWITCH_CONFIRMATION'
  | 'RESET_CONFIRMATION';

export const ROLE_ALLOWED_ROUTES: Record<string, readonly string[]> = {
  DONOR: [
    '/donor',
    '/donor?action=donate',
    '/donor?action=occasion',
    '/donor?tab=explore',
    '/donor?tab=community',
    '/donor?tab=giving',
    '/donor?tab=profile',
    '/donor/onboarding',
  ],
  COMMUNITY_REPRESENTATIVE: [
    '/donor',
    '/donor?action=donate',
    '/donor?tab=explore',
    '/donor?tab=community',
    '/donor?tab=giving',
    '/donor?tab=profile',
  ],
  INSTITUTION_REPRESENTATIVE: [
    '/institution/dashboard',
    '/institution/requests',
    '/institution/requests/new',
    '/institution/donations',
    '/institution/offers',
    '/institution/history',
    '/institution/profile',
    '/institution/pending',
  ],
  RESTAURANT_REPRESENTATIVE: [
    '/restaurant',
    '/restaurant/explore',
    '/restaurant/search',
    '/restaurant/offers/new',
    '/restaurant/donations',
    '/restaurant/history',
    '/restaurant/updates',
    '/restaurant/profile',
    '/restaurant/status',
  ],
};

export function isRouteAllowedForRole(
  route: string | null | undefined,
  role: string | undefined
): route is string {
  if (!route || !role || !route.startsWith('/')) return false;
  const allowed = ROLE_ALLOWED_ROUTES[role];
  return Array.isArray(allowed) && allowed.includes(route);
}

export type ClientChatAction =
  | 'CONFIRM_FILL'
  | 'EDIT_DRAFT'
  | 'CANCEL_DRAFT'
  | 'CONFIRM_SWITCH'
  | 'KEEP_CURRENT_DRAFT'
  | 'AUTO_INIT_FORM'
  | 'CONFIRM_RESET_DRAFT';

export type ChatbotLanguage = 'en' | 'hi' | 'te';

export type SpeechLanguage = 'en-IN' | 'te-IN' | 'hi-IN';

export const SPEECH_LANGUAGE_OPTIONS: ReadonlyArray<{
  code: SpeechLanguage;
  shortCode: ChatbotLanguage;
  label: string;
  shortLabel: string;
}> = [
  { code: 'en-IN', shortCode: 'en', label: 'English (India)', shortLabel: 'EN' },
  { code: 'te-IN', shortCode: 'te', label: 'Telugu (తెలుగు)', shortLabel: 'TE' },
  { code: 'hi-IN', shortCode: 'hi', label: 'Hindi (हिन्दी)', shortLabel: 'HI' },
] as const;

export function speechLangToChatbotLang(lang: SpeechLanguage): ChatbotLanguage {
  if (lang === 'te-IN') return 'te';
  if (lang === 'hi-IN') return 'hi';
  return 'en';
}

export function chatbotLangToSpeechLang(lang: ChatbotLanguage): SpeechLanguage {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

export interface ChatbotFieldUpdate {
  field: string;
  value: string | number | boolean | null;
}

export interface DraftSessionState {
  formId: string | null;
  sourceIntent?: string | null;
  mode: DraftMode;
  status: DraftStatus;
  pendingField?: string | null;
  missingFields?: string[];
  lastConfirmedField?: string | null;
  keptFields?: string[];
  uncertainFields?: string[];
  uncertainValues?: Record<string, string>;
  collectedValues: Record<string, unknown>;
  pendingSwitchFormId?: string | null;
  pendingSwitchValues?: Record<string, unknown>;
}

export interface DraftSummaryItem {
  field: string;
  label: string;
  value: string;
}

export interface ChatbotTimings {
  backendProcessMs: number;
  ollamaMs?: number;
  groqMs?: number;
  totalMs: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language?: ChatbotLanguage;
  intent?: string;
  intentCategory?: ChatbotIntentCategory;
  action?: ChatbotAction;
  route?: string | null;
  formId?: string | null;
  fieldUpdates?: ChatbotFieldUpdate[];
  missingFields?: string[];
  draftSummary?: DraftSummaryItem[];
  populateConfirmed?: boolean;
  populationVerified?: boolean;
  populationPending?: boolean;
  populationFailed?: boolean;
  appliedFields?: string[];
  patchErrorMessage?: string;
  actionResolved?: boolean;
  isError?: boolean;
  retryPrompt?: string;
  retryClientRequestId?: string;
  timestamp: string;
}

export interface ChatbotContextPayload {
  currentRoute?: string;
  activeFormId?: string | null;
  formValues?: Record<string, unknown>;
  manuallyEditedFields?: string[];
  preferredLanguage?: ChatbotLanguage;
  timezone?: string;
  clientRequestId?: string;
  speechConfidence?: number;
  draftSession?: DraftSessionState;
  clientAction?: ClientChatAction;
}

export interface ChatbotApiResponse {
  message: string;
  reply: string;
  language: ChatbotLanguage;
  intent: string;
  intentCategory?: ChatbotIntentCategory;
  mode: DraftMode;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ChatbotFieldUpdate[];
  missingFields: string[];
  rejectedFields?: Array<{ field: string; reason: string }>;
  populateConfirmed: boolean;
  draftSession: DraftSessionState;
  draftSummary: DraftSummaryItem[];
  provider?: 'ollama' | 'groq' | 'deterministic';
  timings?: ChatbotTimings;
}

export interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  content: string;
}
