import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { UserRole } from '../../models/user.model';
import {
  computeMissingRequiredFields,
  getFormDefinitionForRole,
  getFormsForRole,
  ValidatedFieldUpdate,
  validateProposedFieldUpdates,
} from './chatbot.formRegistry';
import {
  ChatbotAction,
  getAllowedRoutesForRole,
  PostChatbotMessageInput,
  rawModelResponseSchema,
} from './chatbot.validator';

export interface ChatbotReplyData {
  reply: string;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ValidatedFieldUpdate[];
  missingFields: string[];
  rejectedFields: Array<{ field: string; reason: string }>;
}

const GROQ_CHAT_COMPLETIONS_URL =
  'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;

const FALLBACK_UNAVAILABLE_MESSAGE =
  "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.";

const ROLE_GUIDANCE: Record<string, string> = {
  DONOR:
    'Authenticated DONOR. Routes: /donor (home), /donor?action=donate (open donation form), /donor?tab=explore (browse verified institution needs & Celebrate with Purpose), /donor?tab=community (community drives), /donor?tab=giving (track my donations), /donor?tab=profile (my profile), /donor/onboarding.',
  COMMUNITY_REPRESENTATIVE:
    'Authenticated COMMUNITY_REPRESENTATIVE. Routes: /donor (home), /donor?action=donate (open donation form), /donor?tab=explore (browse verified institution needs), /donor?tab=community (community drives), /donor?tab=giving (track donations), /donor?tab=profile.',
  INSTITUTION_REPRESENTATIVE:
    'Authenticated INSTITUTION_REPRESENTATIVE. Routes: /institution/dashboard, /institution/requests, /institution/requests/new (create a new need/requirement), /institution/donations (incoming donor contributions), /institution/offers (restaurant food offers), /institution/history, /institution/profile, /institution/pending.',
  RESTAURANT_REPRESENTATIVE:
    'Authenticated RESTAURANT_REPRESENTATIVE. Routes: /restaurant, /restaurant/explore, /restaurant/search, /restaurant/offers/new (publish surplus food offer), /restaurant/donations, /restaurant/history, /restaurant/updates, /restaurant/profile, /restaurant/status.',
};

const userRequestTimestamps = new Map<string, number[]>();

export function resetChatbotRateLimiter(): void {
  userRequestTimestamps.clear();
}

export function enforceChatbotRateLimit(
  userId: string,
  nowMs = Date.now(),
  maxRequests = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS
): void {
  const existing = userRequestTimestamps.get(userId) ?? [];
  const recent = existing.filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= maxRequests) {
    userRequestTimestamps.set(userId, recent);
    throw new AppError(
      'You are sending messages too quickly. Please wait a moment before trying again.',
      429,
      'CHATBOT_RATE_LIMITED'
    );
  }
  recent.push(nowMs);
  userRequestTimestamps.set(userId, recent);
}

function formatFormsMetadataForPrompt(role: UserRole): string {
  const forms = getFormsForRole(role);
  if (forms.length === 0) return 'No autofill forms available for this role.';

  return forms
    .map((form) => {
      const fieldsText = form.fields
        .map((f) => {
          const req = f.required
            ? 'REQUIRED'
            : f.requiredWhen
              ? `REQUIRED_WHEN(${f.requiredWhen.field} in [${f.requiredWhen.inValues.join(',')}])`
              : 'OPTIONAL';
          const opts = f.options ? ` options=[${f.options.join(', ')}]` : '';
          return `  - ${f.id} (${f.label}, ${f.type}, ${req}${opts})`;
        })
        .join('\n');
      return `Form "${form.formId}" (${form.title}, route: ${form.route}):\n${fieldsText}`;
    })
    .join('\n\n');
}

