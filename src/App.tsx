import { lazy, Suspense } from 'react';
import { AuthProvider } from './context/AuthContext';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { AppShell } from './components/layout/AppShell';
import { HomeScreen } from './components/screens/HomeScreen';
import { SeoHead } from './components/seo/SeoHead';
import { ProjectDetailModal } from './components/ui/ProjectDetailModal';
import { OnboardingModal } from './components/ui/OnboardingModal';
import { BetaFeedbackModal } from './components/ui/BetaFeedbackModal';
import { LegalModal } from './components/ui/LegalModal';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ToastContainer';

// Code-split heavy editor (Fabric.js) and secondary routes for fast Home Page loading on low-memory Android devices
const DesignEditorScreen = lazy(() =>
  import('./components/editor/DesignEditorScreen').then((m) => ({ default: m.DesignEditorScreen }))
);
const CreateDesignScreen = lazy(() =>
  import('./components/screens/CreateDesignScreen').then((m) => ({ default: m.CreateDesignScreen }))
);
const TemplatesScreen = lazy(() =>
  import('./components/screens/TemplatesScreen').then((m) => ({ default: m.TemplatesScreen }))
);
const ProjectsScreen = lazy(() =>
  import('./components/screens/ProjectsScreen').then((m) => ({ default: m.ProjectsScreen }))
);
const LibraryScreen = lazy(() =>
  import('./components/screens/LibraryScreen').then((m) => ({ default: m.LibraryScreen }))
);
const BrandWorkspaceScreen = lazy(() =>
  import('./components/screens/BrandWorkspaceScreen').then((m) => ({
    default: m.BrandWorkspaceScreen,
  }))
);
const AIContentWriterScreen = lazy(() =>
  import('./components/screens/AIContentWriterScreen').then((m) => ({
    default: m.AIContentWriterScreen,
  }))
);
const BackgroundRemoverScreen = lazy(() =>
  import('./components/screens/BackgroundRemoverScreen').then((m) => ({
    default: m.BackgroundRemoverScreen,
  }))
);
const DesignCheckerScreen = lazy(() =>
  import('./components/screens/DesignCheckerScreen').then((m) => ({
    default: m.DesignCheckerScreen,
  }))
);
const SocialPlannerScreen = lazy(() =>
  import('./components/screens/SocialPlannerScreen').then((m) => ({
    default: m.SocialPlannerScreen,
  }))
);
const TeamWorkspaceScreen = lazy(() =>
  import('./components/screens/TeamWorkspaceScreen').then((m) => ({
    default: m.TeamWorkspaceScreen,
  }))
);
const PlansScreen = lazy(() =>
  import('./components/screens/PlansScreen').then((m) => ({ default: m.PlansScreen }))
);
const AccountScreen = lazy(() =>
  import('./components/screens/AccountScreen').then((m) => ({ default: m.AccountScreen }))
);
const SettingsScreen = lazy(() =>
  import('./components/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const AdminDashboardScreen = lazy(() =>
  import('./components/screens/AdminDashboardScreen').then((m) => ({
    default: m.AdminDashboardScreen,
  }))
);
const FeaturesPage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.FeaturesPage }))
);
const AboutPage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsOfServicePage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.TermsOfServicePage }))
);
const HelpFaqPage = lazy(() =>
  import('./components/screens/PublicPages').then((m) => ({ default: m.HelpFaqPage }))
);

function ScreenFallback({ label = 'Loading view...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center"
    >
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#E4E4E8] border-t-[#6D28D9] dark:border-[#272732] dark:border-t-[#A78BFA]" />
      <p className="text-xs font-medium text-[#71717A] dark:text-[#8A8A98]">{label}</p>
    </div>
  );
}

function WorkspaceRouter() {
  const { activeSection, activeEditorProject, closeEditor } = useWorkspace();

  if (activeEditorProject) {
    return (
      <>
        <SeoHead section={activeSection} isEditorOpen />
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#FAFAFB] dark:bg-[#0D0D11]">
              <ScreenFallback label="Loading PIXORA Design Editor..." />
            </div>
          }
        >
          <DesignEditorScreen project={activeEditorProject} onExit={closeEditor} />
        </Suspense>
        <BetaFeedbackModal />
        <LegalModal />
      </>
    );
  }

  let screen;
  switch (activeSection) {
    case 'create':
      screen = <CreateDesignScreen />;
      break;
    case 'templates':
      screen = <TemplatesScreen />;
      break;
    case 'projects':
      screen = <ProjectsScreen />;
      break;
    case 'library':
      screen = <LibraryScreen />;
      break;
    case 'brand':
      screen = <BrandWorkspaceScreen />;
      break;
    case 'writer':
      screen = <AIContentWriterScreen />;
      break;
    case 'bg-remover':
      screen = <BackgroundRemoverScreen />;
      break;
    case 'design-checker':
      screen = <DesignCheckerScreen />;
      break;
    case 'planner':
      screen = <SocialPlannerScreen />;
      break;
    case 'teams':
      screen = <TeamWorkspaceScreen />;
      break;
    case 'plans':
      screen = <PlansScreen />;
      break;
    case 'account':
      screen = <AccountScreen />;
      break;
    case 'settings':
      screen = <SettingsScreen />;
      break;
    case 'admin':
      screen = <AdminDashboardScreen />;
      break;
    case 'features':
      screen = <FeaturesPage />;
      break;
    case 'about':
      screen = <AboutPage />;
      break;
    case 'contact':
      screen = <ContactPage />;
      break;
    case 'privacy':
      screen = <PrivacyPolicyPage />;
      break;
    case 'terms':
      screen = <TermsOfServicePage />;
      break;
    case 'help':
      screen = <HelpFaqPage />;
      break;
    case 'home':
    default:
      screen = <HomeScreen />;
      break;
  }

  return (
    <AppShell>
      <SeoHead section={activeSection} isEditorOpen={false} />
      <Suspense fallback={<ScreenFallback />}>{screen}</Suspense>
      <ProjectDetailModal />
      <OnboardingModal />
      <BetaFeedbackModal />
      <LegalModal />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceProvider>
          <WorkspaceRouter />
          <ToastContainer />
        </WorkspaceProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
