import { randomUUID } from 'node:crypto';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { UserRole } from '../../models/user.model';
import {
  computeMissingRequiredFields,
  formatFieldDisplayValue,
  FormDefinition,
  FormMetaPayload,
  getDescriptionField,
  getFormDefinitionForRole,
  getFormsForRole,
  isFieldActive,
  ValidatedFieldUpdate,
  validateProposedFieldUpdates,
} from './chatbot.formRegistry';
import {
  ChatbotAction,
  getAllowedRoutesForRole,
  PostChatbotMessageInput,
  rawModelResponseSchema,
} from './chatbot.validator';
import { ChatLanguage, detectChatLanguage, languageName } from './chatbot.language';
import { handleCurrentFormAnswer, handleLocalChatCommand } from './chatbot.conversation';

export type GroqFailureCategory =
  | 'auth_error'
  | 'quota_exhausted'
  | 'rate_limit'
  | 'context_limit'
  | 'invalid_request'
  | 'model_unavailable'
  | 'provider_overloaded'
  | 'timeout'
  | 'network_failure'
  | 'invalid_response';

export interface ProviderDiagnostics {
  correlationId: string;
  category?: GroqFailureCategory;
  providerStatus?: number;
  model: string;
  durationMs: number;
  stage: 'before_response' | 'after_response' | 'completed';
  retryAfterSeconds?: number;
  remainingRequests?: number;
  remainingTokens?: number;
}

export interface ChatbotReplyData {
  reply: string;
  action: ChatbotAction;
  route: string | null;
  formId: string | null;
  fieldUpdates: ValidatedFieldUpdate[];
  missingFields: string[];
  rejectedFields: Array<{ field: string; reason: string }>;
  language: ChatLanguage;
  reviewSummary?: string[];
  descriptionDraft?: { field: string; original: string; text: string } | null;
  providerUsage: {
    provider: 'local' | 'groq';
    promptTokens?: number;
    completionTokens?: number;
    model?: string;
    durationMs?: number;
  };
}

export class ChatbotProviderAppError extends AppError {
  diagnostics: ProviderDiagnostics;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    diagnostics: ProviderDiagnostics
  ) {
    super(message, statusCode, code);
    this.diagnostics = diagnostics;
  }
}

const GROQ_CHAT_COMPLETIONS_URL =
  'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TRANSCRIPTIONS_URL =
  'https://api.groq.com/openai/v1/audio/transcriptions';
const DEFAULT_GROQ_TIMEOUT_MS = 15_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_COMPACT_HISTORY_TURNS = 4;
const MAX_HISTORY_TURN_CHARS = 320;

const FALLBACK_UNAVAILABLE_MESSAGE =
  "I'm having trouble connecting right now. You can still navigate HRIDAYA using the normal dashboard.";

const userRequestTimestamps = new Map<string, number[]>();
let groqQuotaBlockedUntilMs = 0;

