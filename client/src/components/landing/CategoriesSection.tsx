import { Package, Shirt, Utensils } from 'lucide-react';
import { Card } from '../common/Card';
import {
  InteractiveBubbleField,
  type InteractiveBubbleSpec,
} from '../common/InteractiveBubbleField';
import { LandingDoodleArt } from './LandingDoodleArt';

const CATEGORY_BUBBLES: ReadonlyArray<InteractiveBubbleSpec> = [
  {
    className: '-bottom-16 -left-16 h-52 w-52 rounded-[46%_54%_50%_50%] bg-[#EBC9B4]/60',
    xPct: 8,
    yPct: 88,
    depth: 1.15,
    ampX: 14,
    ampY: 12,
    speed: 0.42,
    phase: 1.1,
  },
  {
    className: 'top-12 right-[12%] h-14 w-14 rounded-full bg-[#C26A3F]/16',
    xPct: 88,
    yPct: 18,
    depth: 1.4,
    ampX: 11,
    ampY: 12,
    speed: 0.55,
    phase: 2.7,
  },
];

const CATEGORIES = [
  {
    name: 'FOOD',
    subtitle: 'Surplus Food Redistribution',
    icon: Utensils,
    accentBg: 'bg-[#E9B68F] text-[#3A2016]',
    points: [
      'Suitable surplus food shared by restaurants, hotels, and food providers.',
      'Food eligibility and safety criteria are checked before matching with nearby institutions.',
    ],
  },
  {
    name: 'CLOTHING',
    subtitle: 'Community & Individual Giving',
    icon: Shirt,
    accentBg: 'bg-[#F2D9C9] text-[#B85F38]',
    points: [
      'Useful, clean clothing contributions aligned with institutional requests.',
      'Supports organized community clothing collection initiatives from apartment and neighbourhood groups.',
    ],
  },
  {
    name: 'ESSENTIALS',
    subtitle: 'Everyday Institutional Necessities',
    icon: Package,
    accentBg: 'bg-[#F2D9C9] text-[#B85F38]',
    points: [
      'Groceries, stationery, blankets, and daily-use necessities.',
      'Supports multi-donor fulfilment so multiple contributors can collectively meet larger needs.',
    ],
  },
];

export function CategoriesSection() {
  return (
    <section
      id="what-we-support"
      className="relative overflow-hidden bg-[#F6E8DF] py-16 sm:py-20 lg:py-24 border-b border-[#EBD4C6]"
    >
      <InteractiveBubbleField
        positionMode="absolute"
        showRipples={false}
        specs={CATEGORY_BUBBLES}
      />
      <LandingDoodleArt section="categories" />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
            Donation Categories
          </p>
          <h2 className="mt-3 font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
            Focused support where institutions need it most.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#8A6A5C]">
            HRIDAYA structures contributions across three core categories so
            every gift serves an actual day-to-day requirement.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <Card key={category.name} className="flex flex-col">
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-[44%_56%_50%_50%] ${category.accentBg}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>

                <p className="mt-5 text-xs font-bold uppercase tracking-widest text-[#B85F38]">
                  {category.name}
                </p>
                <h3 className="mt-1 font-display text-xl text-[#2B1A12]">
                  {category.subtitle}
                </h3>

                <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#8A6A5C]">
                  {category.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C26A3F]"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
