import type { UserRole } from '../../types/auth';
import { ChatHeader } from './ChatHeader';
import { ChatInput } from './ChatInput';
import { ChatMessages } from './ChatMessages';
import type {
  ChatbotLanguage,
  ChatMessage,
  ClientChatAction,
  MascotExpression,
  SpeechLanguage,
} from './chatbot.types';
import type { AudioPlaybackError } from './useSpeechSynthesis';

export interface ChatWindowProps {
  expression: MascotExpression;
  language: SpeechLanguage;
  onChangeLanguage: (lang: SpeechLanguage) => void;
  messages: ChatMessage[];
  inputValue: string;
  onChangeInput: (val: string) => void;
  onSendMessage: (overrideText?: string) => void;
  onClientAction: (action: ClientChatAction, label: string, messageId: string) => void;
  isThinking: boolean;
  isListening: boolean;
  isSpeechRecognitionSupported: boolean;
  speechError: string | null;
  onToggleListening: () => void;
  isSpeaking: boolean;
  isLoadingAudio: boolean;
  activeAudioMessageId: string | null;
  audioError: AudioPlaybackError | null;
  isSpeechSynthSupported: boolean;
  isMuted: boolean;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  onToggleMute: () => void;
  onSpeakMessage: (
    text: string,
    language?: ChatbotLanguage,
    messageId?: string
  ) => void;
  onStopSpeaking: () => void;
  onRetryAudio: () => void;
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
  onClientAction,
  isThinking,
  isListening,
  isSpeechRecognitionSupported,
  speechError,
  onToggleListening,
  isSpeaking,
  isLoadingAudio,
  activeAudioMessageId,
  audioError,
  isSpeechSynthSupported,
  isMuted,
  autoSpeak,
  onToggleAutoSpeak,
  onToggleMute,
  onSpeakMessage,
  onStopSpeaking,
  onRetryAudio,
  onClearConversation,
  onNavigateRoute,
  onClose,
  role,
}: ChatWindowProps) {
  return (
    <section
      role="dialog"
      aria-label="HRIDAYA Assistant Chat"
      className="flex h-[min(32rem,calc(100dvh-10.5rem))] w-[min(23.5rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[24px] border border-[#EBD4C6] bg-[#FCF4EE] shadow-[0_20px_50px_rgba(43,26,18,0.25)] lg:h-[min(34rem,calc(100dvh-7.5rem))]"
    >
      <ChatHeader
        expression={expression}
        language={language}
        onChangeLanguage={onChangeLanguage}
        isMuted={isMuted}
        isAudioActive={isSpeaking || isLoadingAudio}
        onStopAudio={onStopSpeaking}
        onToggleMute={onToggleMute}
        onClearConversation={onClearConversation}
        onClose={onClose}
      />

      <ChatMessages
        messages={messages}
        isThinking={isThinking}
        isSpeaking={isSpeaking}
        isLoadingAudio={isLoadingAudio}
        activeAudioMessageId={activeAudioMessageId}
        audioError={audioError}
        isSpeechSupported={isSpeechSynthSupported}
        isMuted={isMuted}
        role={role}
        onSelectSuggestion={(q) => onSendMessage(q)}
        onClientAction={onClientAction}
        onRetryMessage={(q) => onSendMessage(q)}
        onNavigateRoute={onNavigateRoute}
        onSpeakMessage={onSpeakMessage}
        onStopSpeaking={onStopSpeaking}
        onRetryAudio={onRetryAudio}
      />

      <ChatInput
        value={inputValue}
        onChange={onChangeInput}
        onSubmit={() => onSendMessage()}
        isThinking={isThinking}
        isListening={isListening}
        isSpeechSupported={isSpeechRecognitionSupported}
        speechError={speechError}
        onToggleListening={onToggleListening}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={onToggleAutoSpeak}
        isSpeechSynthSupported={isSpeechSynthSupported}
      />
    </section>
  );
}
