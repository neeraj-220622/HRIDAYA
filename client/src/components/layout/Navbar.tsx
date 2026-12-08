import { useEffect, useRef, useState } from 'react';
import { ArrowRight, HeartHandshake, Menu, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../common/Button';

export interface NavItem {
  id: string;
  label: string;
}

export const LANDING_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home' },
  { id: 'how-it-works', label: 'How It Works' },
  { id: 'what-we-support', label: 'What We Support' },
  { id: 'institutions', label: 'Institutions' },
  { id: 'celebrate-with-purpose', label: 'Celebrate with Purpose' },
];

export function scrollToSection(sectionId: string): void {
  const target = document.getElementById(sectionId);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export interface NavbarProps {
  onExploreClick?: () => void;
  isExploreDisabled?: boolean;
  isHidden?: boolean;
}

export function Navbar({
  onExploreClick,
  isExploreDisabled = false,
  isHidden = false,
}: NavbarProps) {
  const navigate = useNavigate();
  const headerRef = useRef<HTMLElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');

  useEffect(() => {
    if (headerRef.current) {
      headerRef.current.inert = isHidden;
    }
    if (isHidden) {
      setMobileMenuOpen(false);
    }
  }, [isHidden]);

  useEffect(() => {
    const sections = LANDING_NAV_ITEMS.map((item) =>
      document.getElementById(item.id)
    ).filter((el): el is HTMLElement => el !== null);

    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0.05 }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleNavClick = (sectionId: string) => {
    setActiveSection(sectionId);
    setMobileMenuOpen(false);
    scrollToSection(sectionId);
  };

  const handleExploreClick = () => {
    if (isExploreDisabled || isHidden) {
      return;
    }
    setMobileMenuOpen(false);
    if (onExploreClick) {
      scrollToSection('home');
      onExploreClick();
      return;
    }
    navigate('/', { state: { openAuth: 'register' } });
  };

  return (
    <header
      ref={headerRef}
      aria-hidden={isHidden}
      className={`navbar-shutter sticky top-0 z-40 border-b border-[#EBD4C6] bg-[#FCF4EE]/95 backdrop-blur-sm ${
        isHidden ? 'is-hidden-shutter pointer-events-none' : ''
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('home');
          }}
          className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[44%_56%_50%_50%] bg-[#E9B68F] text-[#3A2016]">
            <HeartHandshake className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block font-display text-xl tracking-[0.06em] text-[#3A2016]">
              HRIDAYA
            </span>
            <span className="block text-[11px] font-medium text-[#8A6A5C]">
              A Little From You
            </span>
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleNavClick(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                  isActive
                    ? 'bg-[#F2D9C9] font-semibold text-[#3A2016]'
                    : 'text-[#8A6A5C] hover:bg-[#F6E8DF] hover:text-[#3A2016]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="hidden lg:block">
          <Button
            variant="primary"
            icon={ArrowRight}
            disabled={isExploreDisabled || isHidden}
            onClick={handleExploreClick}
            className="px-5 py-2.5 text-sm min-h-[42px]"
          >
            Explore HRIDAYA
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#EBD4C6] bg-[#F6E8DF] text-[#3A2016] transition-colors hover:bg-[#F2D9C9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] lg:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-[#EBD4C6] bg-[#FCF4EE] px-4 py-4 sm:px-6 lg:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
            {LANDING_NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`rounded-2xl px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B85F38] ${
                    isActive
                      ? 'bg-[#F2D9C9] font-semibold text-[#3A2016]'
                      : 'text-[#2B1A12] hover:bg-[#F6E8DF]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <div className="pt-2">
              <Button
                variant="primary"
                icon={ArrowRight}
                disabled={isExploreDisabled || isHidden}
                onClick={handleExploreClick}
                className="w-full"
              >
                Explore HRIDAYA
              </Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