export function resetChatbotRateLimiter(): void {
  userRequestTimestamps.clear();
  groqQuotaBlockedUntilMs = 0;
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

function parseRetrySeconds(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  const asNum = Number(trimmed);
  if (Number.isFinite(asNum) && asNum >= 0) {
    return Math.ceil(asNum);
  }
  // Parse Groq duration strings such as "16h4m48s", "1.605s", "450ms", "2m10s"
  let totalSec = 0;
  const hours = trimmed.match(/(\d+(?:\.\d+)?)h/i);
  const mins = trimmed.match(/(\d+(?:\.\d+)?)m(?!s)/i);
  const secs = trimmed.match(/(\d+(?:\.\d+)?)s/i);
  const ms = trimmed.match(/(\d+(?:\.\d+)?)ms/i);
  if (hours) totalSec += Number(hours[1]) * 3600;
  if (mins) totalSec += Number(mins[1]) * 60;
  if (secs) totalSec += Number(secs[1]);
  if (ms && !secs) totalSec += Number(ms[1]) / 1000;
  return totalSec > 0 ? Math.ceil(totalSec) : undefined;
}

function safeLogProviderIssue(diag: ProviderDiagnostics, note?: string): void {
  if (process.env.NODE_ENV === 'test') return;
  console.warn(
    `[chatbot:groq] cid=${diag.correlationId} category=${diag.category ?? 'unknown'} status=${diag.providerStatus ?? 'none'} model=${diag.model} durationMs=${diag.durationMs} stage=${diag.stage}` +
      (diag.retryAfterSeconds !== undefined ? ` retryAfter=${diag.retryAfterSeconds}s` : '') +
      (note ? ` note=${note}` : '')
  );
}

function buildGroqHttpError(params: {
  status: number;
  bodyText: string;
  headers: Headers;
  model: string;
  durationMs: number;
  correlationId: string;
}): ChatbotProviderAppError {
  let errType = '';
  let errCode = '';
  let errMessage = '';
  try {
    const parsed = JSON.parse(params.bodyText) as {
      error?: { type?: string; code?: string; message?: string };
    };
    errType = String(parsed.error?.type ?? '').toLowerCase();
    errCode = String(parsed.error?.code ?? '').toLowerCase();
    errMessage = String(parsed.error?.message ?? '');
  } catch {
    errMessage = '';
  }

  const remainingRequestsHeader = params.headers.get('x-ratelimit-remaining-requests');
  const remainingTokensHeader = params.headers.get('x-ratelimit-remaining-tokens');
  const remainingRequests =
    remainingRequestsHeader !== null && remainingRequestsHeader !== ''
      ? Number(remainingRequestsHeader)
      : undefined;
  const remainingTokens =
    remainingTokensHeader !== null && remainingTokensHeader !== ''
      ? Number(remainingTokensHeader)
      : undefined;

  const retryAfterSeconds =
    parseRetrySeconds(params.headers.get('retry-after')) ??
    parseRetrySeconds(params.headers.get('x-ratelimit-reset-tokens')) ??
    parseRetrySeconds(params.headers.get('x-ratelimit-reset-requests'));

  const msgLower = `${errType} ${errCode} ${errMessage}`.toLowerCase();

  let category: GroqFailureCategory = 'provider_overloaded';
  let statusCode = 503;
  let code = 'CHATBOT_PROVIDER_FAILURE';
  let userMessage = FALLBACK_UNAVAILABLE_MESSAGE;

  if (params.status === 401 || /invalid_api_key|authentication|unauthorized/.test(msgLower)) {
    category = 'auth_error';
    statusCode = 502;
    code = 'CHATBOT_PROVIDER_AUTH';
    userMessage =
      'AI assistant authentication with the provider failed. Basic navigation and local form controls remain available.';
  } else if (
    params.status === 402 ||
    /insufficient_quota|exceeded your current quota|billing|credit balance/.test(msgLower) ||
    (params.status === 429 && remainingRequests === 0)
  ) {
    category = 'quota_exhausted';
    statusCode = 429;
    code = 'CHATBOT_QUOTA_EXHAUSTED';
    const cooldownMs = Math.min(Math.max((retryAfterSeconds ?? 60) * 1000, 15_000), 120_000);
    groqQuotaBlockedUntilMs = Date.now() + cooldownMs;
    userMessage =
      'The AI provider quota is currently exhausted. Local navigation, language commands, and form controls still work without AI.';
  } else if (params.status === 429 || /rate_limit/.test(msgLower)) {
    category = 'rate_limit';
    statusCode = 429;
    code = 'CHATBOT_PROVIDER_RATE_LIMIT';
    const waitHint = retryAfterSeconds ? ` Wait about ${retryAfterSeconds}s and retry.` : ' Wait a few seconds and retry.';
    userMessage = `The AI service is temporarily rate-limited.${waitHint} Local navigation and form controls still work.`;
  } else if (
    params.status === 413 ||
    /context_length|maximum context|reduce the length|too large|tokens per minute/.test(msgLower)
  ) {
    category = 'context_limit';
    statusCode = 400;
    code = 'CHATBOT_CONTEXT_TOO_LARGE';
    userMessage =
      'This conversation context exceeded the AI token limit. Clear the chat or send a shorter request.';
  } else if (params.status === 404 || /model_not_found|decommissioned|does not exist/.test(msgLower)) {
    category = 'model_unavailable';
    statusCode = 503;
    code = 'CHATBOT_MODEL_UNAVAILABLE';
    userMessage =
      'The configured AI model is currently unavailable. Local navigation and form controls still work.';
  } else if (params.status === 400 || /invalid_request/.test(msgLower)) {
    category = 'invalid_request';
    statusCode = 400;
    code = 'CHATBOT_PROVIDER_INVALID_REQUEST';
    userMessage =
      'The AI request could not be accepted as formatted. Try rephrasing concisely.';
  } else if (params.status >= 500 || /overload|capacity/.test(msgLower)) {
    category = 'provider_overloaded';
    statusCode = 503;
    code = 'CHATBOT_PROVIDER_FAILURE';
    userMessage =
      "I'm having trouble connecting right now because the AI provider is temporarily overloaded. You can retry or use local form controls.";
  }

  const diagnostics: ProviderDiagnostics = {
    correlationId: params.correlationId,
    category,
    providerStatus: params.status,
    model: params.model,
    durationMs: params.durationMs,
    stage: 'after_response',
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    ...(Number.isFinite(remainingRequests) ? { remainingRequests } : {}),
    ...(Number.isFinite(remainingTokens) ? { remainingTokens } : {}),
  };

  safeLogProviderIssue(diagnostics, errCode || errType || undefined);
  return new ChatbotProviderAppError(userMessage, statusCode, code, diagnostics);
}

function formatCompactFormsMetadata(
  role: UserRole,
  activeFormDef: FormDefinition | null,
  values: Record<string, unknown>,
  formMeta?: FormMetaPayload
): string {
  const forms = getFormsForRole(role);
  if (forms.length === 0) return 'No autofill forms for this role.';

  return forms
    .map((form) => {
      if (activeFormDef && form.formId !== activeFormDef.formId) {
        return `Other form "${form.formId}" (${form.route}): ${form.fields.map((f) => f.id).join(', ')}`;
      }
      const fieldsText = form.fields
        .filter((f) => isFieldActive(f, values))
        .map((f) => {
          const req = f.required
            ? 'REQ'
            : f.requiredWhen
              ? `REQ_IF(${f.requiredWhen.field} in [${f.requiredWhen.inValues.join(',')}])`
              : 'OPT';
          const opts = f.options ? ` opts=[${f.options.join(',')}]` : '';
          const dynOpts =
            f.dynamicOptionsKey && formMeta?.dynamicOptions?.[f.dynamicOptionsKey]
              ? ` choices=[${formMeta.dynamicOptions[f.dynamicOptionsKey]
                  .slice(0, 12)
                  .map((o) => `${o.value}:${o.label}${o.disabled ? '(disabled)' : ''}`)
                  .join(' | ')}]`
              : '';
          const ro = !f.autofillAllowed ? ' [USER_ONLY]' : '';
          return `  - ${f.id} ("${f.label}", ${f.controlType}, ${req}${ro}${opts}${dynOpts})`;
        })
        .join('\n');
      return `Active Form "${form.formId}" (${form.route}):\n${fieldsText}`;
    })
    .join('\n');
}

function buildCompactSystemInstruction(
  role: UserRole,
  context?: PostChatbotMessageInput['context'],
  language: ChatLanguage = 'en'
): string {
  const allowedRoutes = getAllowedRoutesForRole(role);
  const activeFormDef = getFormDefinitionForRole(context?.activeFormId, role);
  const currentValues = context?.formValues ?? {};
  const formMeta = context?.formMeta as FormMetaPayload | undefined;
  const missingNow = activeFormDef
    ? computeMissingRequiredFields(activeFormDef, currentValues, formMeta)
    : [];

  const filledSummary = activeFormDef
    ? activeFormDef.fields
        .filter(
          (field) =>
            isFieldActive(field, currentValues) &&
            Object.hasOwn(currentValues, field.id) &&
            currentValues[field.id] !== '' &&
            currentValues[field.id] !== null
        )
        .map(
          (field) =>
            `${field.id}=${String(currentValues[field.id]).slice(0, 60)}`
        )
        .join(', ') || 'none'
    : 'none';

  const contextLines = [
    `Route: ${context?.currentRoute ?? 'unknown'} | Form: ${activeFormDef ? activeFormDef.formId : 'none'} (mounted=${Boolean(context?.activeFormMounted)})`,
    activeFormDef ? `Filled values: ${filledSummary}` : null,
    activeFormDef && context?.manuallyEditedFields?.length
      ? `Manual edits (preserve unless user asks to change): ${context.manuallyEditedFields.join(', ')}`
      : null,
    activeFormDef
      ? `Missing required: ${missingNow.length > 0 ? missingNow.join(', ') : 'NONE'}`
      : null,
    context?.pendingSubmissionReview
      ? 'Submission review is awaiting explicit user confirmation.'
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'You are the HRIDAYA AI Assistant (donations platform for verified orphanages & old-age homes).',
    `Role: ${role} | Language: ${languageName(language)} (${language}). Answer in ${languageName(language)} (if Telugu+English mixed, answer in Telugu while keeping canonical enum values).`,
    `Allowed routes ONLY: ${allowedRoutes.join(', ') || 'None'}`,
    'Notifications open via action="OPEN_NOTIFICATIONS" (notification bell in header; no separate page). Support is inside Profile (?panel=help / ?section=support / ?section=help); NEVER invent support emails or phone numbers.',
    '',
    'Forms:',
    formatCompactFormsMetadata(role, activeFormDef, currentValues, formMeta),
    '',
    'Context:',
    contextLines,
    '',
    'Rules:',
    '1. Never invent field values or routes outside Allowed routes. Deny unauthorized roles with action="ANSWER".',
    '2. Navigation -> action="NAVIGATE", exact allowed route.',
    '3. Fill/Modify -> action="FILL_FORM" or "UPDATE_FIELD", formId, route, fieldUpdates with canonical values ONLY for user-stated fields. Never auto-pick file inputs.',
    '4. Review -> action="REVIEW_FORM". Submit request -> ALWAYS action="REQUEST_SUBMIT" first to show final review; ONLY emit action="CONFIRM_SUBMIT" if pendingSubmissionReview is true and user explicitly confirms.',
    '5. Description rewrite -> action="DRAFT_DESCRIPTION", only source facts.',
    '6. Reject invalid values; ask 1 concise question if ambiguous ("ASK_CLARIFICATION").',
    '',
    'Return strict JSON ONLY:',
    '{"reply":"...","action":"ANSWER"|"NONE"|"NAVIGATE"|"OPEN_NOTIFICATIONS"|"FILL_FORM"|"UPDATE_FIELD"|"ASK_CLARIFICATION"|"REVIEW_FORM"|"FORM_READY"|"REQUEST_SUBMIT"|"CONFIRM_SUBMIT"|"CANCEL_ACTION"|"SHOW_HELP"|"DRAFT_DESCRIPTION","route":"<route|null>","formId":"<formId|null>","fieldUpdates":[{"field":"<id>","value":<v>}],"missingFields":["<id>"],"descriptionDraft":{"field":"<id>","text":"<draft>"}|null}',
  ].join('\n');
}

function extractBalancedJson(raw: string): string {
  const noThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenceMatch = noThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenceMatch ? fenceMatch[1] : noThink).trim();
  if (candidate.startsWith('{') && candidate.endsWith('}')) return candidate;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

export function sanitizeAndValidateModelOutput(
  rawText: string,
  role: UserRole,
  context?: PostChatbotMessageInput['context'],
  language: ChatLanguage = 'en',
  providerUsage: { promptTokens?: number; completionTokens?: number; model?: string; durationMs?: number } = {},
  userMessage = ''
): ChatbotReplyData {
  const candidateJson = extractBalancedJson(rawText);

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
  const formMeta = context?.formMeta as FormMetaPayload | undefined;

  let fieldUpdates: ValidatedFieldUpdate[] = [];
  let rejectedFields: Array<{ field: string; reason: string }> = [];
  let missingFields: string[] = [];
  let reviewSummary: string[] | undefined;
  let descriptionDraft: ChatbotReplyData['descriptionDraft'] = null;
  let finalReplyOverride: string | undefined;
  let descriptionClarification = false;
  const currentValues = context?.formValues ?? {};

  let finalAction: ChatbotAction = validated.data.action;
  let finalRoute: string | null = isRouteAllowed ? requestedRoute : null;

  // Guard: never execute CONFIRM_SUBMIT unless review was already shown and confirmed
  if (finalAction === 'CONFIRM_SUBMIT' && !context?.pendingSubmissionReview) {
    finalAction = 'REQUEST_SUBMIT';
  }

  if (formDef && finalAction !== 'CANCEL_ACTION') {
    const validation = validateProposedFieldUpdates({
      formDef,
      updates: validated.data.fieldUpdates ?? [],
      manuallyEditedFields: context?.manuallyEditedFields,
      allowOverwriteManual:
        finalAction === 'UPDATE_FIELD' && isExplicitFieldCorrection(userMessage),
      formMeta,
    });
    fieldUpdates = validation.accepted;
    rejectedFields = validation.rejected;

    const mergedValues: Record<string, unknown> = {
      ...(context?.formValues ?? {}),
    };
    for (const upd of fieldUpdates) {
      mergedValues[upd.field] = upd.value;
    }
    missingFields = computeMissingRequiredFields(formDef, mergedValues, formMeta);

    if (finalAction === 'DRAFT_DESCRIPTION') {
      const proposed = validated.data.descriptionDraft;
      const registeredDescriptionField = getDescriptionField(formDef);
      const draftField =
        proposed && registeredDescriptionField?.id === proposed.field
          ? registeredDescriptionField
          : null;
      const sourceText = draftField
        ? String(currentValues[draftField.id] ?? '')
        : '';
      const retainedOriginal =
        context?.descriptionDraft?.formId === formDef.formId &&
        context.descriptionDraft.field === draftField?.id
          ? context.descriptionDraft.original
          : sourceText;
      const structuredFacts = JSON.stringify(currentValues);
      if (!draftField || !proposed) {
        rejectedFields.push({
          field: proposed?.field ?? 'description',
          reason: 'A description draft requires a registered description field.',
        });
      } else if (
        hasUnsupportedDescriptionClaims(
          sourceText,
          proposed.text,
          userMessage,
          structuredFacts
        ) ||
        hasDescriptionConflict(currentValues, userMessage)
      ) {
        rejectedFields.push({
          field: draftField.id,
          reason:
            'The draft added factual details that were not present in the original description.',
        });
        descriptionClarification = true;
      } else {
        descriptionDraft = {
          field: draftField.id,
          original: retainedOriginal,
          text: proposed.text,
        };
      }
      fieldUpdates = [];
      missingFields = [];
    }

    if (
      ['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY', 'REVIEW_FORM', 'REQUEST_SUBMIT', 'CONFIRM_SUBMIT'].includes(
        finalAction
      )
    ) {
      reviewSummary = formDef.fields
        .filter(
          (field) =>
            isFieldActive(field, mergedValues) &&
            field.type !== 'file' &&
            mergedValues[field.id] !== undefined &&
            mergedValues[field.id] !== ''
        )
        .map(
          (field) =>
            `${field.label}: ${formatFieldDisplayValue(
              field,
              mergedValues[field.id],
              formMeta
            )}`
        );

      if (finalAction === 'REQUEST_SUBMIT' || finalAction === 'CONFIRM_SUBMIT') {
        if (missingFields.length > 0) {
          finalAction = 'REVIEW_FORM';
          const nextField = formDef.fields.find((f) => f.id === missingFields[0]);
          finalReplyOverride = makeFieldQuestion(
            nextField?.label ?? missingFields[0],
            language
          );
        }
      } else if (['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY'].includes(finalAction)) {
        if (missingFields.length > 0) {
          reviewSummary = undefined;
          const nextField = formDef.fields.find(
            (field) => field.id === missingFields[0]
          );
          if (nextField) {
            finalReplyOverride = makeFieldQuestion(nextField.label, language);
          }
        } else {
          finalReplyOverride = reviewPrompt(language);
        }
      }
    }
  }

  if (finalAction === 'NAVIGATE' && !finalRoute) {
    finalAction = 'ANSWER';
    finalReplyOverride =
      'I cannot open that page for this account. Please choose an available HRIDAYA page.';
  }

  if (
    (finalAction === 'FILL_FORM' ||
      finalAction === 'UPDATE_FIELD' ||
      finalAction === 'REQUEST_SUBMIT' ||
      finalAction === 'CONFIRM_SUBMIT' ||
      finalAction === 'REVIEW_FORM') &&
    !formDef
  ) {
    finalAction = finalRoute ? 'NAVIGATE' : 'ANSWER';
    fieldUpdates = [];
    missingFields = [];
    reviewSummary = undefined;
  }

  if (
    ['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY'].includes(finalAction) &&
    formDef
  ) {
    if (missingFields.length > 0) {
      if (finalAction === 'FORM_READY') finalAction = 'FILL_FORM';
    } else {
      finalAction = 'FORM_READY';
    }
    finalRoute = formDef.route;
  } else if (
    !['FILL_FORM', 'UPDATE_FIELD', 'FORM_READY', 'REVIEW_FORM', 'REQUEST_SUBMIT', 'CONFIRM_SUBMIT'].includes(
      finalAction
    )
  ) {
    fieldUpdates = [];
    missingFields = [];
    reviewSummary = undefined;
  }

  if (finalAction === 'DRAFT_DESCRIPTION' && !descriptionDraft) {
    finalAction = 'ASK_CLARIFICATION';
    fieldUpdates = [];
    finalReplyOverride = descriptionClarification
      ? language === 'te'
        ? 'ఈ ముసాయిదాలో కొత్త వాస్తవ వివరాలు ఉండవచ్చు. ఏ వివరాలు సరైనవో దయచేసి స్పష్టం చేయండి.'
        : language === 'hi'
          ? 'इस मसौदे में नए तथ्य हो सकते हैं। कृपया बताएं कि कौन से विवरण सही हैं।'
          : 'The draft may add or change factual details. Please clarify which facts should remain before I prepare another draft.'
      : language === 'te'
        ? 'ముసాయిదా చేయడానికి ఏ వివరణను ఎంచుకోవాలో దయచేసి చెప్పండి.'
        : language === 'hi'
          ? 'कृपया बताएं कि किस विवरण का मसौदा बनाना है।'
          : 'Please specify which registered description field you want to draft.';
  }

  if (reviewSummary && !['REVIEW_FORM', 'REQUEST_SUBMIT', 'CONFIRM_SUBMIT'].includes(finalAction)) {
    finalAction = 'FORM_READY';
  }

  if ((finalAction === 'FILL_FORM' || finalAction === 'FORM_READY') && formDef) {
    finalRoute = formDef.route;
  }

  return {
    reply: finalReplyOverride ?? validated.data.reply,
    action: finalAction,
    route: finalRoute,
    formId: formDef ? formDef.formId : null,
    fieldUpdates,
    missingFields,
    rejectedFields,
    language,
    ...(reviewSummary ? { reviewSummary } : {}),
    descriptionDraft,
    providerUsage: { provider: 'groq', ...providerUsage },
  };
}

function makeFieldQuestion(label: string, language: ChatLanguage): string {
  const labels: Record<string, string> = {
    'Item name': 'item name',
    Quantity: 'quantity',
    Unit: 'unit',
    'Food category': 'food category',
    'Storage condition': 'storage condition',
    'Storage temperature (°C)': 'storage temperature',
    'Pickup address': 'pickup address',
    'Delivery method': 'delivery method',
    'Sealed packaging confirmed': 'whether the package is sealed',
    'Request title': 'request title',
    'Request description': 'request description',
    Urgency: 'urgency',
    'Required by date (YYYY-MM-DD)': 'required by date (YYYY-MM-DD)',
    Category: 'category',
    'Quantity required': 'quantity required',
    'Verified institution': 'verified institution',
    'Active community': 'active community',
    'Available until': 'available-until date & time',
  };
  const field = labels[label] ?? label;
  if (language === 'te') return `తదుపరి, ${field} చెప్పండి.`;
  if (language === 'hi') return `अगला, कृपया ${field} बताइए।`;
  return `Next, please provide the ${field}.`;
}

function reviewPrompt(language: ChatLanguage): string {
  if (language === 'te') {
    return 'వివరాలు సిద్ధంగా ఉన్నాయి. దయచేసి ఫారమ్‌ను పరిశీలించి, అవసరమైతే సరిచేసి, Submit నొక్కండి.';
  }
  if (language === 'hi') {
    return 'जानकारी तैयार है। फ़ॉर्म देखें, ज़रूरत हो तो सुधारें, फिर Submit बटन दबाएँ।';
  }
  return 'The form details are ready for review. Check them, make any corrections, then submit using the form’s normal Submit button.';
}

function hasUnsupportedDescriptionClaims(
  original: string,
  draft: string,
  instruction: string,
  structuredFacts: string
): boolean {
  const numbers = (value: string) => value.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const knownNumbers = new Set([
    ...numbers(original),
    ...numbers(instruction),
    ...numbers(structuredFacts),
  ]);
  const originalNumbers = new Set(numbers(original));
  const draftNumbers = new Set(numbers(draft));
  const removingSentence = /\bremove .*sentence\b/i.test(instruction);
  if (
    numbers(draft).some((value) => !knownNumbers.has(value)) ||
    (!removingSentence && [...originalNumbers].some((value) => !draftNumbers.has(value)))
  ) {
    return true;
  }
  if (/\btranslate\b/i.test(instruction) || removingSentence) return false;
  const knownText = `${original} ${instruction} ${structuredFacts}`.toLowerCase();
  const factualClaimTerms = [
    'fresh',
    'freshly',
    'safe',
    'hygienic',
    'certified',
    'organic',
    'unexpired',
    'expiry',
    'expires',
    'guaranteed',
    'premium',
    'nutritious',
    'delicious',
    'homemade',
    'high-quality',
    'medical-grade',
    'sealed',
    'ready-to-eat',
  ];
  const draftText = draft.toLowerCase();
  return factualClaimTerms.some(
    (term) => draftText.includes(term) && !knownText.includes(term)
  );
}

function hasDescriptionConflict(
  values: Record<string, unknown>,
  instruction: string
): boolean {
  if (
    !/\b(quantity|amount|number of|kg|kgs|litres?|pieces?|meals?|packs?)\b/i.test(
      instruction
    )
  ) {
    return false;
  }
  const requested = instruction.match(
    /\b(\d+(?:\.\d+)?)\s*(?:kg|kgs|litres?|pieces?|meals?|packs?)?\b/i
  )?.[1];
  if (!requested) return false;
  const currentQuantity =
    values.directQuantity ?? values.quantity ?? values.quantityRequired;
  return typeof currentQuantity === 'number' && Number(requested) !== currentQuantity;
}

function isExplicitFieldCorrection(message: string): boolean {
  return /\b(change|update|set|replace|modify|remove|clear|correct|edit|select|choose)\b|(?:మార్చు|సరిచేయి|ఎంచుకో|बदलें|सुधारें)/i.test(
    message
  );
}

async function requestGroqCompletion(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  timeoutMs: number;
  maxTokens?: number;
}): Promise<{
  content: string;
  promptTokens?: number;
  completionTokens?: number;
  model: string;
  durationMs: number;
}> {
  const correlationId = randomUUID().slice(0, 12);
  const startedAt = Date.now();
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.GROQ_API_KEY;
  const model =
    process.env.GROQ_MODEL?.trim() || env.GROQ_MODEL || 'qwen/qwen3-32b';

  if (!apiKey) {
    throw new ChatbotProviderAppError(
      FALLBACK_UNAVAILABLE_MESSAGE,
      503,
      'CHATBOT_UNAVAILABLE',
      { correlationId, category: 'auth_error', model, durationMs: 0, stage: 'before_response' }
    );
  }

  if (Date.now() < groqQuotaBlockedUntilMs) {
    const retryAfterSeconds = Math.ceil((groqQuotaBlockedUntilMs - Date.now()) / 1000);
    throw new ChatbotProviderAppError(
      'The AI provider quota is currently unavailable. Local navigation and form controls remain active.',
      429,
      'CHATBOT_QUOTA_EXHAUSTED',
      {
        correlationId,
        category: 'quota_exhausted',
        providerStatus: 429,
        model,
        durationMs: 0,
        stage: 'before_response',
        retryAfterSeconds,
      }
    );
  }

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
        temperature: 0.2,
        max_tokens: params.maxTokens ?? 360,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });

    const durationMs = Date.now() - startedAt;

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw buildGroqHttpError({
        status: response.status,
        bodyText: errBody,
        headers: response.headers,
        model,
        durationMs,
        correlationId,
      });
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      const diag: ProviderDiagnostics = {
        correlationId,
        category: 'invalid_response',
        providerStatus: response.status,
        model,
        durationMs,
        stage: 'after_response',
      };
      safeLogProviderIssue(diag, 'empty_choice_content');
      throw new ChatbotProviderAppError(
        FALLBACK_UNAVAILABLE_MESSAGE,
        502,
        'CHATBOT_INVALID_RESPONSE',
        diag
      );
    }

    return {
      content,
      promptTokens: payload.usage?.prompt_tokens,
      completionTokens: payload.usage?.completion_tokens,
      model,
      durationMs,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const durationMs = Date.now() - startedAt;
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || /abort/i.test(error.message));
    const diag: ProviderDiagnostics = {
      correlationId,
      category: isAbort ? 'timeout' : 'network_failure',
      model,
      durationMs,
      stage: 'before_response',
    };
    safeLogProviderIssue(diag, isAbort ? 'timeout' : 'network_error');
    throw new ChatbotProviderAppError(
      FALLBACK_UNAVAILABLE_MESSAGE,
      isAbort ? 504 : 503,
      isAbort ? 'CHATBOT_TIMEOUT' : 'CHATBOT_NETWORK_FAILURE',
      diag
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function generateChatbotReply(params: {
  userId: string;
  role: UserRole;
  input: PostChatbotMessageInput;
  timeoutMs?: number;
}): Promise<ChatbotReplyData> {
  const languageDetection = detectChatLanguage(
    params.input.message,
    params.input.language
  );
  const language = languageDetection.language ?? params.input.language ?? 'en';

  const formAnswerFirst = handleCurrentFormAnswer({
    role: params.role,
    input: params.input,
  });
  if (formAnswerFirst) return formAnswerFirst;

  const localReply = handleLocalChatCommand({
    role: params.role,
    input: params.input,
  });
  if (localReply) return localReply;

  const descriptionReply = await handleDescriptionEnhancement({
    userId: params.userId,
    role: params.role,
    input: params.input,
    language,
    timeoutMs: params.timeoutMs ?? DEFAULT_GROQ_TIMEOUT_MS,
  });
  if (descriptionReply) return descriptionReply;

  if (languageDetection.ambiguous) {
    const prompt =
      language === 'te'
        ? 'దయచేసి మీకు ఇష్టమైన భాషను ఎంచుకోండి: ఇంగ్లీష్, తెలుగు లేదా హిందీ.'
        : language === 'hi'
          ? 'कृपया अपनी पसंदीदा भाषा चुनें: अंग्रेज़ी, तेलुगु या हिंदी।'
          : 'Please choose your preferred language: English, Telugu, or Hindi.';
    return {
      reply: prompt,
      action: 'ASK_CLARIFICATION',
      route: null,
      formId: null,
      fieldUpdates: [],
      missingFields: [],
      rejectedFields: [],
      language,
      providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
    };
  }

  enforceChatbotRateLimit(params.userId);

  const systemInstruction = buildCompactSystemInstruction(
    params.role,
    params.input.context,
    language
  );

  // Keep only last N compact turns to protect Groq TPM limits
  const compactHistory = params.input.history
    .slice(-MAX_COMPACT_HISTORY_TURNS)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.slice(0, MAX_HISTORY_TURN_CHARS),
    }));

  const messages: Array<{
    role: 'system' | 'user' | 'assistant';
    content: string;
  }> = [
    { role: 'system', content: systemInstruction },
    ...compactHistory,
    { role: 'user', content: params.input.message },
  ];

  const result = await requestGroqCompletion({
    messages,
    timeoutMs: params.timeoutMs ?? DEFAULT_GROQ_TIMEOUT_MS,
    maxTokens: 360,
  });

  return sanitizeAndValidateModelOutput(
    result.content,
    params.role,
    params.input.context,
    language,
    {
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      model: result.model,
      durationMs: result.durationMs,
    },
    params.input.message
  );
}

