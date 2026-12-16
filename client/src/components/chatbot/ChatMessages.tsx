import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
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
  onAcceptDescriptionDraft: (
    messageId: string,
    formId: string,
    field: string,
    value: string
  ) => void;
  onRejectDescriptionDraft: (messageId: string) => void;
  onConfirmSubmission: (messageId: string, formId: string) => void;
  onCancelSubmissionConfirm: (messageId: string) => void;
  onRetryError: (messageId: string) => void;
  onRefreshError: (messageId: string) => void;
  onSignIn: () => void;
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
  onAcceptDescriptionDraft,
  onRejectDescriptionDraft,
  onConfirmSubmission,
  onCancelSubmissionConfirm,
  onRetryError,
  onRefreshError,
  onSignIn,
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

              {msg.errorRecovery && (
                <div
                  className="mt-2 flex flex-wrap gap-2"
                  aria-label="Assistant recovery actions"
                >
                  {msg.errorRecovery.retry && (
                    <button
                      type="button"
                      disabled={isThinking}
                      onClick={() => onRetryError(msg.id)}
                      className="cursor-pointer rounded-full bg-[#3A2016] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE] disabled:cursor-wait disabled:opacity-55"
                    >
                      {isThinking && msg.isError ? 'Retrying…' : 'Retry'}
                    </button>
                  )}
                  {msg.errorRecovery.refresh && (
                    <button
                      type="button"
                      disabled={isThinking}
                      onClick={() => onRefreshError(msg.id)}
                      className="cursor-pointer rounded-full border border-[#D9BFA9] bg-white/70 px-3 py-1.5 text-[11px] font-semibold text-[#3A2016] disabled:cursor-wait disabled:opacity-55"
                    >
                      Refresh connection
                    </button>
                  )}
                  {msg.errorRecovery.signIn && (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="cursor-pointer rounded-full bg-[#3A2016] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE]"
                    >
                      Sign in again
                    </button>
                  )}
                </div>
              )}

              {!isUser && filledCount > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {msg.fieldUpdates!.map((upd) => (
                    <span
                      key={upd.field}
                      className="inline-flex items-center gap-1 rounded-full border border-[#2D6A4F]/30 bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#1E4620]"
                    >
                      <CheckCircle2
                        className="h-2.5 w-2.5"
                        aria-hidden="true"
                      />
                      {upd.field}: {String(upd.value ?? 'cleared')}
                    </span>
                  ))}
                </div>
              )}

              {!isUser && msg.rejectedFields && msg.rejectedFields.length > 0 && (
                <ul
                  role="alert"
                  className="mt-2 space-y-1 text-[10px] font-medium text-[#A8382A]"
                >
                  {msg.rejectedFields.map((item) => (
                    <li key={`${item.field}-${item.reason}`}>
                      {item.field}: {item.reason}
                    </li>
                  ))}
                </ul>
              )}

              {!isUser &&
                msg.formId &&
                missingCount === 0 &&
                msg.action === 'FORM_READY' && (
                  <p className="mt-1.5 text-[10px] font-semibold text-[#1E4620]">
                    Form is ready for your review. Click Submit on the form or ask me to review &amp; submit.
                  </p>
                )}

              {!isUser && msg.reviewSummary && msg.reviewSummary.length > 0 && (
                <ul
                  className="mt-2 list-disc space-y-0.5 pl-4 text-[10px]"
                  aria-label="Form review summary"
                >
                  {msg.reviewSummary.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              )}

              {!isUser && msg.pendingSubmissionConfirm && (
                <div className="mt-2.5 space-y-2 rounded-xl border border-[#B85F38]/35 bg-white/75 p-2.5">
                  {msg.pendingSubmissionConfirm.status === 'pending' && (
                    <>
                      <p className="flex items-center gap-1 text-[10px] font-bold text-[#3A2016]">
                        <ShieldCheck
                          className="h-3.5 w-3.5 text-[#B85F38]"
                          aria-hidden="true"
                        />
                        Final confirmation required before sending to server
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isThinking}
                          onClick={() =>
                            onConfirmSubmission(
                              msg.id,
                              msg.pendingSubmissionConfirm!.formId
                            )
                          }
                          className="cursor-pointer rounded-full bg-[#3A2016] px-3 py-1.5 text-[11px] font-semibold text-[#FCF4EE] hover:bg-[#B85F38] disabled:opacity-50"
                        >
                          Confirm &amp; Submit
                        </button>
                        <button
                          type="button"
                          disabled={isThinking}
                          onClick={() => onCancelSubmissionConfirm(msg.id)}
                          className="cursor-pointer rounded-full border border-[#D9BFA9] bg-[#FCF4EE] px-3 py-1.5 text-[11px] font-semibold text-[#3A2016]"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  )}
                  {msg.pendingSubmissionConfirm.status === 'confirmed' && (
                    <p className="text-[10px] font-semibold text-[#1E4620]">
                      Submission confirmation sent.
                    </p>
                  )}
                  {msg.pendingSubmissionConfirm.status === 'cancelled' && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      Submission cancelled — form values were not submitted.
                    </p>
                  )}
                  {msg.pendingSubmissionConfirm.status === 'superseded' && (
                    <p className="text-[10px] text-[#8A6A5C]">
                      Form values changed after review. Request a fresh review before submitting.
                    </p>
                  )}
                </div>
              )}

              {!isUser &&
                msg.descriptionDraft &&
                msg.formId &&
                msg.descriptionDraftStatus === 'accepted' && (
                  <p className="mt-2 text-[10px] font-semibold text-[#1E4620]">
                    Draft accepted and placed in the form. Review the form before submitting.
                  </p>
                )}

              {!isUser &&
                msg.descriptionDraft &&
                msg.descriptionDraftStatus === 'rejected' && (
                  <p className="mt-2 text-[10px] text-[#8A6A5C]">
                    Draft rejected. The original description remains unchanged.
                  </p>
                )}

              {!isUser &&
                msg.descriptionDraft &&
                msg.descriptionDraftStatus === 'superseded' && (
                  <p className="mt-2 text-[10px] text-[#8A6A5C]">
                    This draft was replaced by your latest instruction.
                  </p>
                )}

              {!isUser &&
                msg.descriptionDraft?.text &&
                msg.formId &&
                !msg.descriptionDraftStatus && (
                  <div className="mt-2 space-y-1.5 rounded-xl border border-[#B85F38]/30 bg-white/70 p-2">
                    <p className="font-semibold">Original</p>
                    <p className="whitespace-pre-wrap">
                      {msg.descriptionDraft.original}
                    </p>
                    <label
                      className="block font-semibold"
                      htmlFor={`draft-${msg.id}`}
                    >
                      Draft (editable)
                    </label>
                    <textarea
                      id={`draft-${msg.id}`}
                      defaultValue={msg.descriptionDraft.text}
                      rows={3}
                      className="w-full rounded-lg border border-[#D9BFA9] bg-white p-2"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          const textarea =
                            event.currentTarget.parentElement
                              ?.previousElementSibling as HTMLTextAreaElement | null;
                          if (textarea)
                            onAcceptDescriptionDraft(
                              msg.id,
                              msg.formId!,
                              msg.descriptionDraft!.field,
                              textarea.value
                            );
                        }}
                        className="cursor-pointer rounded-full bg-[#3A2016] px-3 py-1 text-[10px] font-semibold text-white"
                      >
                        Accept draft
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectDescriptionDraft(msg.id)}
                        className="cursor-pointer rounded-full border border-[#D9BFA9] px-3 py-1 text-[10px] font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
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
                      <Square
                        className="h-2.5 w-2.5 fill-current"
                        aria-hidden="true"
                      />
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
            <Loader2
              className="h-3.5 w-3.5 animate-spin text-[#B85F38]"
              aria-hidden="true"
            />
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
