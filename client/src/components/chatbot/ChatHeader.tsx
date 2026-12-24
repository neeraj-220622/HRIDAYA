import { RotateCcw, Square, Volume2, VolumeX, X } from 'lucide-react';
import { Mascot } from './Mascot';
import {
  SPEECH_LANGUAGE_OPTIONS,
  type MascotExpression,
  type SpeechLanguage,
} from './chatbot.types';

export interface ChatHeaderProps {
  expression: MascotExpression;
  language: SpeechLanguage;
  onChangeLanguage: (lang: SpeechLanguage) => void;
  isMuted: boolean;
  isAudioActive?: boolean;
  onStopAudio?: () => void;
  onToggleMute: () => void;
  onClearConversation: () => void;
  onClose: () => void;
}

export function ChatHeader({
  expression,
  language,
  onChangeLanguage,
  isMuted,
  isAudioActive = false,
  onStopAudio,
  onToggleMute,
  onClearConversation,
  onClose,
}: ChatHeaderProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#EBD4C6] bg-[#3A2016] px-3.5 py-2.5 text-[#FCF4EE]">
      <div className="flex min-w-0 items-center gap-2.5">
        <Mascot expression={expression} size="sm" />
        <div className="min-w-0">
          <h2 className="truncate font-display text-base leading-tight text-[#FCF4EE]">
            HRIDAYA Assistant
          </h2>
          <p className="truncate text-[10px] font-medium text-[#E9B68F]">
            Multilingual Companion
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <label className="sr-only" htmlFor="hridaya-chat-language">
          Speech and assistant language
        </label>
        <select
          id="hridaya-chat-language"
          value={language}
          onChange={(e) => onChangeLanguage(e.target.value as SpeechLanguage)}
          title="Select speech language"
          className="h-7 cursor-pointer rounded-full border border-[#E9B68F]/40 bg-[#4D2C20] px-2 text-[10px] font-bold text-[#FCF4EE] focus:outline-none focus:ring-1 focus:ring-[#E9B68F]"
        >
          {SPEECH_LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {opt.shortLabel}
            </option>
          ))}
        </select>

        {isAudioActive && onStopAudio && (
          <button
            type="button"
            onClick={onStopAudio}
            title="Stop audio playback"
            aria-label="Stop audio playback"
            className="inline-flex h-7 items-center gap-1 cursor-pointer rounded-full bg-[#B85F38] px-2 text-[10px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#9D4E2B]"
          >
            <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          title={isMuted ? 'Unmute voice responses' : 'Mute voice responses'}
          aria-label={isMuted ? 'Unmute voice responses' : 'Mute voice responses'}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#E9B68F] transition-colors hover:bg-white/10 hover:text-[#FCF4EE]"
        >
          {isMuted ? (
            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onClearConversation}
          title="Clear conversation"
          aria-label="Clear conversation"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#E9B68F] transition-colors hover:bg-white/10 hover:text-[#FCF4EE]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Close assistant"
          aria-label="Close assistant"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#E9B68F] transition-colors hover:bg-white/10 hover:text-[#FCF4EE]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
