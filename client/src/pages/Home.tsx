import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorksSection } from '../components/landing/HowItWorksSection';
import { CategoriesSection } from '../components/landing/CategoriesSection';
import { InstitutionsSection } from '../components/landing/InstitutionsSection';
import { CelebrateSection } from '../components/landing/CelebrateSection';
import { CtaSection } from '../components/landing/CtaSection';

export function Home() {
  return (
    <div className="min-h-screen bg-[#F6E8DF] text-[#2B1A12] flex flex-col">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <HowItWorksSection />
        <CategoriesSection />
        <InstitutionsSection />
        <CelebrateSection />
        <CtaSection />
      </main>
      <Footer />
    </div>
  );
}
