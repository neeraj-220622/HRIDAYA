import type { ReactNode } from 'react';

export type LandingDoodleSection =
  | 'hero'
  | 'how-it-works'
  | 'categories'
  | 'institutions'
  | 'celebrate'
  | 'cta';

interface DoodleItem {
  className: string;
  animClass: 'hridaya-doodle-float-a' | 'hridaya-doodle-float-b';
  delay: string;
  svg: ReactNode;
}

const STROKE_PRIMARY = '#B85F38';
const STROKE_SECONDARY = '#8A6A5C';
const FILL_PEACH = '#E9B68F';

function HeartHomeDoodle() {
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full" fill="none">
      <path
        d="M22 62 L60 28 L98 62"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 54 V92 H86 V54"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M60 80 C60 80 46 70 46 61 C46 56 50 52 54.5 52 C57.2 52 59.1 53.6 60 55.6 C60.9 53.6 62.8 52 65.5 52 C70 52 74 56 74 61 C74 70 60 80 60 80 Z"
        fill={FILL_PEACH}
        fillOpacity="0.45"
        stroke={STROKE_PRIMARY}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16 32 Q24 22 32 30"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray="3 5"
      />
    </svg>
  );
}

function CaringHandsDoodle() {
  return (
    <svg viewBox="0 0 130 110" className="h-full w-full" fill="none">
      <path
        d="M65 44 C65 44 50 33 50 23 C50 17.5 54.5 13 59.5 13 C62.4 13 64.2 14.7 65 16.8 C65.8 14.7 67.6 13 70.5 13 C75.5 13 80 17.5 80 23 C80 33 65 44 65 44 Z"
        fill={FILL_PEACH}
        fillOpacity="0.45"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
      />
      <path
        d="M20 72 C32 62 46 62 56 70 L68 78 C72 80 76 77 74 73 C71 67 60 63 52 61"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M110 72 C98 62 84 62 74 70 L62 78 C58 80 54 77 56 73"
        stroke={STROKE_SECONDARY}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="34" cy="30" r="3" fill={STROKE_PRIMARY} fillOpacity="0.4" />
      <circle cx="98" cy="28" r="2.5" fill={STROKE_SECONDARY} fillOpacity="0.4" />
    </svg>
  );
}

function WarmMealBowlDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" fill="none">
      <path
        d="M24 56 H96 C94 78 78 90 60 90 C42 90 26 78 24 56 Z"
        fill={FILL_PEACH}
        fillOpacity="0.35"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M44 90 H76" stroke={STROKE_PRIMARY} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M44 44 Q39 34 45 24" stroke={STROKE_SECONDARY} strokeWidth="2" strokeLinecap="round" />
      <path d="M60 40 Q55 30 61 20" stroke={STROKE_PRIMARY} strokeWidth="2" strokeLinecap="round" />
      <path d="M76 44 Q71 34 77 24" stroke={STROKE_SECONDARY} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function FoldedClothesDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" fill="none">
      <path
        d="M40 24 L20 38 L30 50 L40 42 V86 H80 V42 L90 50 L100 38 L80 24 C74 30 66 32 60 32 C54 32 46 30 40 24 Z"
        fill={FILL_PEACH}
        fillOpacity="0.3"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path
        d="M60 58 C60 58 53 53 53 48 C53 45.2 55.2 43 57.8 43 C59 43 59.7 43.8 60 44.8 C60.3 43.8 61 43 62.2 43 C64.8 43 67 45.2 67 48 C67 53 60 58 60 58 Z"
        stroke={STROKE_PRIMARY}
        strokeWidth="1.9"
      />
    </svg>
  );
}

function CareBoxDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" fill="none">
      <rect
        x="26"
        y="40"
        width="68"
        height="50"
        rx="8"
        fill={FILL_PEACH}
        fillOpacity="0.32"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.3"
      />
      <path d="M26 54 H94" stroke={STROKE_PRIMARY} strokeWidth="2.1" />
      <path d="M60 40 V90" stroke={STROKE_PRIMARY} strokeWidth="2.1" />
      <path
        d="M60 40 C50 28 38 30 42 38 C45 42 54 41 60 40 Z"
        stroke={STROKE_SECONDARY}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M60 40 C70 28 82 30 78 38 C75 42 66 41 60 40 Z"
        stroke={STROKE_SECONDARY}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChecklistTrailDoodle() {
  return (
    <svg viewBox="0 0 130 110" className="h-full w-full" fill="none">
      <rect
        x="24"
        y="22"
        width="56"
        height="70"
        rx="10"
        fill={FILL_PEACH}
        fillOpacity="0.25"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
      />
      <path
        d="M36 44 L41 49 L49 39"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M55 44 H69" stroke={STROKE_SECONDARY} strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M36 62 L41 67 L49 57"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M55 62 H69" stroke={STROKE_SECONDARY} strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M84 68 Q106 58 118 36"
        stroke={STROKE_PRIMARY}
        strokeWidth="2"
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DeliveryVanDoodle() {
  return (
    <svg viewBox="0 0 140 100" className="h-full w-full" fill="none">
      <rect
        x="20"
        y="34"
        width="64"
        height="36"
        rx="7"
        fill={FILL_PEACH}
        fillOpacity="0.3"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
      />
      <path
        d="M84 44 H106 L118 56 V70 H84 V44 Z"
        fill={FILL_PEACH}
        fillOpacity="0.22"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="42" cy="74" r="8" fill="#FCF4EE" stroke={STROKE_PRIMARY} strokeWidth="2.2" />
      <circle cx="102" cy="74" r="8" fill="#FCF4EE" stroke={STROKE_PRIMARY} strokeWidth="2.2" />
      <path
        d="M46 49 C46 49 40 45 40 41.5 C40 39.5 41.6 38 43.5 38 C44.6 38 45.5 38.7 46 39.6 C46.5 38.7 47.4 38 48.5 38 C50.4 38 52 39.5 52 41.5 C52 45 46 49 46 49 Z"
        stroke={STROKE_PRIMARY}
        strokeWidth="1.8"
      />
      <path
        d="M10 62 H16 M8 52 H16"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CelebrationDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" fill="none">
      <rect
        x="30"
        y="52"
        width="60"
        height="36"
        rx="8"
        fill={FILL_PEACH}
        fillOpacity="0.35"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.3"
      />
      <path
        d="M30 66 Q40 72 50 66 T70 66 T90 66"
        stroke={STROKE_PRIMARY}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M60 36 V52" stroke={STROKE_PRIMARY} strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M60 22 C55 27 56 34 60 34 C64 34 65 27 60 22 Z"
        fill={FILL_PEACH}
        stroke={STROKE_PRIMARY}
        strokeWidth="1.9"
      />
      <path
        d="M24 30 L28 38 M32 32 L22 36"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M94 28 L98 36 M102 30 L92 34"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function VerificationLeafDoodle() {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" fill="none">
      <path
        d="M60 18 L88 30 V56 C88 74 75 88 60 94 C45 88 32 74 32 56 V30 L60 18 Z"
        fill={FILL_PEACH}
        fillOpacity="0.3"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path
        d="M48 56 L57 65 L74 46"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 82 Q24 68 38 72"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.8"
        strokeDasharray="3 5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CommunityCircleDoodle() {
  return (
    <svg viewBox="0 0 130 110" className="h-full w-full" fill="none">
      <circle cx="42" cy="36" r="9" fill={FILL_PEACH} fillOpacity="0.35" stroke={STROKE_PRIMARY} strokeWidth="2.1" />
      <circle cx="88" cy="36" r="9" fill={FILL_PEACH} fillOpacity="0.35" stroke={STROKE_PRIMARY} strokeWidth="2.1" />
      <circle cx="65" cy="28" r="10" fill={FILL_PEACH} fillOpacity="0.45" stroke={STROKE_PRIMARY} strokeWidth="2.2" />
      <path
        d="M24 76 C26 60 36 54 44 54 C49 54 54 57 57 61"
        stroke={STROKE_SECONDARY}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M106 76 C104 60 94 54 86 54 C81 54 76 57 73 61"
        stroke={STROKE_SECONDARY}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M46 82 C48 64 56 56 65 56 C74 56 82 64 84 82"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeartBalloonDoodle() {
  return (
    <svg viewBox="0 0 100 120" className="h-full w-full" fill="none">
      <path
        d="M50 62 C50 62 28 47 28 33 C28 24.5 34.5 18 42.5 18 C46.5 18 48.8 20.4 50 23.2 C51.2 20.4 53.5 18 57.5 18 C65.5 18 72 24.5 72 33 C72 47 50 62 50 62 Z"
        fill={FILL_PEACH}
        fillOpacity="0.4"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M50 63 Q44 78 52 92 T48 110"
        stroke={STROKE_SECONDARY}
        strokeWidth="1.9"
        strokeDasharray="3 4"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="2.5" fill={STROKE_PRIMARY} fillOpacity="0.45" />
      <circle cx="78" cy="20" r="2.5" fill={STROKE_SECONDARY} fillOpacity="0.45" />
    </svg>
  );
}

function WarmSunDoodle() {
  return (
    <svg viewBox="0 0 110 110" className="h-full w-full" fill="none">
      <circle
        cx="55"
        cy="55"
        r="20"
        fill={FILL_PEACH}
        fillOpacity="0.35"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.2"
      />
      <path
        d="M55 18 V27 M55 83 V92 M18 55 H27 M83 55 H92 M29 29 L35 35 M75 75 L81 81 M81 29 L75 35 M35 75 L29 81"
        stroke={STROKE_PRIMARY}
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SparkleTrailDoodle() {
  return (
    <svg viewBox="0 0 140 90" className="h-full w-full" fill="none">
      <path
        d="M14 64 Q48 22 86 44 T126 22"
        stroke={STROKE_PRIMARY}
        strokeWidth="2"
        strokeDasharray="4 6"
        strokeLinecap="round"
      />
      <path
        d="M64 18 L67 26 L75 29 L67 32 L64 40 L61 32 L53 29 L61 26 Z"
        fill={FILL_PEACH}
        fillOpacity="0.45"
        stroke={STROKE_PRIMARY}
        strokeWidth="1.6"
      />
      <circle cx="104" cy="64" r="4" stroke={STROKE_SECONDARY} strokeWidth="1.8" />
    </svg>
  );
}

const SECTION_DOODLES: Record<LandingDoodleSection, ReadonlyArray<DoodleItem>> = {
  hero: [
    {
      className: 'left-4 top-6 h-24 w-24 opacity-26 -rotate-6 sm:left-8 sm:top-10 sm:h-28 sm:w-28',
      animClass: 'hridaya-doodle-float-a',
      delay: '0s',
      svg: <HeartHomeDoodle />,
    },
    {
      className: 'top-8 left-[42%] hidden h-20 w-20 opacity-24 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-2.5s',
      svg: <WarmSunDoodle />,
    },
    {
      className: 'bottom-6 left-[34%] hidden h-20 w-32 opacity-30 md:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-4s',
      svg: <SparkleTrailDoodle />,
    },
    {
      className: 'right-6 bottom-6 hidden h-24 w-28 opacity-25 rotate-6 xl:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-1.5s',
      svg: <CaringHandsDoodle />,
    },
    {
      className: 'left-6 bottom-10 hidden h-24 w-20 opacity-24 -rotate-6 lg:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-3.2s',
      svg: <HeartBalloonDoodle />,
    },
  ],
  'how-it-works': [
    {
      className: 'right-6 top-8 h-24 w-28 opacity-26 rotate-6 sm:right-12 sm:top-10 sm:h-28 sm:w-32',
      animClass: 'hridaya-doodle-float-a',
      delay: '-1s',
      svg: <ChecklistTrailDoodle />,
    },
    {
      className: 'left-4 bottom-8 hidden h-24 w-28 opacity-24 -rotate-6 lg:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-3.5s',
      svg: <CaringHandsDoodle />,
    },
    {
      className: 'right-8 bottom-6 hidden h-20 w-28 opacity-24 md:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-5s',
      svg: <DeliveryVanDoodle />,
    },
    {
      className: 'left-[48%] top-6 hidden h-20 w-24 opacity-20 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-2s',
      svg: <CommunityCircleDoodle />,
    },
  ],
  categories: [
    {
      className: 'left-4 top-8 h-24 w-24 opacity-26 -rotate-6 sm:left-10 sm:h-28 sm:w-28',
      animClass: 'hridaya-doodle-float-a',
      delay: '-0.8s',
      svg: <WarmMealBowlDoodle />,
    },
    {
      className: 'right-8 top-8 h-24 w-24 opacity-26 rotate-6 sm:right-14 sm:h-28 sm:w-28',
      animClass: 'hridaya-doodle-float-b',
      delay: '-2.8s',
      svg: <FoldedClothesDoodle />,
    },
    {
      className: 'bottom-4 left-1/2 hidden h-24 w-24 -translate-x-1/2 opacity-22 md:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-4.2s',
      svg: <CareBoxDoodle />,
    },
    {
      className: 'bottom-6 left-8 hidden h-20 w-20 opacity-22 lg:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-1.9s',
      svg: <WarmSunDoodle />,
    },
    {
      className: 'bottom-6 right-10 hidden h-20 w-28 opacity-22 lg:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-3.6s',
      svg: <SparkleTrailDoodle />,
    },
  ],
  institutions: [
    {
      className: 'left-6 top-8 h-24 w-24 opacity-26 -rotate-6 sm:left-10 sm:h-28 sm:w-28',
      animClass: 'hridaya-doodle-float-a',
      delay: '-1.4s',
      svg: <VerificationLeafDoodle />,
    },
    {
      className: 'right-6 top-6 hidden h-24 w-24 opacity-24 rotate-6 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-3.1s',
      svg: <CommunityCircleDoodle />,
    },
    {
      className: 'right-6 bottom-6 hidden h-24 w-24 opacity-25 rotate-6 lg:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-4.8s',
      svg: <HeartHomeDoodle />,
    },
    {
      className: 'left-8 bottom-8 hidden h-24 w-20 opacity-22 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-2.2s',
      svg: <HeartBalloonDoodle />,
    },
  ],
  celebrate: [
    {
      className: 'left-4 top-6 h-24 w-24 opacity-26 -rotate-6 sm:left-10 sm:h-28 sm:w-28',
      animClass: 'hridaya-doodle-float-a',
      delay: '-0.6s',
      svg: <CelebrationDoodle />,
    },
    {
      className: 'right-6 top-6 hidden h-24 w-20 opacity-24 rotate-6 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-2.7s',
      svg: <HeartBalloonDoodle />,
    },
    {
      className: 'right-6 bottom-6 hidden h-24 w-24 opacity-25 rotate-6 md:block',
      animClass: 'hridaya-doodle-float-a',
      delay: '-4.4s',
      svg: <CareBoxDoodle />,
    },
  ],
  cta: [
    {
      className: 'left-4 top-4 h-24 w-28 opacity-26 -rotate-6 sm:left-10 sm:h-28 sm:w-32',
      animClass: 'hridaya-doodle-float-a',
      delay: '-1.2s',
      svg: <CaringHandsDoodle />,
    },
    {
      className: 'right-8 top-4 hidden h-20 w-20 opacity-24 sm:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-3.4s',
      svg: <WarmSunDoodle />,
    },
    {
      className: 'right-4 bottom-4 h-20 w-32 opacity-28 rotate-3 sm:right-10',
      animClass: 'hridaya-doodle-float-a',
      delay: '-2.1s',
      svg: <SparkleTrailDoodle />,
    },
    {
      className: 'left-8 bottom-4 hidden h-20 w-24 opacity-24 md:block',
      animClass: 'hridaya-doodle-float-b',
      delay: '-4.6s',
      svg: <HeartHomeDoodle />,
    },
  ],
};

export function LandingDoodleArt({ section }: { section: LandingDoodleSection }) {
  const items = SECTION_DOODLES[section];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {items.map((item, idx) => (
        <div
          key={idx}
          style={{ animationDelay: item.delay }}
          className={`absolute ${item.animClass} ${item.className}`}
        >
          {item.svg}
        </div>
      ))}
    </div>
  );
}
