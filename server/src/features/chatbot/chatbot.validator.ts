import { z } from 'zod';
import { UserRole } from '../../models/user.model';

export const CHATBOT_ALLOWED_ROLES: readonly UserRole[] = [
  'DONOR',
  'COMMUNITY_REPRESENTATIVE',
  'INSTITUTION_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
] as const;

export const CHATBOT_LANGUAGES = ['en', 'hi', 'te'] as const;
export type ChatbotLanguage = (typeof CHATBOT_LANGUAGES)[number];

export const CHATBOT_ACTIONS = [
  'ANSWER',
  'NONE',
  'NAVIGATE',
  'COLLECT_FORM',
  'CONFIRM_FILL',
  'CONFIRM_SWITCH',
  'FILL_FORM',
  'UPDATE_FIELD',
  'ASK_CLARIFICATION',
  'FORM_READY',
  'CANCEL_ACTION',
  'SHOW_HELP',
] as const;
export type ChatbotAction = (typeof CHATBOT_ACTIONS)[number];

export const DRAFT_MODES = ['GUIDED', 'AUTONOMOUS'] as const;
export type DraftMode = (typeof DRAFT_MODES)[number];

export const DRAFT_STATUSES = [
  'IDLE',
  'GUIDANCE_OFFERED',
  'COLLECTING',
  'READY_FOR_CONFIRMATION',
  'CONFIRMED_POPULATED',
  'FORM_READY',
  'SWITCH_CONFIRMATION',
  'RESET_CONFIRMATION',
] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

export const INTENT_CATEGORIES_LIST = [
  'GENERAL_QUERY',
  'NAVIGATION',
  'DONATION_GUIDANCE',
  'CREATE_DONATION',
  'FILL_FORM',
  'UPDATE_FORM',
  'KEEP_EXISTING_VALUE',
  'SUBMISSION_REQUEST',
  'FORM_CONFIRMATION',
  'FORM_CANCELLATION',
  'FORM_SUBMISSION_GUIDANCE',
  'HISTORY_QUERY',
  'DONATION_TRACKING',
  'OTHER_APPLICATION_ACTION',
] as const;
export type ChatbotIntentCategory = (typeof INTENT_CATEGORIES_LIST)[number];

export const CLIENT_ACTIONS = [
  'CONFIRM_FILL',
  'EDIT_DRAFT',
  'CANCEL_DRAFT',
  'CONFIRM_SWITCH',
  'KEEP_CURRENT_DRAFT',
  'AUTO_INIT_FORM',
  'CONFIRM_RESET_DRAFT',
] as const;
export type ClientChatAction = (typeof CLIENT_ACTIONS)[number];

export const MAX_CHAT_MESSAGE_LENGTH = 1000;
export const MAX_CHAT_HISTORY_ITEMS = 12;
export const MAX_TTS_TEXT_LENGTH = 1500;

export function normalizeLanguageCode(
  raw?: string | null
): ChatbotLanguage | undefined {
  if (!raw) return undefined;
  const lower = raw.trim().toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  if (lower === 'hi' || lower.startsWith('hi-')) return 'hi';
  if (lower === 'te' || lower.startsWith('te-')) return 'te';
  return undefined;
}

const CLEAR_ENGLISH_CUE_PATTERN =
  /\b(i|my|me|you|we|the|a|an|is|are|was|what|how|where|when|why|who|which|go|open|take|show|view|see|visit|navigate|find|explore|search|browse|track|check|want|need|donate|offer|create|make|fill|change|update|modify|set|keep|leave|submit|publish|finish|cancel|stop|help|please|thanks|thank|yes|yeah|no|nope|today|tomorrow|yesterday|available|prepared|address|history|profile|dashboard|donations?|offers?|requests?|needs?|food|form)\b/i;

export function detectLanguageFromText(
  text: string,
  preferred?: ChatbotLanguage
): ChatbotLanguage {
  const teluguMatches = text.match(/[\u0C00-\u0C7F]/g);
  const hindiMatches = text.match(/[\u0900-\u097F]/g);

  const teluguCount = teluguMatches?.length ?? 0;
  const hindiCount = hindiMatches?.length ?? 0;

  if (teluguCount > 0 && teluguCount >= hindiCount) {
    return 'te';
  }
  if (hindiCount > 0) {
    return 'hi';
  }

  // If the user explicitly switches back to English (e.g., after a Telugu/Hindi turn),
  // recognize clear English sentences instead of staying locked in `preferred`.
  const latinWords = text.match(/[A-Za-z]{2,}/g) ?? [];
  const hasEnglishCue = CLEAR_ENGLISH_CUE_PATTERN.test(text);
  if (
    latinWords.length >= 2 ||
    (latinWords.length === 1 && hasEnglishCue && !/^(am|pm|kg|ok)$/i.test(latinWords[0]))
  ) {
    return 'en';
  }

  if (preferred) {
    return preferred;
  }
  return 'en';
}

