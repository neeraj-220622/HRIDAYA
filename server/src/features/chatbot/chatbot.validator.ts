import { z } from 'zod';
import { UserRole } from '../../models/user.model';

export const CHATBOT_ALLOWED_ROLES: readonly UserRole[] = [
  'DONOR',
  'COMMUNITY_REPRESENTATIVE',
  'INSTITUTION_REPRESENTATIVE',
  'RESTAURANT_REPRESENTATIVE',
] as const;

export const CHATBOT_ACTIONS = [
  'ANSWER',
  'NONE',
  'NAVIGATE',
  'FILL_FORM',
  'UPDATE_FIELD',
  'ASK_CLARIFICATION',
  'FORM_READY',
  'CANCEL_ACTION',
  'SHOW_HELP',
] as const;
export type ChatbotAction = (typeof CHATBOT_ACTIONS)[number];

export const MAX_CHAT_MESSAGE_LENGTH = 1000;
export const MAX_CHAT_HISTORY_ITEMS = 12;

export const ROLE_ALLOWED_ROUTES: Record<
  'DONOR' | 'COMMUNITY_REPRESENTATIVE' | 'INSTITUTION_REPRESENTATIVE' | 'RESTAURANT_REPRESENTATIVE',
  readonly string[]
> = {
  DONOR: [
    '/donor',
    '/donor?action=donate',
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

export const chatbotContextSchema = z
  .object({
    currentRoute: z.string().trim().max(200).optional(),
    activeFormId: z.string().trim().max(80).nullable().optional(),
    formValues: z.record(z.string(), z.unknown()).optional(),
    manuallyEditedFields: z.array(z.string().trim().max(80)).max(30).optional(),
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

export const rawModelResponseSchema = z.object({
  reply: z.string().trim().min(1).max(2000),
  action: z.enum(CHATBOT_ACTIONS).default('NONE'),
  route: z.string().trim().nullable().optional(),
  formId: z.string().trim().nullable().optional(),
  fieldUpdates: z.array(fieldUpdateSchema).max(20).optional().default([]),
  missingFields: z.array(z.string().trim().min(1)).max(20).optional().default([]),
});

export function getAllowedRoutesForRole(role: UserRole): readonly string[] {
  if (role in ROLE_ALLOWED_ROUTES) {
    return ROLE_ALLOWED_ROUTES[role as keyof typeof ROLE_ALLOWED_ROUTES];
  }
  return [];
}