export async function transcribeChatbotAudio(params: {
  userId: string;
  audioBuffer: Buffer;
  mimeType: string;
  fileName: string;
  language: ChatLanguage;
  timeoutMs?: number;
}): Promise<{ text: string; language: ChatLanguage; model: string }> {
  enforceChatbotRateLimit(params.userId);

  const correlationId = randomUUID().slice(0, 12);
  const startedAt = Date.now();
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.GROQ_API_KEY;
  if (!apiKey) {
    throw new ChatbotProviderAppError(
      'Audio transcription service is not configured right now.',
      503,
      'CHATBOT_UNAVAILABLE',
      {
        correlationId,
        category: 'auth_error',
        model: 'whisper-large-v3-turbo',
        durationMs: 0,
        stage: 'before_response',
      }
    );
  }

  const candidateModels = ['whisper-large-v3-turbo', 'whisper-large-v3'];
  const timeoutMs = params.timeoutMs ?? 20_000;

  for (let i = 0; i < candidateModels.length; i += 1) {
    const model = candidateModels[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const form = new FormData();
      form.append(
        'file',
        new Blob([new Uint8Array(params.audioBuffer)], {
          type: params.mimeType || 'audio/webm',
        }),
        params.fileName || 'recording.webm'
      );
      form.append('model', model);
      form.append('language', params.language);
      form.append('response_format', 'json');

      const response = await fetch(GROQ_TRANSCRIPTIONS_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
        signal: controller.signal,
      });

      const durationMs = Date.now() - startedAt;
      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        if (response.status === 404 && i < candidateModels.length - 1) {
          continue;
        }
        throw buildGroqHttpError({
          status: response.status,
          bodyText: errBody,
          headers: response.headers,
          model,
          durationMs,
          correlationId,
        });
      }

      const data = (await response.json()) as { text?: string };
      return {
        text: String(data.text ?? '').trim(),
        language: params.language,
        model,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      const isAbort =
        error instanceof Error &&
        (error.name === 'AbortError' || /abort/i.test(error.message));
      throw new ChatbotProviderAppError(
        'Speech transcription request could not be completed.',
        isAbort ? 504 : 503,
        isAbort ? 'CHATBOT_TIMEOUT' : 'CHATBOT_NETWORK_FAILURE',
        {
          correlationId,
          category: isAbort ? 'timeout' : 'network_failure',
          model,
          durationMs: Date.now() - startedAt,
          stage: 'before_response',
        }
      );
    } finally {
      clearTimeout(timer);
    }
  }

  throw new AppError('Speech transcription unavailable.', 503, 'CHATBOT_UNAVAILABLE');
}

