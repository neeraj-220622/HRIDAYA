import { HeartHandshake } from 'lucide-react';
import { LANDING_NAV_ITEMS, scrollToSection } from './Navbar';

export function Footer() {
  return (
    <footer className="border-t border-[#EBD4C6] bg-[#FCF4EE] text-[#2B1A12]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-xl tracking-[0.06em] text-[#3A2016]">
                  HRIDAYA
                </p>
                <p className="text-xs font-medium text-[#8A6A5C]">
                  A Little From You
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#8A6A5C]">
              A needs-driven donation and resource coordination platform
              connecting verified orphanages and old-age homes with thoughtful
              individual donors, communities, and food providers.
            </p>
          </div>

          <div className="md:col-span-4">
            <h2 className="font-sans text-xs font-bold uppercase tracking-wider text-[#3A2016]">
              Explore HRIDAYA
            </h2>
            <ul className="mt-4 space-y-2.5">
              {LANDING_NAV_ITEMS.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(item.id);
                    }}
                    className="text-sm text-[#8A6A5C] transition-colors hover:text-[#B85F38] focus-visible:outline-none focus-visible:underline"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-sans text-xs font-bold uppercase tracking-wider text-[#3A2016]">
              Contact (Placeholder)
            </h2>
            <div className="mt-4 rounded-2xl border border-[#EBD4C6] bg-[#F6E8DF] p-4">
              <p className="text-xs font-semibold text-[#3A2016]">
                Official Contact Details Pending
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8A6A5C]">
                Public support channels and coordination contact details will be
                published prior to launch.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[#EBD4C6] pt-6 text-xs text-[#8A6A5C] sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} HRIDAYA — A Little From You. All rights reserved.</p>
          <p>Needs-driven donation &amp; resource coordination platform</p>
        </div>
      </div>
    </footer>
  );
}
