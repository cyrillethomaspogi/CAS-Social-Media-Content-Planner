import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';
import { FirstTimeRegistrationForm } from '../components/FirstTimeRegistrationForm';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import {
  authorizeTeamHeadAccess,
  formatFirebaseAuthError,
  getUserProfile,
  registerTeamHeadAccount,
  registerTeamMemberProfile,
  RegistrationFormInput,
  signInWithGoogleAccount,
  signOutAccount,
  UserProfile,
} from '../services/firebaseClient';

export type PortalKind = 'team_member' | 'team_head';

interface RolePortalPageProps {
  portalKind: PortalKind;
  firebaseUser: User | null;
  verifiedProfile: UserProfile | null;
  initialRestrictedMessage?: string | null;
  onBackHome: () => void;
  onNavigatePortal: (path: '/teammember' | '/teamhead') => void;
  onAuthenticated: (profile: UserProfile) => void;
}

type PortalView =
  | 'signin'
  | 'checking'
  | 'register'
  | 'restricted'
  | 'wrong_portal';

export const RolePortalPage: React.FC<RolePortalPageProps> = ({
  portalKind,
  firebaseUser,
  verifiedProfile,
  initialRestrictedMessage = null,
  onBackHome,
  onNavigatePortal,
  onAuthenticated,
}) => {
  const isHead = portalKind === 'team_head';

  const [view, setView] = useState<PortalView>(
    initialRestrictedMessage ? 'restricted' : 'signin'
  );
  const [signingIn, setSigningIn] = useState(false);
  const [submittingRegistration, setSubmittingRegistration] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [restrictedMessage, setRestrictedMessage] = useState<string>(
    initialRestrictedMessage ||
      'Your Google account is not authorized to access the Team Head Portal.'
  );
  const [pendingUser, setPendingUser] = useState<User | null>(firebaseUser);

  // Prevents redundant duplicate verification roundtrips when handleGoogleContinue already checked
  const handlingSignInRef = useRef(false);
  const checkedPortalUidRef = useRef<string | null>(null);

  // Sync portal UI cleanly when persistent Firebase user or portal route changes
  useEffect(() => {
    let cancelled = false;

    const evaluateCurrentAuth = async () => {
      setErrorMessage(null);

      if (!firebaseUser) {
        checkedPortalUidRef.current = null;
        setPendingUser(null);
        setView('signin');
        return;
      }

      setPendingUser(firebaseUser);

      if (verifiedProfile) {
        if (isHead && verifiedProfile.role === 'team_head') {
          onAuthenticated(verifiedProfile);
          return;
        }
        if (!isHead && verifiedProfile.role === 'team_member') {
          onAuthenticated(verifiedProfile);
          return;
        }
        if (isHead && verifiedProfile.role !== 'team_head') {
          setRestrictedMessage(
            'Your Google account is not authorized to access the Team Head Portal.'
          );
          setView('restricted');
          return;
        }
        if (!isHead && verifiedProfile.role === 'team_head') {
          setView('wrong_portal');
          return;
        }
      }

      const checkKey = `${portalKind}:${firebaseUser.uid}`;
      if (handlingSignInRef.current || checkedPortalUidRef.current === checkKey) {
        return;
      }

      // Authenticated with Google, not yet registered in Firestore (or verifying Team Head authorization)
      setView('checking');
      try {
        if (isHead) {
          const idToken = await firebaseUser.getIdToken();
          const authz = await authorizeTeamHeadAccess(idToken);
          if (cancelled) return;
          checkedPortalUidRef.current = checkKey;
          if (!authz.ok || !authz.data.authorized) {
            setRestrictedMessage(
              authz.data.message ||
                'Your Google account is not authorized to access the Team Head Portal.'
            );
            setView('restricted');
            return;
          }
          if (authz.data.registered && authz.data.profile) {
            onAuthenticated(authz.data.profile);
            return;
          }
          setView('register');
        } else {
          const existingProfile = await getUserProfile(firebaseUser.uid);
          if (cancelled) return;
          checkedPortalUidRef.current = checkKey;
          if (existingProfile) {
            if (existingProfile.role === 'team_member') {
              onAuthenticated(existingProfile);
            } else {
              setView('wrong_portal');
            }
            return;
          }
          setView('register');
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to verify account authorization.'
        );
        setView('signin');
      }
    };

    void evaluateCurrentAuth();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, verifiedProfile, isHead, portalKind, onAuthenticated]);

  const handleGoogleContinue = async () => {
    setErrorMessage(null);
    setSigningIn(true);
    handlingSignInRef.current = true;
    try {
      const user = await signInWithGoogleAccount();
      setPendingUser(user);
      const checkKey = `${portalKind}:${user.uid}`;

      if (isHead) {
        const idToken = await user.getIdToken();
        const authz = await authorizeTeamHeadAccess(idToken);
        checkedPortalUidRef.current = checkKey;
        if (!authz.ok || !authz.data.authorized) {
          setRestrictedMessage(
            authz.data.message ||
              'Your Google account is not authorized to access the Team Head Portal.'
          );
          setView('restricted');
          return;
        }
        if (authz.data.registered && authz.data.profile) {
          onAuthenticated(authz.data.profile);
          return;
        }
        setView('register');
      } else {
        const existingProfile = await getUserProfile(user.uid);
        checkedPortalUidRef.current = checkKey;
        if (existingProfile) {
          if (existingProfile.role === 'team_head') {
            setView('wrong_portal');
            return;
          }
          onAuthenticated(existingProfile);
          return;
        }
        setView('register');
      }
    } catch (err: unknown) {
      setErrorMessage(formatFirebaseAuthError(err));
      setView('signin');
    } finally {
      handlingSignInRef.current = false;
      setSigningIn(false);
    }
  };

  const handleRegistrationSubmit = async (input: RegistrationFormInput) => {
    const activeUser = pendingUser || firebaseUser;
    if (!activeUser) {
      setErrorMessage('Please sign in with Google before registering.');
      setView('signin');
      return;
    }

    setErrorMessage(null);
    setSubmittingRegistration(true);
    try {
      const profile = isHead
        ? await registerTeamHeadAccount(activeUser, input)
        : await registerTeamMemberProfile(activeUser, input);
      onAuthenticated(profile);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to complete your registration. Please try again.'
      );
      setSubmittingRegistration(false);
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setErrorMessage(null);
    checkedPortalUidRef.current = null;
    await signOutAccount();
    setPendingUser(null);
    setView('signin');
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F5] text-[#141D17]">
      <header className="border-b border-[#E4E2D8] bg-[#FAF9F5]">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onBackHome();
            }}
            className="flex items-center gap-3 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#0F401D]"
          >
            <CasHubLogo size={40} className="shrink-0" />
            <span className="font-editorial text-lg font-semibold text-[#0F401D]">
              CAS Content Hub
            </span>
          </a>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-[#E4E2D8] bg-white px-3.5 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md rounded-lg border border-[#E4E2D8] bg-white p-7 sm:p-8">
          {/* Logo & Role Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CasHubLogo size={44} className="shrink-0" />
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                  isHead
                    ? 'border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]'
                    : 'border-[#D5DED6] bg-[#E6ECE5] text-[#0F401D]'
                }`}
              >
                {isHead ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <Users className="h-4 w-4" />
                )}
              </div>
            </div>

            <span
              className={`text-[11px] font-semibold tracking-wide ${
                isHead ? 'text-[#6B1422]' : 'text-[#0F401D]'
              }`}
            >
              {isHead ? 'TEAM HEAD PORTAL' : 'TEAM MEMBER PORTAL'}
            </span>
          </div>

          {view === 'restricted' ? (
            <div className="mt-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-md border border-[#E6C4C8] bg-[#FDF4F4] text-[#6B1422]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h1 className="mt-4 font-editorial text-2xl font-semibold text-[#6B1422]">
                Access Restricted
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                {restrictedMessage}
              </p>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onBackHome}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#0F401D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0A2E14]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Return to Landing Page</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwitchGoogleAccount}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-4 py-2.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Try a Different Google Account
                </button>
              </div>
            </div>
          ) : view === 'wrong_portal' ? (
            <div className="mt-6">
              <h1 className="font-editorial text-2xl font-semibold text-[#141D17]">
                Team Head Account Detected
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                This Google account is registered under the Team Head role.
                Continue directly to the Team Head Portal or switch Google
                accounts to sign in as a Team Member.
              </p>
              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigatePortal('/teamhead')}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-[#6B1422] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#520F1A]"
                >
                  Go to Team Head Portal
                </button>
                <button
                  type="button"
                  onClick={handleSwitchGoogleAccount}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-4 py-2.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Switch Google Account
                </button>
              </div>
            </div>
          ) : view === 'checking' ? (
            <div className="mt-8 flex flex-col items-center py-6 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#0F401D]" />
              <p className="mt-3 text-sm font-medium text-[#141D17]">
                Verifying your CAS Content Hub account...
              </p>
              <p className="mt-1 text-xs text-[#5B665F]">
                Checking portal authorization and profile status.
              </p>
            </div>
          ) : view === 'register' && pendingUser ? (
            <div>
              <h1 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                Complete Your Profile
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#424E46]">
                {isHead
                  ? 'Welcome to the Team Head Portal. Complete your profile below to set up your workspace access.'
                  : 'Welcome to the Team Member Portal. Complete your profile once to access the shared CAS workspace.'}
              </p>

              <FirstTimeRegistrationForm
                portalKind={portalKind}
                verifiedEmail={pendingUser.email || ''}
                initialFullName={pendingUser.displayName || ''}
                submitting={submittingRegistration}
                serverError={errorMessage}
                onSubmit={handleRegistrationSubmit}
                onSwitchAccount={handleSwitchGoogleAccount}
              />
            </div>
          ) : (
            <div>
              <h1 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                {isHead ? 'Team Head Portal' : 'Team Member Portal'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                {isHead
                  ? 'Sign in to manage team activities, content planning, and collaboration.'
                  : 'Sign in to collaborate, organize, and contribute to the CAS Social Media Team.'}
              </p>

              <div className="mt-4 h-0.5 w-12 bg-[#E5AF28]" aria-hidden="true" />

              {errorMessage && (
                <div className="mt-5 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]">
                  {errorMessage}
                </div>
              )}

              <div className="mt-7 flex flex-col items-center rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-4 py-6">
                <GoogleSignInButton
                  onClick={handleGoogleContinue}
                  disabled={signingIn}
                  label={
                    signingIn
                      ? 'Connecting to Google...'
                      : 'Continue with Google'
                  }
                />
                <p className="mt-3 text-center text-[11px] leading-relaxed text-[#5B665F]">
                  {isHead
                    ? 'Use your Google account to sign in or register while Team Head registration is open.'
                    : 'Use your Google account to sign in or register for the CAS team workspace.'}
                </p>
              </div>

              <div className="mt-6 border-t border-[#ECEAE2] pt-4 text-center">
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onBackHome();
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F401D] underline-offset-4 hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to CAS Content Hub Home</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
