import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../../../components/common/InteractiveBubbleField';

const RESTAURANT_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className:
      '-top-24 -right-24 h-72 w-72 rounded-[50%_40%_60%_45%] bg-[#EBC9B4]/75 blur-[1px] sm:h-96 sm:w-96',
    xPct: 92,
    yPct: 8,
    depth: 1.15,
    ampX: 14,
    ampY: 16,
    speed: 0.42,
    phase: 0,
  },
  {
    className:
      '-bottom-24 -left-24 h-64 w-64 rounded-[46%_54%_50%_50%] bg-[#F2D9C9]/85 blur-[1px] sm:h-80 sm:w-80',
    xPct: 8,
    yPct: 92,
    depth: 1.05,
    ampX: 15,
    ampY: 13,
    speed: 0.38,
    phase: 1.6,
  },
  {
    className:
      'hidden sm:block top-1/4 left-10 h-24 w-24 rounded-[58%_42%_48%_52%] bg-[#E9B68F]/40 blur-[2px]',
    xPct: 10,
    yPct: 28,
    depth: 1.35,
    ampX: 12,
    ampY: 14,
    speed: 0.54,
    phase: 2.4,
  },
  {
    className:
      'hidden lg:block bottom-1/4 right-14 h-32 w-32 rounded-[44%_56%_52%_48%] bg-[#B85F38]/12 blur-[2px]',
    xPct: 88,
    yPct: 72,
    depth: 1.25,
    ampX: 13,
    ampY: 15,
    speed: 0.46,
    phase: 3.7,
  },
  {
    className:
      'hidden lg:block top-2/3 left-1/4 h-16 w-16 rounded-[52%_48%_44%_56%] bg-[#E9B68F]/35 blur-[1px]',
    xPct: 26,
    yPct: 68,
    depth: 1.45,
    ampX: 11,
    ampY: 12,
    speed: 0.58,
    phase: 0.9,
  },
];

/**
 * Interactive cursor-reactive & rippling HRIDAYA organic bubble background
 * for restaurant workspace, onboarding, and status pages.
 */
export function RestaurantBubbleBackground() {
  return <InteractiveBubbleField specs={RESTAURANT_BUBBLES} />;
}
