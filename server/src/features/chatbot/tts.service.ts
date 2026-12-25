import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { ChatbotLanguage } from './chatbot.validator';

const CHARVI_VOICE = 'charvi' as const;
const TTS_RATE_LIMIT_WINDOW_MS = 60_000;
const TTS_RATE_LIMIT_MAX_REQUESTS = 30;
const ttsUserTimestamps = new Map<string, number[]>();

export function resetTtsRateLimiter(): void {
  ttsUserTimestamps.clear();
}

export function enforceTtsRateLimit(
  userId: string,
  nowMs = Date.now(),
  maxRequests = TTS_RATE_LIMIT_MAX_REQUESTS,
  windowMs = TTS_RATE_LIMIT_WINDOW_MS
): void {
  const existing = ttsUserTimestamps.get(userId) ?? [];
  const recent = existing.filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= maxRequests) {
    ttsUserTimestamps.set(userId, recent);
    throw new AppError(
      'Too many audio requests. Please wait a moment before trying again.',
      429,
      'TTS_RATE_LIMITED'
    );
  }
  recent.push(nowMs);
  ttsUserTimestamps.set(userId, recent);
}

/**
 * Strips lightweight markdown symbols that degrade TTS pronunciation while
 * preserving English, Hindi (Devanagari), and Telugu scripts intact.
 */
function prepareTextForTts(text: string): string {
  return text
    .replace(/[*_`~#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function checkMithiTtsHealth(timeoutMs = 3000): Promise<{
  available: boolean;
  voice: typeof CHARVI_VOICE;
}> {
  const baseUrl = (
    process.env.MITHI_TTS_URL?.trim() || env.MITHI_TTS_URL
  ).replace(/\/+$/, '');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    return {
      available: response.ok,
      voice: CHARVI_VOICE,
    };
  } catch {
    return {
      available: false,
      voice: CHARVI_VOICE,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesizeSpeechWithCharvi(params: {
  userId: string;
  text: string;
  language: ChatbotLanguage;
  timeoutMs?: number;
}): Promise<{ audioBuffer: Buffer; contentType: string; ttsMs: number }> {
  enforceTtsRateLimit(params.userId);

  const cleanedText = prepareTextForTts(params.text);
  if (!cleanedText) {
    throw new AppError('Text cannot be empty.', 400, 'TTS_INVALID_TEXT');
  }

  const baseUrl = (
    process.env.MITHI_TTS_URL?.trim() || env.MITHI_TTS_URL
  ).replace(/\/+$/, '');
  const timeoutMs = params.timeoutMs ?? env.MITHI_TTS_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = performance.now();

  try {
    const response = await fetch(`${baseUrl}/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: cleanedText,
        language: params.language,
        voice: CHARVI_VOICE,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(
        `[Chatbot TTS] Mithi TTS returned HTTP ${response.status} for language=${params.language}`
      );
      throw new AppError(
        'Audio playback is currently unavailable.',
        503,
        'TTS_UNAVAILABLE'
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);
    const contentType = (response.headers.get('content-type') || 'audio/wav').toLowerCase();
    const hasRiffHeader =
      audioBuffer.length >= 12 &&
      audioBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      audioBuffer.subarray(8, 12).toString('ascii') === 'WAVE';

    if (
      audioBuffer.length < 44 ||
      contentType.includes('json') ||
      contentType.includes('text/html') ||
      !hasRiffHeader
    ) {
      console.warn(
        `[Chatbot TTS] Invalid audio payload from Mithi (status=${response.status}, contentType=${contentType}, bytes=${audioBuffer.length}, riff=${hasRiffHeader})`
      );
      throw new AppError(
        'Audio playback is currently unavailable.',
        502,
        'TTS_INVALID_AUDIO'
      );
    }

    const ttsMs = Math.round(performance.now() - startedAt);
    console.info(
      `[Chatbot TTS] Synthesized WAV via Mithi voice=${CHARVI_VOICE} language=${params.language} bytes=${audioBuffer.length} ttsMs=${ttsMs}`
    );

    return {
      audioBuffer,
      contentType: contentType.includes('audio/') ? contentType : 'audio/wav',
      ttsMs,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const isAbort =
      error instanceof Error &&
      (error.name === 'AbortError' || /abort|timeout/i.test(error.message));
    console.warn(
      `[Chatbot TTS] Mithi TTS request failed (${isAbort ? 'timeout' : 'unavailable'})`
    );
    throw new AppError(
      'Audio playback is currently unavailable.',
      isAbort ? 504 : 503,
      isAbort ? 'TTS_TIMEOUT' : 'TTS_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timer);
  }
}
