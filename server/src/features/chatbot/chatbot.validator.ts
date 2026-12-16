import { z } from 'zod';
import { UserRole } from '../../models/user.model';
import { chatbotLanguageSchema } from './chatbot.language';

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
  'OPEN_NOTIFICATIONS',
  'FILL_FORM',
  'UPDATE_FIELD',
  'ASK_CLARIFICATION',
  'REVIEW_FORM',
  'FORM_READY',
  'REQUEST_SUBMIT',
  'CONFIRM_SUBMIT',
  'ADD_FORM_ITEM',
  'REMOVE_FORM_ITEM',
  'CANCEL_ACTION',
  'SHOW_HELP',
  'DRAFT_DESCRIPTION',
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
    '/donor?tab=explore&view=nearby',
    '/donor?tab=community',
    '/donor?tab=giving',
    '/donor?tab=profile',
    '/donor?tab=profile&panel=preferences',
    '/donor?tab=profile&panel=help',
    '/verification-partner',
    '/donor/onboarding',
  ],
  COMMUNITY_REPRESENTATIVE: [
    '/donor',
    '/donor?action=donate',
    '/donor?tab=explore',
    '/donor?tab=explore&view=nearby',
    '/donor?tab=community',
    '/donor?tab=giving',
    '/donor?tab=profile',
    '/donor?tab=profile&panel=preferences',
    '/donor?tab=profile&panel=help',
    '/verification-partner',
  ],
  INSTITUTION_REPRESENTATIVE: [
    '/institution/dashboard',
    '/institution/requests',
    '/institution/requests/new',
    '/institution/donations',
    '/institution/offers',
    '/institution/history',
    '/institution/profile',
    '/institution/profile?section=preferences',
    '/institution/profile?section=support',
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
    '/restaurant/profile?section=help',
    '/restaurant/status',
  ],
};

export const chatHistoryEntrySchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(MAX_CHAT_MESSAGE_LENGTH),
});

const dynamicOptionEntrySchema = z.object({
  value: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(200),
  disabled: z.boolean().optional(),
});

export const formMetaSchema = z
  .object({
    dynamicOptions: z
      .record(
        z.string().trim().min(1).max(60),
        z.array(dynamicOptionEntrySchema).max(60)
      )
      .optional(),
    flags: z
      .record(
        z.string().trim().min(1).max(60),
        z.union([z.boolean(), z.number().finite(), z.string().max(120)])
      )
      .optional(),
  })
  .optional();

export const chatbotContextSchema = z
  .object({
    currentRoute: z.string().trim().max(200).optional(),
    activeFormId: z.string().trim().max(80).nullable().optional(),
    activeFormMounted: z.boolean().optional(),
    conversationFormActive: z.boolean().optional(),
    pendingSubmissionReview: z.boolean().optional(),
    formValues: z
      .record(
        z.string().trim().min(1).max(80),
        z.union([
          z.string().max(1000),
          z.number().finite(),
          z.boolean(),
          z.null(),
        ])
      )
      .refine((values) => Object.keys(values).length <= 30, 'Too many form values.')
      .optional(),
    formMeta: formMetaSchema,
    manuallyEditedFields: z.array(z.string().trim().max(80)).max(40).optional(),
    descriptionDraft: z
      .object({
        formId: z.string().trim().min(1).max(80),
        field: z.string().trim().min(1).max(80),
        original: z.string().max(1500),
        text: z.string().max(1500),
      })
      .optional(),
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
  language: chatbotLanguageSchema.optional(),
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
  descriptionDraft: z
    .object({
      field: z.string().trim().min(1).max(80),
      text: z.string().trim().min(1).max(700),
    })
    .nullable()
    .optional(),
});

export function getAllowedRoutesForRole(role: UserRole): readonly string[] {
  if (role in ROLE_ALLOWED_ROUTES) {
    return ROLE_ALLOWED_ROUTES[role as keyof typeof ROLE_ALLOWED_ROUTES];
  }
  return [];
}
