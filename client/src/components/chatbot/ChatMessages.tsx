import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Loader2,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type { UserRole } from '../../types/auth';
import { SuggestedQuestions } from './SuggestedQuestions';
import type {
  ChatbotLanguage,
  ChatMessage,
  ClientChatAction,
} from './chatbot.types';
import type { AudioPlaybackError } from './useSpeechSynthesis';

export interface ChatMessagesProps {
  messages: ChatMessage[];
  isThinking: boolean;
  isSpeaking: boolean;
  isLoadingAudio: boolean;
  activeAudioMessageId: string | null;
  audioError: AudioPlaybackError | null;
  isSpeechSupported: boolean;
  isMuted: boolean;
  role?: UserRole;
  onSelectSuggestion: (question: string) => void;
  onClientAction: (action: ClientChatAction, label: string, messageId: string) => void;
  onRetryMessage: (text: string) => void;
  onNavigateRoute: (route: string) => void;
  onSpeakMessage: (
    text: string,
    language?: ChatbotLanguage,
    messageId?: string
  ) => void;
  onStopSpeaking: () => void;
  onRetryAudio: () => void;
}

export function ChatMessages({
  messages,
  isThinking,
  isSpeaking,
  isLoadingAudio,
  activeAudioMessageId,
  audioError,
  isSpeechSupported,
  isMuted,
  role,
  onSelectSuggestion,
  onClientAction,
  onRetryMessage,
  onNavigateRoute,
  onSpeakMessage,
  onStopSpeaking,
  onRetryAudio,
}: ChatMessagesProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  const showSuggestions = messages.length <= 1 && !isThinking;

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3 text-xs">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const filledCount = msg.fieldUpdates?.length ?? 0;
        const isThisMessageSpeaking =
          isSpeaking && activeAudioMessageId === msg.id;
        const isThisMessageLoadingAudio =
          isLoadingAudio && activeAudioMessageId === msg.id;
        const msgAudioError =
          audioError && audioError.messageId === msg.id ? audioError : null;
        const showConfirmFillButtons =
          !isUser && msg.action === 'CONFIRM_FILL' && !msg.actionResolved;
        const showSwitchButtons =
          !isUser && msg.action === 'CONFIRM_SWITCH' && !msg.actionResolved;

        return (
          <div
            key={msg.id}
            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-xs transition-opacity ${
                isUser
                  ? 'rounded-br-sm bg-[#3A2016] text-[#FCF4EE]'
                  : msg.isError
                    ? 'rounded-bl-sm border border-[#A8382A]/30 bg-[#FDECEA] text-[#A8382A]'
                    : 'rounded-bl-sm border border-[#EBD4C6] bg-[#F6E8DF] text-[#2B1A12]'
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{msg.content}</p>

              {!isUser &&
                msg.draftSummary &&
                msg.draftSummary.length > 0 &&
                msg.action === 'CONFIRM_FILL' && (
                  <div className="mt-2 space-y-1 rounded-xl border border-[#D9BFA9] bg-[#FCF4EE] p-2.5 text-[11px]">
                    <div className="flex items-center gap-1 font-bold text-[#3A2016]">
                      <ClipboardCheck className="h-3.5 w-3.5 text-[#B85F38]" aria-hidden="true" />
                      <span>Prepared Form Summary</span>
                    </div>
                    <dl className="space-y-0.5 text-[10px]">
                      {msg.draftSummary.map((item) => (
                        <div key={item.field} className="flex justify-between gap-2">
                          <dt className="text-[#8A6A5C]">{item.label}:</dt>
                          <dd className="text-right font-semibold text-[#2B1A12]">
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

              {showConfirmFillButtons && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() =>
                      onClientAction('CONFIRM_FILL', 'Yes, fill the form', msg.id)
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#3A2016] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38] disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Yes, fill the form</span>
                  </button>
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() =>
                      onClientAction('EDIT_DRAFT', 'Let me edit', msg.id)
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D9BFA9] bg-[#FCF4EE] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-50"
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    <span>Let me edit</span>
                  </button>
                </div>
              )}

              {showSwitchButtons && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() =>
                      onClientAction('CONFIRM_SWITCH', 'Yes, switch form', msg.id)
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#B85F38] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016] disabled:opacity-50"
                  >
                    <span>Switch form</span>
                  </button>
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() =>
                      onClientAction('KEEP_CURRENT_DRAFT', 'Keep current draft', msg.id)
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D9BFA9] bg-[#FCF4EE] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] transition-colors hover:bg-[#F2D9C9] disabled:opacity-50"
                  >
                    <span>Keep current</span>
                  </button>
                </div>
              )}

              {!isUser && msg.populationPending && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#D9BFA9] bg-[#FCF4EE] px-2.5 py-0.5 text-[10px] font-semibold text-[#8A6A5C]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#B85F38]" aria-hidden="true" />
                  <span>Populating form fields...</span>
                </div>
              )}

              {!isUser && msg.populationFailed && (
                <div className="mt-2 rounded-xl border border-[#A8382A]/30 bg-[#FDECEA] px-2.5 py-1.5 text-[10px] font-semibold text-[#A8382A]">
                  {msg.patchErrorMessage ??
                    'Could not confirm automatic form population. Please open the form and verify your fields.'}
                </div>
              )}

              {!isUser && msg.populationVerified && filledCount > 0 && (
                <div className="mt-2 space-y-1.5">
                  <div className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#1E4620]">
                    <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      Form populated (
                      {msg.appliedFields && msg.appliedFields.length > 0
                        ? msg.appliedFields.join(', ')
                        : `${filledCount} fields`}
                      ) — review before submitting
                    </span>
                  </div>
                </div>
              )}

              {!isUser && msg.route && msg.populateConfirmed && (
                <button
                  type="button"
                  onClick={() => onNavigateRoute(msg.route!)}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3A2016] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#B85F38]"
                >
                  <span>Review form</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}

              {!isUser && msg.route && !msg.populateConfirmed && (
                <button
                  type="button"
                  onClick={() => onNavigateRoute(msg.route!)}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#B85F38] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016]"
                >
                  <span>Open page</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}

              {!isUser && msg.isError && msg.retryPrompt && (
                <div className="mt-2 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={isThinking}
                    onClick={() => onRetryMessage(msg.retryPrompt!)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#A8382A]/35 bg-white/70 px-2.5 py-1 text-[10px] font-semibold text-[#A8382A] transition-colors hover:bg-white disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}

              {!isUser && !msg.isError && isSpeechSupported && !isMuted && (
                <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2">
                  {isThisMessageLoadingAudio ? (
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#8F4322] hover:text-[#3A2016]"
                    >
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      <span>Preparing audio... (Stop)</span>
                    </button>
                  ) : isThisMessageSpeaking ? (
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#8F4322] hover:text-[#3A2016]"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      <span>Stop audio</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakMessage(msg.content, msg.language, msg.id)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>Listen</span>
                    </button>
                  )}
                </div>
              )}

              {!isUser && msgAudioError && (
                <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[#D9BFA9] bg-[#FCF4EE] px-2 py-1 text-[10px] text-[#8A6A5C]">
                  <span>{msgAudioError.message}</span>
                  <button
                    type="button"
                    onClick={onRetryAudio}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold text-[#B85F38] hover:text-[#3A2016]"
                  >
                    <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {isThinking && (
        <div className="flex items-start">
          <div
            role="status"
            className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#EBD4C6] bg-[#F6E8DF] px-3.5 py-2 text-xs text-[#8A6A5C]"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B85F38]" aria-hidden="true" />
            <span>Thinking...</span>
          </div>
        </div>
      )}

      {showSuggestions && (
        <div className="pt-1">
          <SuggestedQuestions
            role={role}
            disabled={isThinking}
            onSelect={onSelectSuggestion}
          />
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
