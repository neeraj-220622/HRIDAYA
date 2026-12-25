import { env } from '../../config/env';

export type AIProviderName = 'ollama' | 'groq' | 'deterministic';

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ProviderCompletionResult {
  content: string;
  provider: 'ollama' | 'groq';
  ollamaMs?: number;
  groqMs?: number;
}

export class RecoverableProviderError extends Error {
  public readonly provider: 'ollama' | 'groq';
  public readonly isTimeout: boolean;
  public readonly reason: string;

  constructor(params: {
    provider: 'ollama' | 'groq';
    isTimeout: boolean;
    reason: string;
  }) {
    super(`${params.provider} failed: ${params.reason}`);
    this.name = 'RecoverableProviderError';
    this.provider = params.provider;
    this.isTimeout = params.isTimeout;
    this.reason = params.reason;
  }
}

const GROQ_CHAT_COMPLETIONS_URL =
  'https://api.groq.com/openai/v1/chat/completions';

function isAbortLikeError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' || /abort|timeout/i.test(error.message))
  );
}

function sanitizeDiagnosticText(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

function classifyFetchError(error: unknown): {
  kind: 'timeout' | 'connection_refused' | 'network_error';
  code?: string;
  detail: string;
} {
  if (isAbortLikeError(error)) {
    const detail =
      error instanceof Error && error.message
        ? sanitizeDiagnosticText(error.message)
        : 'Request timed out';
    return { kind: 'timeout', detail };
  }

  let code: string | undefined;
  const messages: string[] = [];
  const queue: unknown[] = [error];
  const seen = new Set<unknown>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);

    const record = current as {
      code?: unknown;
      message?: unknown;
      cause?: unknown;
      errors?: unknown[];
    };
    if (!code && typeof record.code === 'string' && record.code.trim()) {
      code = record.code.trim();
    }
    if (typeof record.message === 'string' && record.message.trim()) {
      messages.push(record.message.trim());
    }
    if (record.cause) {
      queue.push(record.cause);
    }
    if (Array.isArray(record.errors)) {
      for (const nested of record.errors) {
        queue.push(nested);
      }
    }
  }

  const detail = sanitizeDiagnosticText(
    messages.find((msg) => msg !== 'fetch failed') ??
      messages[0] ??
      'Network error'
  );
  if (code === 'ECONNREFUSED' || /ECONNREFUSED|connection refused/i.test(detail)) {
    return {
      kind: 'connection_refused',
      code: code ?? 'ECONNREFUSED',
      detail,
    };
  }
  return {
    kind: 'network_error',
    ...(code ? { code } : {}),
    detail,
  };
}

async function extractSafeHttpErrorDetail(response: Response): Promise<string> {
  try {
    const raw = await response.text();
    if (!raw.trim()) return '';
    try {
      const parsed = JSON.parse(raw) as { error?: unknown; message?: unknown };
      const msg =
        typeof parsed.error === 'string'
          ? parsed.error
          : typeof parsed.message === 'string'
            ? parsed.message
            : raw;
      return sanitizeDiagnosticText(msg);
    } catch {
      return sanitizeDiagnosticText(raw);
    }
  } catch {
    return '';
  }
}

/**
 * Pre-warms the local Ollama Qwen model in memory on server startup so the
 * first interactive chatbot message avoids cold-start model load latency.
 */
