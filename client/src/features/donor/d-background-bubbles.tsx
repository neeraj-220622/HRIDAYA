interface BubbleSpec {
  className: string;
  animationClass: string;
  delay: string;
  duration?: string;
}

const DONOR_BUBBLES: ReadonlyArray<BubbleSpec> = [
  {
    className:
      '-top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/70 sm:h-96 sm:w-96',
    animationClass: 'donor-bubble-float-c',
    delay: '0s',
  },
  {
    className:
      '-bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/80 sm:h-80 sm:w-80',
    animationClass: 'donor-bubble-float-b',
    delay: '-3s',
  },
  {
    className:
      'top-[12%] left-[6%] h-14 w-14 rounded-full bg-[#E9B68F]/35 sm:h-20 sm:w-20',
    animationClass: 'donor-bubble-float-a',
    delay: '-1.5s',
  },
  {
    className:
      'top-[24%] right-[10%] h-10 w-10 rounded-full bg-[#C26A3F]/20 sm:h-14 sm:w-14',
    animationClass: 'donor-bubble-float-b',
    delay: '-4s',
  },
  {
    className:
      'top-[48%] left-[14%] h-8 w-8 rounded-full bg-[#B85F38]/18 sm:h-12 sm:w-12',
    animationClass: 'donor-bubble-float-b',
    delay: '-6s',
    duration: '14s',
  },
  {
    className:
      'top-[55%] right-[18%] h-20 w-20 rounded-[48%_52%_44%_56%] bg-[#E9B68F]/30 sm:h-28 sm:w-28',
    animationClass: 'donor-bubble-float-a',
    delay: '-2.5s',
    duration: '17s',
  },
  {
    className:
      'top-[74%] left-[28%] h-12 w-12 rounded-full bg-[#EBC9B4]/65 sm:h-16 sm:w-16',
    animationClass: 'donor-bubble-float-c',
    delay: '-5s',
  },
  {
    className:
      'bottom-[14%] right-[7%] h-16 w-16 rounded-full bg-[#C26A3F]/18 sm:h-24 sm:w-24',
    animationClass: 'donor-bubble-float-a',
    delay: '-7.5s',
    duration: '15s',
  },
  {
    className:
      'top-[8%] left-[44%] h-7 w-7 rounded-full bg-[#B85F38]/20 sm:h-9 sm:w-9',
    animationClass: 'donor-bubble-float-b',
    delay: '-2s',
    duration: '11s',
  },
];

/** Decorative ambient floating bubbles rendered behind donor workspace and onboarding pages. */
export function DonorBackgroundBubbles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {DONOR_BUBBLES.map((bubble, idx) => (
        <div
          key={idx}
          style={{
            animationDelay: bubble.delay,
            ...(bubble.duration ? { animationDuration: bubble.duration } : {}),
          }}
          className={`absolute ${bubble.animationClass} ${bubble.className}`}
        />
      ))}
    </div>
  );
}
