import { ClipboardList, HandHeart, Truck } from 'lucide-react';
import { Card } from '../common/Card';

const STEPS = [
  {
    step: '01',
    title: 'Institutions share their needs',
    description:
      'Verified orphanages and old-age homes publish genuine requirements—listing specific items, quantities, and timelines so support stays practical and relevant.',
    icon: ClipboardList,
  },
  {
    step: '02',
    title: 'Donors and communities contribute',
    description:
      'Individual donors, apartment communities, and food providers contribute toward open institutional needs or share suitable surplus food.',
    icon: HandHeart,
  },
  {
    step: '03',
    title: 'Resources reach institutions through coordinated handovers',
    description:
      'Pickups and deliveries are arranged cleanly between contributors and care homes, with receipt confirmation completing every handover.',
    icon: Truck,
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="bg-[#FCF4EE] py-16 sm:py-20 lg:py-24 border-b border-[#EBD4C6]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#B85F38]">
            How HRIDAYA Works
          </p>
          <h2 className="mt-3 font-display text-3xl leading-tight text-[#2B1A12] sm:text-4xl">
            Simple coordination from genuine need to confirmed care.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#8A6A5C]">
            Every contribution on HRIDAYA starts with an institution&rsquo;s real
            requirement and finishes with transparent handover confirmation.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.step}
                className="flex flex-col justify-between bg-[#F6E8DF]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-2xl text-[#C26A3F]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl leading-snug text-[#2B1A12]">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#8A6A5C]">
                    {item.description}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