async function handleDescriptionEnhancement(params: {
  userId: string;
  role: UserRole;
  input: PostChatbotMessageInput;
  language: ChatLanguage;
  timeoutMs: number;
}): Promise<ChatbotReplyData | null> {
  const message = params.input.message.trim();
  const waitingForDescriptionDetails = Boolean(
    params.input.context?.descriptionDraft &&
      !params.input.context.descriptionDraft.text.trim()
  );
  if (!isDescriptionEnhancementRequest(message) && !waitingForDescriptionDetails) {
    return null;
  }

  const roleForms = getFormsForRole(params.role).filter((form) =>
    getDescriptionField(form)
  );
  const contextForm = getFormDefinitionForRole(
    params.input.context?.activeFormId,
    params.role
  );
  const form =
    contextForm && getDescriptionField(contextForm)
      ? contextForm
      : roleForms.length === 1
        ? roleForms[0]
        : null;
  if (!form) {
    const options = roleForms.map((item) => item.title).join(', ');
    return localDescriptionReply(
      params.language,
      null,
      null,
      `Which form description should I improve? ${options}`
    );
  }

  const field = getDescriptionField(form)!;
  const explicitField = form.fields.find(
    (candidate) =>
      candidate.semantic === 'description' &&
      new RegExp(
        `\\b${escapeRegExp(candidate.id)}\\b|\\b${escapeRegExp(candidate.label)}\\b`,
        'i'
      ).test(message)
  );
  const resolvedField = explicitField ?? field;
  const formValues = params.input.context?.formValues ?? {};
  const priorDraft = params.input.context?.descriptionDraft;
  let sourceText =
    priorDraft?.formId === form.formId && priorDraft.field === resolvedField.id
      ? priorDraft.text.trim()
      : String(formValues[resolvedField.id] ?? '').trim();
  if (
    !sourceText &&
    waitingForDescriptionDetails &&
    !isDescriptionEnhancementRequest(message)
  ) {
    sourceText = message;
  }
  if (!sourceText) {
    const prompt =
      params.language === 'te'
        ? 'వివరణను రాయడానికి అవసరమైన అంశం, ఉపయోగం, పరిస్థితి లేదా ప్యాకేజింగ్ వివరాలను చెప్పండి.'
        : params.language === 'hi'
          ? 'विवरण लिखने के लिए वस्तु, उद्देश्य, स्थिति या पैकेजिंग के बारे में बताएं।'
          : 'Please share the item or need and any purpose, condition, or packaging details to include.';
    const route =
      !params.input.context?.activeFormMounted &&
      getAllowedRoutesForRole(params.role).includes(form.route)
        ? form.route
        : null;
    return localDescriptionReply(
      params.language,
      form.formId,
      resolvedField.id,
      prompt,
      route
    );
  }

  enforceChatbotRateLimit(params.userId);
  const relevantHistory = (params.input.history ?? [])
    .filter(
      (entry) =>
        entry.role === 'user' && isRelevantDescriptionFact(entry.content, message)
    )
    .slice(-3)
    .map((entry) => entry.content.slice(0, 320));
  const original =
    priorDraft?.formId === form.formId && priorDraft.field === resolvedField.id
      ? priorDraft.original || sourceText
      : sourceText;
  const outputLanguage = /\b(telugu|తెలుగు)\b/i.test(message)
    ? 'Telugu'
    : /\b(hindi|हिन्दी|हिंदी)\b/i.test(message)
      ? 'Hindi'
      : /\benglish\b/i.test(message)
        ? 'English'
        : languageName(params.language);
  const instruction = [
    'Return a JSON object with fields reply, action="DRAFT_DESCRIPTION", route=null, formId, fieldUpdates=[], missingFields=[], and descriptionDraft={field,text}.',
    `The registered form is ${form.formId}; the registered description field is ${resolvedField.id}.`,
    `Respond in ${outputLanguage}; a specifically requested translation target overrides the conversation language.`,
    'Improve or modify only the current draft according to the user instruction. Preserve its facts and do not add claims about quality, freshness, expiry, safety, certifications, guarantees, or outcomes unless the source explicitly states them.',
    'A requested translation may change language but must retain the same facts and all numbers. If the user requests removing a sentence, remove only that sentence and preserve the remaining facts.',
    `Retained original description (for display): ${original}`,
    `Current draft to modify: ${sourceText}`,
    relevantHistory.length
      ? `Relevant earlier user details: ${relevantHistory.join(' | ')}`
      : null,
    `User instruction: ${message}`,
  ]
    .filter(Boolean)
    .join('\n');

  const result = await requestGroqCompletion({
    messages: [
      { role: 'system', content: instruction },
      { role: 'user', content: message },
    ],
    timeoutMs: params.timeoutMs,
    maxTokens: 480,
  });
  const draftContext: PostChatbotMessageInput['context'] = {
    ...params.input.context,
    activeFormId: form.formId,
    formValues: { ...formValues, [resolvedField.id]: sourceText },
    descriptionDraft: {
      formId: form.formId,
      field: resolvedField.id,
      original,
      text: sourceText,
    },
  };
  const response = sanitizeAndValidateModelOutput(
    result.content,
    params.role,
    draftContext,
    params.language,
    {
      promptTokens: result.promptTokens,
      completionTokens: result.completionTokens,
      model: result.model,
      durationMs: result.durationMs,
    },
    [message, ...relevantHistory].join(' ')
  );
  if (
    !params.input.context?.activeFormMounted &&
    response.action === 'DRAFT_DESCRIPTION' &&
    getAllowedRoutesForRole(params.role).includes(form.route)
  ) {
    return { ...response, route: form.route };
  }
  return response;
}