export async function warmUpOllamaModel(): Promise<void> {
  const baseUrl = (
    process.env.OLLAMA_BASE_URL?.trim() || env.OLLAMA_BASE_URL
  ).replace(/\/+$/, '');
  const model = process.env.OLLAMA_MODEL?.trim() || env.OLLAMA_MODEL;
  if (!baseUrl || !model) {
    console.warn(
      '[Chatbot AI] Ollama warm-up skipped: missing OLLAMA_BASE_URL or OLLAMA_MODEL configuration'
    );
    return;
  }

  const timeoutMs = 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();

  console.info(`[Chatbot AI] Ollama warm-up started url=${baseUrl} model=${model}`);

  try {
    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: '',
        stream: false,
        keep_alive: '30m',
      }),
      signal: controller.signal,
    });
    const durationMs = Math.round(performance.now() - startedAt);

    if (!response.ok) {
      const detail = await extractSafeHttpErrorDetail(response);
      console.warn(
        `[Chatbot AI] Ollama warm-up failed: HTTP ${response.status} url=${baseUrl} model=${model}${detail ? ` detail=${detail}` : ''}`
      );
      return;
    }

    let loadError = '';
    try {
      const payload = (await response.json()) as {
        error?: string;
        done?: boolean;
        done_reason?: string;
      };
      if (typeof payload.error === 'string' && payload.error.trim()) {
        loadError = sanitizeDiagnosticText(payload.error);
      }
    } catch {
      // Non-JSON body on 200 OK still indicates endpoint responded
    }

    if (loadError) {
      console.warn(
        `[Chatbot AI] Ollama warm-up model load error url=${baseUrl} model=${model} detail=${loadError}`
      );
      return;
    }

    console.info(
      `[Chatbot AI] Ollama warm-up succeeded url=${baseUrl} model=${model} duration=${durationMs}ms`
    );
  } catch (error) {
    const durationMs = Math.round(performance.now() - startedAt);
    const info = classifyFetchError(error);
    if (info.kind === 'timeout') {
      console.warn(
        `[Chatbot AI] Ollama warm-up timed out after ${durationMs}ms (limit=${timeoutMs}ms) url=${baseUrl} model=${model} detail=${info.detail}`
      );
    } else if (info.kind === 'connection_refused') {
      console.warn(
        `[Chatbot AI] Ollama warm-up connection refused url=${baseUrl} model=${model} code=${info.code} detail=${info.detail}`
      );
    } else {
      console.warn(
        `[Chatbot AI] Ollama warm-up error url=${baseUrl} model=${model}${info.code ? ` code=${info.code}` : ''} detail=${info.detail}`
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends a chat completion request to the local Ollama Qwen endpoint.
 * Fails fast on connection, HTTP, or timeout errors so Groq fallback can run.
 */
export async function requestOllamaCompletion(params: {
  messages: ChatCompletionMessage[];
  timeoutMs?: number;
}): Promise<string> {
  const baseUrl = (
    process.env.OLLAMA_BASE_URL?.trim() || env.OLLAMA_BASE_URL
  ).replace(/\/+$/, '');
  const model = process.env.OLLAMA_MODEL?.trim() || env.OLLAMA_MODEL;
  const timeoutMs = params.timeoutMs ?? env.OLLAMA_TIMEOUT_MS;

  if (!baseUrl || !model) {
    throw new RecoverableProviderError({
      provider: 'ollama',
      isTimeout: false,
      reason: 'Ollama configuration missing',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: params.messages,
        stream: false,
        think: false,
        format: 'json',
        keep_alive: '30m',
        options: {
          temperature: 0.2,
          num_predict: 450,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await extractSafeHttpErrorDetail(response);
      console.warn(
        `[Chatbot AI] Ollama completion HTTP error status=${response.status} url=${baseUrl} model=${model}${detail ? ` detail=${detail}` : ''}`
      );
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: false,
        reason: detail ? `HTTP ${response.status} (${detail})` : `HTTP ${response.status}`,
      });
    }

    const payload = (await response.json()) as {
      error?: string;
      message?: { content?: string; thinking?: string };
      response?: string;
    };
    if (typeof payload.error === 'string' && payload.error.trim()) {
      const safeErr = sanitizeDiagnosticText(payload.error);
      console.warn(
        `[Chatbot AI] Ollama completion model error url=${baseUrl} model=${model} detail=${safeErr}`
      );
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: false,
        reason: `Model error: ${safeErr}`,
      });
    }

    const content = payload.message?.content ?? payload.response;
    if (typeof content !== 'string' || !content.trim()) {
      const hasThinkingOnly = Boolean(payload.message?.thinking?.trim());
      console.warn(
        `[Chatbot AI] Ollama completion returned empty content url=${baseUrl} model=${model} thinkingOnly=${hasThinkingOnly}`
      );
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: false,
        reason: hasThinkingOnly
          ? 'Empty response content (thinking only)'
          : 'Empty response content',
      });
    }

    return content;
  } catch (error) {
    if (error instanceof RecoverableProviderError) {
      throw error;
    }
    const info = classifyFetchError(error);
    if (info.kind === 'timeout') {
      console.warn(
        `[Chatbot AI] Ollama completion timed out after ${timeoutMs}ms url=${baseUrl} model=${model} detail=${info.detail}`
      );
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: true,
        reason: `Request timed out after ${timeoutMs}ms`,
      });
    }
    if (info.kind === 'connection_refused') {
      console.warn(
        `[Chatbot AI] Ollama completion connection refused url=${baseUrl} model=${model} code=${info.code} detail=${info.detail}`
      );
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: false,
        reason: `Connection refused (${info.code})`,
      });
    }
    console.warn(
      `[Chatbot AI] Ollama completion error url=${baseUrl} model=${model}${info.code ? ` code=${info.code}` : ''} detail=${info.detail}`
    );
    throw new RecoverableProviderError({
      provider: 'ollama',
      isTimeout: false,
      reason: info.code
        ? `Service unreachable (${info.code}: ${info.detail})`
        : `Service unreachable (${info.detail})`,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends a chat completion request to the Groq API as fallback when Ollama fails.
 * Retries at most once on transient HTTP 5xx errors; never retries indefinitely.
 */
export async function requestGroqCompletion(params: {
  messages: ChatCompletionMessage[];
  timeoutMs?: number;
}): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY?.trim() || env.GROQ_API_KEY;
  const model =
    process.env.GROQ_MODEL?.trim() || env.GROQ_MODEL || 'qwen/qwen3-32b';
  const timeoutMs = params.timeoutMs ?? env.GROQ_TIMEOUT_MS;

  if (!apiKey) {
    throw new RecoverableProviderError({
      provider: 'groq',
      isTimeout: false,
      reason: 'Groq API key not configured',
    });
  }

  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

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
          max_tokens: 450,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status >= 500 && attempt < maxAttempts) {
          continue;
        }
        throw new RecoverableProviderError({
          provider: 'groq',
          isTimeout: false,
          reason: `HTTP ${response.status}`,
        });
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) {
        throw new RecoverableProviderError({
          provider: 'groq',
          isTimeout: false,
          reason: 'Empty response content',
        });
      }

      return content;
    } catch (error) {
      if (error instanceof RecoverableProviderError) {
        throw error;
      }
      const isTimeout = isAbortLikeError(error);
      if (isTimeout || attempt >= maxAttempts) {
        throw new RecoverableProviderError({
          provider: 'groq',
          isTimeout,
          reason: isTimeout ? 'Request timed out' : 'Service unreachable',
        });
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new RecoverableProviderError({
    provider: 'groq',
    isTimeout: false,
    reason: 'Fallback exhausted',
  });
}

/**
 * Executes primary Ollama Qwen completion and falls back to Groq on recoverable errors.
 * Logs only non-PII provider selection and timing metadata.
 */
export async function generateCompletionWithFallback(params: {
  messages: ChatCompletionMessage[];
  ollamaTimeoutMs?: number;
  groqTimeoutMs?: number;
}): Promise<ProviderCompletionResult> {
  const ollamaStart = performance.now();
  try {
    const content = await requestOllamaCompletion({
      messages: params.messages,
      timeoutMs: params.ollamaTimeoutMs,
    });
    const ollamaMs = Math.round(performance.now() - ollamaStart);
    console.info(
      `[Chatbot AI] Response generated by provider=ollama ollamaMs=${ollamaMs}`
    );
    return { content, provider: 'ollama', ollamaMs };
  } catch (ollamaError) {
    const ollamaMs = Math.round(performance.now() - ollamaStart);
    const reason =
      ollamaError instanceof RecoverableProviderError
        ? ollamaError.reason
        : 'Unknown error';
    console.warn(
      `[Chatbot AI] Primary provider=ollama failed (${reason}, ${ollamaMs}ms); attempting fallback provider=groq`
    );

    const groqStart = performance.now();
    try {
      const content = await requestGroqCompletion({
        messages: params.messages,
        timeoutMs: params.groqTimeoutMs,
      });
      const groqMs = Math.round(performance.now() - groqStart);
      console.info(
        `[Chatbot AI] Response generated by provider=groq groqMs=${groqMs}`
      );
      return { content, provider: 'groq', ollamaMs, groqMs };
    } catch (groqError) {
      const groqMs = Math.round(performance.now() - groqStart);
      const groqReason =
        groqError instanceof RecoverableProviderError
          ? groqError.reason
          : 'Unknown error';
      console.error(
        `[Chatbot AI] Both providers failed (ollama: ${reason} ${ollamaMs}ms; groq: ${groqReason} ${groqMs}ms)`
      );
      throw groqError;
    }
  }
}