function buildSystemInstruction(
  role: UserRole,
  context?: PostChatbotMessageInput['context']
): string {
  const allowedRoutes = getAllowedRoutesForRole(role);
  const roleContext =
    ROLE_GUIDANCE[role] ??
    'The user is an authenticated HRIDAYA user. Provide general platform navigation help.';
  const formsMetadata = formatFormsMetadataForPrompt(role);

  const activeFormDef = getFormDefinitionForRole(context?.activeFormId, role);
  const currentValues = context?.formValues ?? {};
  const missingNow = activeFormDef
    ? computeMissingRequiredFields(activeFormDef, currentValues)
    : [];

  const contextSection = [
    `Current route: ${context?.currentRoute ?? 'unknown'}`,
    `Active formId: ${activeFormDef ? activeFormDef.formId : 'none'}`,
    activeFormDef
      ? `Current form values: ${JSON.stringify(currentValues)}`
      : null,
    activeFormDef && context?.manuallyEditedFields?.length
      ? `Manually edited fields (do NOT overwrite unless user explicitly asks to change them): ${context.manuallyEditedFields.join(', ')}`
      : null,
    activeFormDef
      ? `Currently missing required fields: ${missingNow.length > 0 ? missingNow.join(', ') : 'NONE (all required fields filled)'}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'You are the HRIDAYA AI Assistant.',
    '',
    'HRIDAYA is a needs-driven donation and resource coordination platform connecting donors, community groups, restaurants, verified orphanages and verified old-age homes.',
    '',
    'Your job is to help authenticated users navigate HRIDAYA, fill forms conversationally, ask for missing required fields, and update specific fields on request.',
    '',
    `Current user role: ${role}`,
    `Role context: ${roleContext}`,
    `Approved routes for this role: ${allowedRoutes.join(', ') || 'None'}`,
    '',
    'Supported Forms Registry:',
    formsMetadata,
    '',
    'Live Session Context:',
    contextSection,
    '',
    'Rules:',
    '1. Respond in the language used by the user (English, Telugu, or Hindi).',
    '2. Use simple, friendly, concise language.',
    '3. Only suggest approved routes and forms allowed for this role. If the user asks for an admin, field-officer, or unauthorized feature, politely explain they do not have access and use action="ANSWER".',
    '4. When the user wants to open a page (e.g. "show my donations", "open create need"), set action="NAVIGATE" and route to the exact approved route.',
    '5. When the user describes something to submit (e.g. "donate 20 kg of rice"), set action="FILL_FORM", formId to the matching form, route to that form route, and fieldUpdates to ONLY the fields clearly stated by the user. Never invent values or arbitrary defaults for missing required fields.',
    '6. When the user asks to change/modify/remove a previously filled field (e.g. "change quantity to 25 kg"), set action="UPDATE_FIELD", formId to the active form, and fieldUpdates to ONLY the modified field(s). Preserve all other fields.',
    '7. If a modification request is ambiguous (e.g. "change it"), set action="ASK_CLARIFICATION" and ask which field they want to change.',
    '8. If the user asks to cancel autofill ("cancel", "cancel this form"), set action="CANCEL_ACTION" and fieldUpdates=[].',
    '9. NEVER claim a donation, food offer, or need has been submitted/saved. The user must click Submit themselves. If all required fields are filled, set action="FORM_READY" (or "FILL_FORM") and tell the user the form is ready for review.',
    '10. If a value is invalid (e.g. negative quantity), explain why and do not include it in fieldUpdates.',
    '',
    'Return ONLY a valid JSON object with this exact shape:',
    '{"reply": "<concise helpful answer>", "action": "ANSWER" | "NONE" | "NAVIGATE" | "FILL_FORM" | "UPDATE_FIELD" | "ASK_CLARIFICATION" | "FORM_READY" | "CANCEL_ACTION" | "SHOW_HELP", "route": "<approved route or null>", "formId": "<formId or null>", "fieldUpdates": [{"field": "<fieldId>", "value": "<string|number|boolean|null>"}], "missingFields": ["<fieldId>"]}',
  ].join('\n');
}

export function sanitizeAndValidateModelOutput(
  rawText: string,
  role: UserRole,
  context?: PostChatbotMessageInput['context']
): ChatbotReplyData {
  const cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidateJson = (fenceMatch ? fenceMatch[1] : cleaned).trim();

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(candidateJson);
  } catch {
    throw new AppError(
      FALLBACK_UNAVAILABLE_MESSAGE,
      502,
      'CHATBOT_INVALID_RESPONSE'
    );
  }

  const validated = rawModelResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError(
      FALLBACK_UNAVAILABLE_MESSAGE,
      502,
      'CHATBOT_INVALID_RESPONSE'
    );
  }

  const allowedRoutes = getAllowedRoutesForRole(role);
  const requestedRoute = validated.data.route?.trim() || null;
  const isRouteAllowed =
    requestedRoute !== null && allowedRoutes.includes(requestedRoute);

  const effectiveFormId =
    validated.data.formId?.trim() || context?.activeFormId || null;
  const formDef = getFormDefinitionForRole(effectiveFormId, role);

  let fieldUpdates: ValidatedFieldUpdate[] = [];
  let rejectedFields: Array<{ field: string; reason: string }> = [];
  let missingFields: string[] = [];

  if (formDef && validated.data.action !== 'CANCEL_ACTION') {
    const validation = validateProposedFieldUpdates({
      formDef,
      updates: validated.data.fieldUpdates ?? [],
      manuallyEditedFields: context?.manuallyEditedFields,
      allowOverwriteManual: validated.data.action === 'UPDATE_FIELD',
    });
    fieldUpdates = validation.accepted;
    rejectedFields = validation.rejected;

    const mergedValues: Record<string, unknown> = {
      ...(context?.formValues ?? {}),
    };
    for (const upd of fieldUpdates) {
      mergedValues[upd.field] = upd.value;
    }
    missingFields = computeMissingRequiredFields(formDef, mergedValues);
  }

  let finalAction: ChatbotAction = validated.data.action;
  let finalRoute: string | null = isRouteAllowed ? requestedRoute : null;

  if (finalAction === 'NAVIGATE' && !finalRoute) {
    finalAction = 'NONE';
  }

  if (
    (finalAction === 'FILL_FORM' || finalAction === 'UPDATE_FIELD') &&
    !formDef
  ) {
    finalAction = finalRoute ? 'NAVIGATE' : 'ANSWER';
    fieldUpdates = [];
    missingFields = [];
  }

  if (finalAction === 'FILL_FORM' && !finalRoute && formDef) {
    finalRoute = formDef.route;
  }

  return {
    reply: validated.data.reply,
    action: finalAction,
    route: finalRoute,
    formId: formDef ? formDef.formId : null,
    fieldUpdates,
    missingFields,
    rejectedFields,
  };
}

async function requestGroqCompletion(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  timeoutMs: number;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.GROQ_API_KEY;
  const model =
    process.env.GROQ_MODEL?.trim() || env.GROQ_MODEL || 'qwen/qwen3-32b';

  if (!apiKey) {
    throw new AppError(
      FALLBACK_UNAVAILABLE_MESSAGE,
      503,
      'CHATBOT_UNAVAILABLE'
    );
  }

  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs);

    try {
      const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: params.messages,
          temperature: 0.25,
          max_tokens: 700,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status >= 500 && attempt < maxAttempts) {
          lastError = new Error(`Groq HTTP ${response.status}`);
          continue;
        }
        throw new AppError(
          FALLBACK_UNAVAILABLE_MESSAGE,
          503,
          'CHATBOT_UNAVAILABLE'
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        throw new AppError(
          FALLBACK_UNAVAILABLE_MESSAGE,
          502,
          'CHATBOT_INVALID_RESPONSE'
        );
      }
      return content;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      lastError = error;
      const isAbort =
        error instanceof Error &&
        (error.name === 'AbortError' || /abort/i.test(error.message));
      if (isAbort || attempt >= maxAttempts) {
        throw new AppError(
          FALLBACK_UNAVAILABLE_MESSAGE,
          isAbort ? 504 : 503,
          isAbort ? 'CHATBOT_TIMEOUT' : 'CHATBOT_UNAVAILABLE'
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }

  void lastError;
  throw new AppError(
    FALLBACK_UNAVAILABLE_MESSAGE,
    503,
    'CHATBOT_UNAVAILABLE'
  );
}

export async function generateChatbotReply(params: {
  userId: string;
  role: UserRole;
  input: PostChatbotMessageInput;
  timeoutMs?: number;
}): Promise<ChatbotReplyData> {
  enforceChatbotRateLimit(params.userId);

  const systemInstruction = buildSystemInstruction(
    params.role,
    params.input.context
  );
  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }> = [
    { role: 'system', content: systemInstruction },
    ...params.input.history.map((entry) => ({
      role: entry.role,
      content: entry.content,
    })),
    { role: 'user', content: params.input.message },
  ];

  const rawContent = await requestGroqCompletion({
    messages,
    timeoutMs: params.timeoutMs ?? DEFAULT_GROQ_TIMEOUT_MS,
  });

  return sanitizeAndValidateModelOutput(
    rawContent,
    params.role,
    params.input.context
  );
}
