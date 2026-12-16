import { type FormEvent } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import type {
  VoiceInputCapability,
  VoiceOutputCapability,
} from './chatbot.types';

export interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isThinking: boolean;
  isListening: boolean;
  isTranscribing?: boolean;
  isSpeechSupported: boolean;
  speechError: string | null;
  voiceInputCapability?: VoiceInputCapability;
  voiceOutputCapability?: VoiceOutputCapability;
  onToggleListening: () => void;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  isSpeechSynthSupported: boolean;
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  isThinking,
  isListening,
  isTranscribing = false,
  isSpeechSupported,
  speechError,
  voiceInputCapability,
  voiceOutputCapability,
  onToggleListening,
  autoSpeak,
  onToggleAutoSpeak,
  isSpeechSynthSupported,
}: ChatInputProps) {
  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!value.trim() || isThinking || isTranscribing) return;
    onSubmit();
  };

  const micHint = !isSpeechSupported
    ? 'Voice input unavailable in this browser'
    : isTranscribing
      ? 'Transcribing recorded audio...'
      : isListening
        ? voiceInputCapability?.mode === 'server_fallback'
          ? 'Stop recording and transcribe'
          : 'Stop listening'
        : voiceInputCapability?.detail ?? 'Speak your question';

  return (
    <div className="shrink-0 border-t border-[#EBD4C6] bg-[#FCF4EE] px-3 py-2.5">
      {speechError && (
        <p
          role="alert"
          className="mb-2 rounded-xl border border-[#A8382A]/30 bg-[#FDECEA] px-2.5 py-1.5 text-[11px] font-medium text-[#A8382A]"
        >
          {speechError}
        </p>
      )}

      {(voiceInputCapability || voiceOutputCapability) && (
        <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#8A6A5C]">
          {voiceInputCapability && (
            <span title={voiceInputCapability.detail}>
              {voiceInputCapability.label}
            </span>
          )}
          {voiceOutputCapability && (
            <span title={voiceOutputCapability.detail}>
              · {voiceOutputCapability.label}
            </span>
          )}
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleListening}
          disabled={isThinking || isTranscribing}
          title={micHint}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            isListening
              ? 'border-[#B85F38] bg-[#B85F38] text-[#FCF4EE]'
              : 'border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] hover:bg-[#F2D9C9]'
          }`}
        >
          {isListening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <input
          type="text"
          value={value}
          autoFocus
          aria-label="Message HRIDAYA Assistant"
          onChange={(e) => onChange(e.target.value)}
          maxLength={1000}
          placeholder={
            isTranscribing
              ? 'Transcribing voice...'
              : isListening
                ? voiceInputCapability?.mode === 'server_fallback'
                  ? 'Recording... click mic to finish'
                  : 'Listening...'
                : 'Ask in English, Telugu, or Hindi...'
          }
          disabled={isThinking}
          className="h-9 min-w-0 flex-1 rounded-full border border-[#D9BFA9] bg-[#F6E8DF]/65 px-3.5 text-xs text-[#2B1A12] placeholder:text-[#8A6A5C] focus:border-[#B85F38] focus:bg-[#FCF4EE] focus:outline-none disabled:opacity-60"
        />

        <button
          type="submit"
          disabled={!value.trim() || isThinking || isTranscribing}
          aria-label="Send message"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#3A2016] text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>

      {isSpeechSynthSupported && (
        <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[10px] text-[#8A6A5C]">
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={onToggleAutoSpeak}
            className="h-3 w-3 accent-[#B85F38]"
          />
          <span>
            Read replies aloud automatically
            {voiceOutputCapability && !voiceOutputCapability.available && !voiceOutputCapability.loading
              ? ' (no voice for selected language — text still works)'
              : ''}
          </span>
        </label>
      )}
    </div>
  );
}
