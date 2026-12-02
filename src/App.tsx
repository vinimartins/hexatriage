import { useState } from 'react';
import { useThemePreference } from './hooks/useThemePreference';
import { PricingTierId } from './utils/hexatriageLogic';
import { GlossaryProvider } from './components/TechTerm';
import { InteractiveBackgroundLayer } from './components/InteractiveBackgroundLayer';
import { HexagonalDiagramSection } from './components/hexatriage/HexagonalDiagramSection';
import { HexatriageFaqSection } from './components/hexatriage/HexatriageFaqSection';
import { HexatriageFooter } from './components/hexatriage/HexatriageFooter';
import { HexatriageHero } from './components/hexatriage/HexatriageHero';
import { HexatriageNavbar } from './components/hexatriage/HexatriageNavbar';
import { HexatriageOnboardingSection } from './components/hexatriage/HexatriageOnboardingSection';
import { HexatriagePricingSection } from './components/hexatriage/HexatriagePricingSection';
import { HowItWorksSection } from './components/hexatriage/HowItWorksSection';
import { SecurityOpenCoreSection } from './components/hexatriage/SecurityOpenCoreSection';

export default function App() {
  const { preference, resolvedTheme, toggleTheme } = useThemePreference();
  const [selectedTierId, setSelectedTierId] = useState<PricingTierId>('pro');
  const [selectionEpoch, setSelectionEpoch] = useState(0);

  const navigateToOnboarding = (tierId: PricingTierId = 'pro') => {
    setSelectedTierId(tierId);
    setSelectionEpoch((prev) => prev + 1);
    const target = document.getElementById('onboarding');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <GlossaryProvider>
      <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100 flex flex-col transition-colors duration-200">
        <InteractiveBackgroundLayer resolvedTheme={resolvedTheme} />
        <HexatriageNavbar
          onStartFree={() => navigateToOnboarding('pro')}
          resolvedTheme={resolvedTheme}
          preference={preference}
          onToggleTheme={toggleTheme}
        />

        <main className="relative z-10 flex-1">
          <HexatriageHero onStartCloud={() => navigateToOnboarding('pro')} />
          <HowItWorksSection />
          <HexagonalDiagramSection />
          <SecurityOpenCoreSection />
          <HexatriagePricingSection
            selectedTierId={selectedTierId}
            onSelectTier={(tierId) => navigateToOnboarding(tierId)}
          />
          <HexatriageOnboardingSection
            selectedTierId={selectedTierId}
            onChangeTier={setSelectedTierId}
            selectionEpoch={selectionEpoch}
          />
          <HexatriageFaqSection />
        </main>

        <HexatriageFooter />
      </div>
    </GlossaryProvider>
  );
}
