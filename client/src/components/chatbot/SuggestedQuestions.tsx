import type { UserRole } from '../../types/auth';

const ROLE_QUESTIONS: Record<string, readonly string[]> = {
  DONOR: [
    'How can I donate food?',
    'How do I find nearby institutions?',
    'How can I track my donation?',
  ],
  COMMUNITY_REPRESENTATIVE: [
    'How do I coordinate a community drive?',
    'How do I find nearby institutions?',
    'How can I track my donation?',
  ],
  INSTITUTION_REPRESENTATIVE: [
    'How do I publish a need?',
    'How do I manage incoming contributions?',
    'How can I confirm a receipt?',
  ],
  RESTAURANT_REPRESENTATIVE: [
    'How do I publish surplus food?',
    'What are the food eligibility requirements?',
    'How can I track my food offer?',
  ],
};

export interface SuggestedQuestionsProps {
  role?: UserRole;
  disabled?: boolean;
  onSelect: (question: string) => void;
}

export function SuggestedQuestions({
  role,
  disabled = false,
  onSelect,
}: SuggestedQuestionsProps) {
  const questions = (role && ROLE_QUESTIONS[role]) || ROLE_QUESTIONS.DONOR;

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A5C]">
        Suggested questions
      </p>
      <div className="flex flex-wrap gap-1.5">
        {questions.map((question) => (
          <button
            key={question}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(question)}
            className="cursor-pointer rounded-full border border-[#EBD4C6] bg-[#F6E8DF] px-3 py-1 text-left text-[11px] font-semibold text-[#3A2016] transition-colors hover:border-[#B85F38] hover:bg-[#F2D9C9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {question}
          </button>
        ))}
      </div>
    </div>
  );
}
