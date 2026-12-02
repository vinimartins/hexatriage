import { useThemePreference } from './hooks/useThemePreference';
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
import { IncidentInbox } from './components/IncidentInbox';

export default function App() {
  const { preference, resolvedTheme, toggleTheme } = useThemePreference();
  if (window.location.pathname === '/app' || window.location.pathname === '/app/') {
    return <IncidentInbox />;
  }

  const navigateToQuickstart = () => {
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
          onShowQuickstart={navigateToQuickstart}
          resolvedTheme={resolvedTheme}
          preference={preference}
          onToggleTheme={toggleTheme}
        />

        <main className="relative z-10 flex-1">
          <HexatriageHero onShowQuickstart={navigateToQuickstart} />
          <HowItWorksSection />
          <HexagonalDiagramSection />
          <SecurityOpenCoreSection />
          <HexatriagePricingSection
            selectedTierId="community"
            onSelectTier={navigateToQuickstart}
          />
          <HexatriageOnboardingSection />
          <HexatriageFaqSection />
        </main>

        <HexatriageFooter />
      </div>
    </GlossaryProvider>
  );
}
