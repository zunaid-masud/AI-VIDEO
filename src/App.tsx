import { AppProvider, useApp } from './context/AppContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { StudioPage } from './pages/StudioPage.tsx';
import { PromptEnhancerPage } from './pages/PromptEnhancerPage.tsx';
import { EditorPage } from './pages/EditorPage.tsx';
import { ModelsPage } from './pages/ModelsPage.tsx';
import { ProjectsPage, HistoryPage } from './pages/ProjectsAndHistoryPages.tsx';
import { PricingPage } from './pages/PricingPage.tsx';
import {
  DashboardPage,
  ProfilePage,
  SettingsPage,
} from './pages/DashboardProfileSettingsPages.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
} from './pages/AuthPages.tsx';
import { PrivacyPage, TermsPage } from './pages/LegalPages.tsx';
import { AdminPage } from './pages/AdminPage.tsx';

function PageRenderer() {
  const { route } = useApp();

  switch (route) {
    case '/':
      return <HomePage />;
    case '/studio':
      return (
        <StudioPage
          initialMode="text-to-video"
          pageTitle="AI Video Generator"
          breadcrumb="PIXORA Studio / Unified Workspace"
        />
      );
    case '/image-to-video':
      return (
        <StudioPage
          initialMode="image-to-video"
          pageTitle="Image to Video Studio"
          breadcrumb="PIXORA Studio / Image Animation"
        />
      );
    case '/text-to-video':
      return (
        <StudioPage
          initialMode="text-to-video"
          pageTitle="Text to Video Studio"
          breadcrumb="PIXORA Studio / Text Synthesis"
        />
      );
    case '/multi-image':
      return (
        <StudioPage
          initialMode="multi-image-to-video"
          pageTitle="Multiple Image Video Studio"
          breadcrumb="PIXORA Studio / Storyboard References & Sequence"
        />
      );
    case '/long-video':
      return (
        <StudioPage
          initialMode="ai-story"
          pageTitle="Long Video Creator"
          breadcrumb="PIXORA Studio / Multi-Scene Storyboard & FFmpeg Merge"
          isLongVideoFocus
        />
      );
    case '/prompt-enhancer':
      return <PromptEnhancerPage />;
    case '/editor':
      return <EditorPage />;
    case '/models':
      return <ModelsPage />;
    case '/projects':
      return <ProjectsPage />;
    case '/history':
      return <HistoryPage />;
    case '/pricing':
      return <PricingPage />;
    case '/dashboard':
      return <DashboardPage />;
    case '/profile':
      return <ProfilePage />;
    case '/settings':
      return <SettingsPage />;
    case '/login':
      return <LoginPage />;
    case '/register':
      return <RegisterPage />;
    case '/forgot-password':
      return <ForgotPasswordPage />;
    case '/privacy':
      return <PrivacyPage />;
    case '/terms':
      return <TermsPage />;
    case '/admin':
      return <AdminPage />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <div className="min-h-screen flex flex-col bg-[#06070B] text-slate-100">
        <Navbar />
        <div className="flex-1">
          <PageRenderer />
        </div>
        <Footer />
      </div>
    </AppProvider>
  );
}
