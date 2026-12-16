import type { UserRole } from '../../types/auth';
import { ChatHeader } from './ChatHeader';
import { ChatInput } from './ChatInput';
import { ChatMessages } from './ChatMessages';
import type {
  ChatMessage,
  MascotExpression,
  SpeechLanguage,
  VoiceInputCapability,
  VoiceOutputCapability,
} from './chatbot.types';

export interface ChatWindowProps {
  expression: MascotExpression;
  language: SpeechLanguage;
  onChangeLanguage: (lang: SpeechLanguage) => void;
  messages: ChatMessage[];
  inputValue: string;
  onChangeInput: (val: string) => void;
  onSendMessage: (overrideText?: string) => void;
  isThinking: boolean;
  isListening: boolean;
  isTranscribing?: boolean;
  isSpeechRecognitionSupported: boolean;
  speechError: string | null;
  voiceInputCapability?: VoiceInputCapability;
  voiceOutputCapability?: VoiceOutputCapability;
  onToggleListening: () => void;
  isSpeaking: boolean;
  isSpeechSynthSupported: boolean;
  isMuted: boolean;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onToggleMute: () => void;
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
  onClearConversation: () => void;
  onNavigateRoute: (route: string) => void;
  onClose: () => void;
  role?: UserRole;
}

export function ChatWindow({
  expression,
  language,
  onChangeLanguage,
  messages,
  inputValue,
  onChangeInput,
  onSendMessage,
  isThinking,
  isListening,
  isTranscribing = false,
  isSpeechRecognitionSupported,
  speechError,
  voiceInputCapability,
  voiceOutputCapability,
  onToggleListening,
  isSpeaking,
  isSpeechSynthSupported,
  isMuted,
  autoSpeak,
  onToggleAutoSpeak,
  onToggleMute,
  onSpeakMessage,
  onStopSpeaking,
  onAcceptDescriptionDraft,
  onRejectDescriptionDraft,
  onConfirmSubmission,
  onCancelSubmissionConfirm,
  onRetryError,
  onRefreshError,
  onSignIn,
  onClearConversation,
  onNavigateRoute,
  onClose,
  role,
}: ChatWindowProps) {
  return (
    <section
      role="dialog"
      aria-label="HRIDAYA Assistant Chat"
      aria-modal="false"
      className="flex h-[min(34rem,calc(100dvh-11rem))] max-h-[calc(100dvh-7rem-env(safe-area-inset-top,0px))] w-[min(23.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_20px_50px_rgba(43,26,18,0.25)]"
    >
      <ChatHeader
        expression={expression}
        language={language}
        onChangeLanguage={onChangeLanguage}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        onClearConversation={onClearConversation}
        onClose={onClose}
      />

      <ChatMessages
        messages={messages}
        isThinking={isThinking}
        isSpeaking={isSpeaking}
        isSpeechSupported={isSpeechSynthSupported}
        isMuted={isMuted}
        role={role}
        onSelectSuggestion={(q) => onSendMessage(q)}
        onNavigateRoute={onNavigateRoute}
        onSpeakMessage={onSpeakMessage}
        onStopSpeaking={onStopSpeaking}
        onAcceptDescriptionDraft={onAcceptDescriptionDraft}
        onRejectDescriptionDraft={onRejectDescriptionDraft}
        onConfirmSubmission={onConfirmSubmission}
        onCancelSubmissionConfirm={onCancelSubmissionConfirm}
        onRetryError={onRetryError}
        onRefreshError={onRefreshError}
        onSignIn={onSignIn}
      />

      <ChatInput
        value={inputValue}
        onChange={onChangeInput}
        onSubmit={() => onSendMessage()}
        isThinking={isThinking}
        isListening={isListening}
        isTranscribing={isTranscribing}
        isSpeechSupported={isSpeechRecognitionSupported}
        speechError={speechError}
        voiceInputCapability={voiceInputCapability}
        voiceOutputCapability={voiceOutputCapability}
        onToggleListening={onToggleListening}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={onToggleAutoSpeak}
        isSpeechSynthSupported={isSpeechSynthSupported}
      />
    </section>
  );
}
