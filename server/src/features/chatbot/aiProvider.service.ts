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

/**
 * Pre-warms the local Ollama Qwen model in memory on server startup so the
 * first interactive chatbot message avoids cold-start model load latency.
 */
export async function warmUpOllamaModel(): Promise<void> {
  const baseUrl = (
    process.env.OLLAMA_BASE_URL?.trim() || env.OLLAMA_BASE_URL
  ).replace(/\/+$/, '');
  const model = process.env.OLLAMA_MODEL?.trim() || env.OLLAMA_MODEL;
  if (!baseUrl || !model) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  const startedAt = performance.now();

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
    if (response.ok) {
      console.info(
        `[Chatbot AI] Warmed up Ollama model=${model} in ${Math.round(performance.now() - startedAt)}ms`
      );
    }
  } catch {
    console.info('[Chatbot AI] Ollama warm-up skipped (service not reachable yet)');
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
      throw new RecoverableProviderError({
        provider: 'ollama',
        isTimeout: false,
        reason: `HTTP ${response.status}`,
      });
    }

    const payload = (await response.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const content = payload.message?.content ?? payload.response;
    if (typeof content !== 'string' || !content.trim()) {
      throw new RecoverableProviderError({
        provider: 'ollama',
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
    throw new RecoverableProviderError({
      provider: 'ollama',
      isTimeout,
      reason: isTimeout ? 'Request timed out' : 'Service unreachable',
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
