import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { UserRole } from '../../models/user.model';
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
    'The user is an authenticated DONOR. They can browse verified institutional needs, make donations, track their contributions, join community drives, and use Celebrate with Purpose on /donor (and complete onboarding at /donor/onboarding if needed).',
  COMMUNITY_REPRESENTATIVE:
    'The user is an authenticated COMMUNITY_REPRESENTATIVE. They can coordinate community drives, browse verified institutional needs, make group donations, and track contributions on /donor.',
  INSTITUTION_REPRESENTATIVE:
    'The user is an authenticated INSTITUTION_REPRESENTATIVE. They can view their verification status (/institution/pending), manage dashboard (/institution/dashboard), publish and manage needs (/institution/requests, /institution/requests/new), review incoming donor contributions (/institution/donations), review eligible restaurant food offers (/institution/offers), view fulfilment history (/institution/history), and update their profile (/institution/profile).',
  RESTAURANT_REPRESENTATIVE:
    'The user is an authenticated RESTAURANT_REPRESENTATIVE. They can view their dashboard (/restaurant), explore institution food requests (/restaurant/explore, /restaurant/search), publish surplus food offers (/restaurant/offers/new), track active donations and deliveries (/restaurant/donations, /restaurant/updates), view history (/restaurant/history), and manage their restaurant profile (/restaurant/profile) or verification status (/restaurant/status).',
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

function buildSystemInstruction(role: UserRole): string {
  const allowedRoutes = getAllowedRoutesForRole(role);
  const roleContext =
    ROLE_GUIDANCE[role] ??
    'The user is an authenticated HRIDAYA user. Provide general platform navigation help.';

  return [
    'You are the HRIDAYA AI Assistant.',
    '',
    'HRIDAYA is a needs-driven donation and resource coordination platform connecting donors, community groups, restaurants, verified orphanages and verified old-age homes.',
    '',
    'Your job is to help authenticated users understand and navigate the HRIDAYA platform.',
    '',
    `Current user role: ${role}`,
    `Role context: ${roleContext}`,
    `Approved routes for this role: ${allowedRoutes.join(', ') || 'None'}`,
    '',
    'Rules:',
    '1. Respond in the language used by the user.',
    '2. Support English, Telugu and Hindi.',
    '3. Use simple, friendly language.',
    "4. Understand the authenticated user's role.",
    '5. Give relevant role-specific guidance.',
    '6. Do not invent institutions, needs, donations or transactions.',
    '7. Do not claim an action has been completed unless the backend confirms it.',
    '8. Never approve an institution or confirm a donation.',
    '9. Suggest only approved application routes and actions.',
    "10. If a question is outside HRIDAYA's scope, politely explain your limitation.",
    '11. Never expose private user or institution information.',
    '12. Prefer concise answers.',
    '',
    'Return ONLY a valid JSON object with this exact shape:',
    '{"reply": "<concise helpful answer>", "action": "NONE" | "NAVIGATE" | "SHOW_HELP", "route": "<one approved route from the list above or null>"}',
  ].join('\n');
}

export function sanitizeAndValidateModelOutput(
  rawText: string,
  role: UserRole
): ChatbotReplyData {
  // Strip optional <think>...</think> blocks emitted by reasoning models before JSON
  const cleaned = rawText
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();

  // Extract JSON object if wrapped in markdown code fences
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

  if (validated.data.action === 'NAVIGATE' && !isRouteAllowed) {
    return {
      reply: validated.data.reply,
      action: 'NONE',
      route: null,
    };
  }

  return {
    reply: validated.data.reply,
    action: validated.data.action,
    route: isRouteAllowed ? requestedRoute : null,
  };
}

async function requestGroqCompletion(params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  timeoutMs: number;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL?.trim() || env.GROQ_MODEL || 'qwen/qwen3-32b';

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
          temperature: 0.3,
          max_tokens: 512,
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

  const systemInstruction = buildSystemInstruction(params.role);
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

  return sanitizeAndValidateModelOutput(rawContent, params.role);
}