export const ROLE_ALLOWED_ROUTES: Record<
  'DONOR' | 'COMMUNITY_REPRESENTATIVE' | 'INSTITUTION_REPRESENTATIVE' | 'RESTAURANT_REPRESENTATIVE',
  readonly string[]
> = {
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

export const chatHistoryEntrySchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_LENGTH),
});

export const draftSessionSchema = z.object({
  formId: z.string().trim().max(80).nullable().default(null),
  sourceIntent: z.string().trim().max(80).nullable().optional(),
  mode: z.enum(DRAFT_MODES).default('GUIDED'),
  status: z.enum(DRAFT_STATUSES).default('IDLE'),
  pendingField: z.string().trim().max(80).nullable().optional(),
  missingFields: z.array(z.string().trim().max(80)).max(25).optional(),
  lastConfirmedField: z.string().trim().max(80).nullable().optional(),
  keptFields: z.array(z.string().trim().max(80)).max(25).optional(),
  uncertainFields: z.array(z.string().trim().max(80)).max(25).optional(),
  uncertainValues: z.record(z.string(), z.string()).optional(),
  collectedValues: z.record(z.string(), z.unknown()).default({}),
  pendingSwitchFormId: z.string().trim().max(80).nullable().optional(),
  pendingSwitchValues: z.record(z.string(), z.unknown()).optional(),
});

export type DraftSessionState = z.infer<typeof draftSessionSchema>;

export const chatbotContextSchema = z
  .object({
    currentRoute: z.string().trim().max(200).optional(),
    activeFormId: z.string().trim().max(80).nullable().optional(),
    formValues: z.record(z.string(), z.unknown()).optional(),
    manuallyEditedFields: z.array(z.string().trim().max(80)).max(30).optional(),
    preferredLanguage: z.string().trim().max(16).optional(),
    timezone: z.string().trim().max(80).optional(),
    clientRequestId: z.string().trim().max(80).optional(),
    speechConfidence: z.number().min(0).max(1).optional(),
    draftSession: draftSessionSchema.optional(),
    clientAction: z.enum(CLIENT_ACTIONS).optional(),
  })
  .optional();

export const postChatbotMessageSchema = z.object({
  message: z
    .string({ required_error: 'Message is required.' })
    .trim()
    .min(1, 'Please enter a message before sending.')
    .max(
      MAX_CHAT_MESSAGE_LENGTH,
      `Message cannot exceed ${MAX_CHAT_MESSAGE_LENGTH} characters.`
    ),
  language: z.string().trim().max(16).optional(),
  history: z
    .array(chatHistoryEntrySchema)
    .max(
      MAX_CHAT_HISTORY_ITEMS,
      `Conversation history cannot exceed ${MAX_CHAT_HISTORY_ITEMS} messages.`
    )
    .default([]),
  context: chatbotContextSchema,
});

export type PostChatbotMessageInput = z.infer<typeof postChatbotMessageSchema>;

export const fieldUpdateSchema = z.object({
  field: z.string().trim().min(1).max(80),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
});

export const rawModelResponseSchema = z
  .object({
    message: z.string().trim().min(1).max(2000).optional(),
    reply: z.string().trim().min(1).max(2000).optional(),
    language: z.string().trim().max(16).optional(),
    intent: z.string().trim().max(80).optional(),
    mode: z.enum(DRAFT_MODES).optional(),
    action: z.string().trim().max(40).optional().default('NONE'),
    route: z.string().trim().nullable().optional(),
    formId: z.string().trim().nullable().optional(),
    fieldUpdates: z.array(fieldUpdateSchema).max(20).optional().default([]),
    missingFields: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  })
  .refine((data) => Boolean(data.message || data.reply), {
    message: 'Response must include message or reply text.',
  });

export const postTtsSchema = z.object({
  text: z
    .string({ required_error: 'Text is required for speech synthesis.' })
    .trim()
    .min(1, 'Text cannot be empty.')
    .max(
      MAX_TTS_TEXT_LENGTH,
      `Text cannot exceed ${MAX_TTS_TEXT_LENGTH} characters.`
    ),
  language: z
    .string()
    .trim()
    .optional()
    .default('en')
    .transform((val, ctx) => {
      const normalized = normalizeLanguageCode(val);
      if (!normalized) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Unsupported language. Supported languages are en, hi, and te.',
        });
        return z.NEVER;
      }
      return normalized;
    }),
});

export type PostTtsInput = z.infer<typeof postTtsSchema>;

export function getAllowedRoutesForRole(role: UserRole): readonly string[] {
  if (role in ROLE_ALLOWED_ROUTES) {
    return ROLE_ALLOWED_ROUTES[role as keyof typeof ROLE_ALLOWED_ROUTES];
  }
  return [];
}