function localDescriptionReply(
  language: ChatLanguage,
  formId: string | null,
  field: string | null,
  reply: string,
  route: string | null = null
): ChatbotReplyData {
  return {
    reply,
    action: 'ASK_CLARIFICATION',
    route,
    formId,
    fieldUpdates: [],
    missingFields: [],
    rejectedFields: [],
    language,
    descriptionDraft:
      field && formId ? { field, original: '', text: '' } : null,
    providerUsage: { provider: 'local', promptTokens: 0, completionTokens: 0 },
  };
}

function isDescriptionEnhancementRequest(message: string): boolean {
  return (
    /\b(improve|enhance|rewrite|rephrase|polish|shorter|simpler|concise|simple\s+english|more\s+professional|more\s+attractive|correct\s+the\s+grammar|fix\s+the\s+grammar|translate\s+(?:it|this|the\s+description)|add\s+.*\s+packaging|remove\s+that\s+sentence|description\s+better|make\s+it\s+better|enhance\s+it)\b/i.test(
      message
    ) ||
    /(?:వివరణ|డిస్క్రిప్షన్).*(?:మెరుగ|బాగుగ|రాయు|మార్చు)|(?:వివరణ|विवरण).*(?:మెరుగ|बेहतर|सुधार)|(?:short|professional|attractive|grammar).*(?:description|this|it)/i.test(
      message
    )
  );
}

function isRelevantDescriptionFact(history: string, instruction: string): boolean {
  const topicPattern =
    /packag|seal|condition|expiry|expire|fresh|prepared|temperature|recipient|family|quantity|kg|meal|item|purpose/i;
  return topicPattern.test(instruction) && topicPattern.test(history);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
