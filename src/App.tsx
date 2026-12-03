import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CasHubLogo } from './components/CasHubLogo';
import { TeamHeadDashboard } from './head/TeamHeadDashboard';
import { LandingPage } from './pages/LandingPage';
import { LegalPages } from './pages/LegalPages';
import { RolePortalPage } from './pages/RolePortalPage';
import {
  auth,
  isOwnerProfile,
  signOutAccount,
  subscribeToUserProfile,
  UserProfile,
} from './services/firebaseClient';
import { TeamMemberDashboard } from './member/TeamMemberDashboard';

type AppRoute = '/' | '/teammember' | '/teamhead' | '/privacy' | '/terms';

function normalizeRoute(pathname: string): AppRoute {
  const lower = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (lower === '/teammember') return '/teammember';
  if (lower === '/teamhead') return '/teamhead';
  if (lower === '/privacy' || lower === '/privacy-policy') return '/privacy';
  if (lower === '/terms' || lower === '/terms-of-service') return '/terms';
  return '/';
}

const RootController: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizeRoute(window.location.pathname)
  );
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [verifiedProfile, setVerifiedProfile] = useState<UserProfile | null>(
    null
  );
  const [restrictedMessage, setRestrictedMessage] = useState<string | null>(
    null
  );
  const verifiedProfileRef = useRef<UserProfile | null>(null);
  verifiedProfileRef.current = verifiedProfile;
  const profileUnsubRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }

      setFirebaseUser(user);
      setRestrictedMessage(null);

      if (!user) {
        setVerifiedProfile(null);
        setAuthReady(true);
        return;
      }

      profileUnsubRef.current = subscribeToUserProfile(
        user.uid,
        (profile) => {
          if (profile) {
            setVerifiedProfile(profile);
          } else {
            setVerifiedProfile(null);
          }
          setAuthReady(true);
        },
        () => {
          if (verifiedProfileRef.current?.uid !== user.uid) {
            setVerifiedProfile(null);
          }
          setAuthReady(true);
        }
      );
    });

    return () => {
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
      unsubscribeAuth();
    };
  }, []);

  const navigate = useCallback((path: AppRoute) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleAuthenticated = useCallback((profile: UserProfile) => {
    setRestrictedMessage(null);
    setVerifiedProfile(profile);
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setVerifiedProfile(null);
    setRestrictedMessage(null);
    navigate('/');
  }, [navigate]);

  // Public landing, privacy policy, and terms pages never require auth or show private data
  if (route === '/') {
    return <LandingPage onNavigate={navigate} />;
  }
  if (route === '/privacy') {
    return <LegalPages kind="privacy" onNavigate={navigate} />;
  }
  if (route === '/terms') {
    return <LegalPages kind="terms" onNavigate={navigate} />;
  }

  // Wait for Firebase Auth + profile verification before rendering portal or dashboard
  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F5] px-4 text-[#141D17]">
        <CasHubLogo size={56} />
        <Loader2 className="mt-4 h-6 w-6 animate-spin text-[#0F401D]" />
        <p className="mt-2 text-xs font-medium text-[#5B665F]">
          Verifying CAS Content Hub session...
        </p>
      </div>
    );
  }

  const expectedRole = route === '/teamhead' ? 'team_head' : 'team_member';
  const isSuspended = verifiedProfile?.accountStatus === 'Suspended';
  const hasVerifiedGoogle =
    Boolean(firebaseUser) &&
    Boolean(firebaseUser?.emailVerified) &&
    Boolean(
      firebaseUser?.providerData.some((p) => p.providerId === 'google.com')
    );

  const hasAuthorizedDashboardAccess =
    Boolean(firebaseUser) &&
    Boolean(verifiedProfile) &&
    !isSuspended &&
    (isOwnerProfile(verifiedProfile) ||
      (expectedRole === 'team_member' &&
        verifiedProfile?.role === 'team_member') ||
      (expectedRole === 'team_head' &&
        verifiedProfile?.role === 'team_head' &&
        hasVerifiedGoogle));

  if (!hasAuthorizedDashboardAccess || !verifiedProfile) {
    return (
      <RolePortalPage
        portalKind={expectedRole}
        firebaseUser={firebaseUser}
        verifiedProfile={verifiedProfile}
        initialRestrictedMessage={
          isSuspended
            ? 'Your CAS Content Hub account has been suspended. Please contact the Owner or a Team Head administrator.'
            : restrictedMessage
        }
        onBackHome={() => navigate('/')}
        onNavigatePortal={navigate}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (expectedRole === 'team_member') {
    return (
      <TeamMemberDashboard
        profile={verifiedProfile}
        onProfileUpdated={handleAuthenticated}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <TeamHeadDashboard
      profile={verifiedProfile}
      onProfileUpdated={handleAuthenticated}
      onSignOut={handleSignOut}
    />
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <RootController />
    </ErrorBoundary>
  );
}
