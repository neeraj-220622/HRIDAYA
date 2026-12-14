import { useEffect, useRef } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Square, Volume2 } from 'lucide-react';
import type { UserRole } from '../../types/auth';
import { SuggestedQuestions } from './SuggestedQuestions';
import type { ChatMessage } from './chatbot.types';

export interface ChatMessagesProps {
  messages: ChatMessage[];
  isThinking: boolean;
  isSpeaking: boolean;
  isSpeechSupported: boolean;
  isMuted: boolean;
  role?: UserRole;
  onSelectSuggestion: (question: string) => void;
  onNavigateRoute: (route: string) => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
}

export function ChatMessages({
  messages,
  isThinking,
  isSpeaking,
  isSpeechSupported,
  isMuted,
  role,
  onSelectSuggestion,
  onNavigateRoute,
  onSpeakMessage,
  onStopSpeaking,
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
        const missingCount = msg.missingFields?.length ?? 0;

        return (
          <div
            key={msg.id}
            className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-xs ${
                isUser
                  ? 'rounded-br-sm bg-[#3A2016] text-[#FCF4EE]'
                  : msg.isError
                    ? 'rounded-bl-sm border border-[#A8382A]/30 bg-[#FDECEA] text-[#A8382A]'
                    : 'rounded-bl-sm border border-[#EBD4C6] bg-[#F6E8DF] text-[#2B1A12]'
              }`}
            >
              <p className="whitespace-pre-wrap break-words">{msg.content}</p>

              {!isUser && filledCount > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {msg.fieldUpdates!.map((upd) => (
                    <span
                      key={upd.field}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#1E4620]"
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                      {upd.field}: {String(upd.value ?? 'cleared')}
                    </span>
                  ))}
                </div>
              )}

              {!isUser && msg.formId && missingCount === 0 && msg.action === 'FORM_READY' && (
                <p className="mt-1.5 text-[10px] font-semibold text-[#1E4620]">
                  Form is ready for your review. Click Submit on the form to confirm.
                </p>
              )}

              {!isUser && msg.route && (
                <button
                  type="button"
                  onClick={() => onNavigateRoute(msg.route!)}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#B85F38] px-3 py-1 text-[11px] font-semibold text-[#FCF4EE] transition-colors hover:bg-[#3A2016]"
                >
                  <span>Open page</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}

              {!isUser && !msg.isError && isSpeechSupported && !isMuted && (
                <div className="mt-1.5 flex items-center justify-end">
                  {isSpeaking ? (
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#8F4322] hover:text-[#3A2016]"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      Stop reading
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg.content)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-[#8A6A5C] hover:text-[#3A2016]"
                    >
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      Listen
                    </button>
                  )}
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
