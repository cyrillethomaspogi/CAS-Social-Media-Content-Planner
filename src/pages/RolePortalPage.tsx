import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { CasHubLogo } from '../components/CasHubLogo';
import { FirstTimeRegistrationForm } from '../components/FirstTimeRegistrationForm';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { TeamMemberSignUpForm } from '../components/TeamMemberSignUpForm';
import {
  authorizeTeamHeadUser,
  EMAIL_ADDRESS_REGEX,
  formatFirebaseAuthError,
  getUserProfile,
  inferAuthProvider,
  isOwnerProfile,
  linkOrSignInGoogleForPromotedUser,
  ManualRegistrationInput,
  registerTeamHeadAccount,
  registerTeamMemberProfile,
  registerWithEmailPassword,
  RegistrationFormInput,
  sendPasswordRecoveryEmail,
  signInWithEmailPassword,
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
  | 'signup'
  | 'forgot_password'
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
  const [emailSigningIn, setEmailSigningIn] = useState(false);
  const [submittingRegistration, setSubmittingRegistration] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [restrictedMessage, setRestrictedMessage] = useState<string>(
    initialRestrictedMessage ||
      'Your Google account is not authorized to access the Team Head Portal.'
  );
  const [pendingUser, setPendingUser] = useState<User | null>(firebaseUser);
  const [promotedProfile, setPromotedProfile] = useState<UserProfile | null>(
    null
  );
  const [linkingGoogleForPromotion, setLinkingGoogleForPromotion] =
    useState(false);

  // Email & Password Login fields (Team Member only)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  // Prevents redundant duplicate verification roundtrips during active sign-in / sign-up
  const handlingSignInRef = useRef(false);
  const checkedPortalUidRef = useRef<string | null>(null);

  // Sync portal UI cleanly when persistent Firebase user or portal route changes
  useEffect(() => {
    let cancelled = false;

    const evaluateCurrentAuth = async () => {
      if (handlingSignInRef.current) {
        return;
      }

      setErrorMessage(null);

      if (!firebaseUser) {
        checkedPortalUidRef.current = null;
        setPendingUser(null);
        setPromotedProfile(null);
        setView((prev) => {
          if (!isHead && (prev === 'signup' || prev === 'forgot_password')) {
            return prev;
          }
          return 'signin';
        });
        return;
      }

      setPendingUser(firebaseUser);
      const userHasVerifiedGoogle =
        firebaseUser.emailVerified &&
        firebaseUser.providerData.some((p) => p.providerId === 'google.com');

      if (verifiedProfile) {
        if (verifiedProfile.accountStatus === 'Suspended') {
          setPromotedProfile(null);
          setRestrictedMessage(
            'Your CAS Content Hub account has been suspended. Please contact the Owner or a Team Head administrator.'
          );
          setView('restricted');
          return;
        }
        if (isOwnerProfile(verifiedProfile)) {
          setPromotedProfile(null);
          onAuthenticated(verifiedProfile);
          return;
        }
        if (isHead && verifiedProfile.role === 'team_head') {
          if (!userHasVerifiedGoogle) {
            setPromotedProfile(verifiedProfile);
            setView('wrong_portal');
            return;
          }
          setPromotedProfile(null);
          onAuthenticated(verifiedProfile);
          return;
        }
        if (!isHead && verifiedProfile.role === 'team_member') {
          setPromotedProfile(null);
          onAuthenticated(verifiedProfile);
          return;
        }
        if (isHead && verifiedProfile.role !== 'team_head') {
          setPromotedProfile(null);
          setRestrictedMessage(
            'Your account is not authorized to access the Team Head Portal.'
          );
          setView('restricted');
          return;
        }
        if (!isHead && verifiedProfile.role === 'team_head') {
          setPromotedProfile(verifiedProfile);
          setView('wrong_portal');
          return;
        }
      }

      const checkKey = `${portalKind}:${firebaseUser.uid}`;
      if (checkedPortalUidRef.current === checkKey) {
        return;
      }

      setView('checking');
      try {
        if (isHead) {
          const authz = await authorizeTeamHeadUser(firebaseUser);
          if (cancelled) return;
          checkedPortalUidRef.current = checkKey;
          if (!authz.authorized) {
            setRestrictedMessage(
              authz.message ||
                'Your account is not authorized to access the Team Head Portal.'
            );
            setView('restricted');
            return;
          }
          if (authz.registered && authz.profile) {
            onAuthenticated(authz.profile);
            return;
          }
          setView('register');
        } else {
          const existingProfile = await getUserProfile(firebaseUser.uid);
          if (cancelled) return;
          checkedPortalUidRef.current = checkKey;
          if (existingProfile) {
            if (existingProfile.accountStatus === 'Suspended') {
              setRestrictedMessage(
                'Your CAS Content Hub account has been suspended. Please contact the Owner or a Team Head administrator.'
              );
              setView('restricted');
              return;
            }
            if (
              existingProfile.role === 'team_member' ||
              isOwnerProfile(existingProfile)
            ) {
              setPromotedProfile(null);
              onAuthenticated(existingProfile);
            } else {
              setPromotedProfile(existingProfile);
              setView('wrong_portal');
            }
            return;
          }
          setView('register');
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setErrorMessage(formatFirebaseAuthError(err));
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
    setResetNotice(null);
    setSigningIn(true);
    handlingSignInRef.current = true;
    try {
      const user = await signInWithGoogleAccount();
      setPendingUser(user);
      const checkKey = `${portalKind}:${user.uid}`;

      if (isHead) {
        const authz = await authorizeTeamHeadUser(user);
        checkedPortalUidRef.current = checkKey;
        if (!authz.authorized) {
          setRestrictedMessage(
            authz.message ||
              'Your Google account is not authorized to access the Team Head Portal.'
          );
          setView('restricted');
          return;
        }
        if (authz.registered && authz.profile) {
          onAuthenticated(authz.profile);
          return;
        }
        setView('register');
      } else {
        const existingProfile = await getUserProfile(user.uid);
        checkedPortalUidRef.current = checkKey;
        if (existingProfile) {
          if (existingProfile.accountStatus === 'Suspended') {
            setRestrictedMessage(
              'Your CAS Content Hub account has been suspended. Please contact the Owner or a Team Head administrator.'
            );
            setView('restricted');
            return;
          }
          if (existingProfile.role === 'team_head') {
            setPromotedProfile(existingProfile);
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

  const handleEmailPasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isHead) return;

    setErrorMessage(null);
    setResetNotice(null);

    const trimmedEmail = loginEmail.trim();
    if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setEmailSigningIn(true);
    handlingSignInRef.current = true;
    try {
      const user = await signInWithEmailPassword(trimmedEmail, loginPassword);
      setPendingUser(user);
      const checkKey = `${portalKind}:${user.uid}`;
      const existingProfile = await getUserProfile(user.uid);
      checkedPortalUidRef.current = checkKey;

      if (existingProfile) {
        if (existingProfile.accountStatus === 'Suspended') {
          setRestrictedMessage(
            'Your CAS Content Hub account has been suspended. Please contact the Owner or a Team Head administrator.'
          );
          setView('restricted');
          return;
        }
        if (existingProfile.role === 'team_head') {
          setPromotedProfile(existingProfile);
          setView('wrong_portal');
          return;
        }
        onAuthenticated(existingProfile);
        return;
      }

      setView('register');
    } catch (err: unknown) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      handlingSignInRef.current = false;
      setEmailSigningIn(false);
    }
  };

  const handleManualSignUpSubmit = async (input: ManualRegistrationInput) => {
    if (isHead) return;
    setErrorMessage(null);
    setResetNotice(null);
    setSubmittingRegistration(true);
    handlingSignInRef.current = true;
    try {
      const profile = await registerWithEmailPassword(input);
      checkedPortalUidRef.current = `${portalKind}:${profile.uid}`;
      onAuthenticated(profile);
    } catch (err: unknown) {
      setErrorMessage(formatFirebaseAuthError(err));
      setSubmittingRegistration(false);
    } finally {
      handlingSignInRef.current = false;
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetNotice(null);

    const trimmedEmail = resetEmail.trim();
    if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setResettingPassword(true);
    try {
      await sendPasswordRecoveryEmail(trimmedEmail);
      setResetNotice(
        `If an account is registered for ${trimmedEmail}, a password reset link has been sent. Please check your inbox and spam folder.`
      );
    } catch (err: unknown) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setResettingPassword(false);
    }
  };

  const handleRegistrationSubmit = async (input: RegistrationFormInput) => {
    const activeUser = pendingUser || firebaseUser;
    if (!activeUser) {
      setErrorMessage('Please sign in before completing registration.');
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
      setErrorMessage(formatFirebaseAuthError(err));
      setSubmittingRegistration(false);
    }
  };

  const handlePromotedGoogleSignIn = async () => {
    setErrorMessage(null);
    setLinkingGoogleForPromotion(true);
    handlingSignInRef.current = true;
    try {
      const googleUser = await linkOrSignInGoogleForPromotedUser(
        promotedProfile?.email
      );
      await googleUser.getIdToken(true).catch(() => undefined);
      const authz = await authorizeTeamHeadUser(googleUser);
      if (!authz.authorized || !authz.profile) {
        setErrorMessage(
          authz.message ||
            'Unable to verify your Team Head Google Sign-In. Please sign in with the Google account associated with your profile.'
        );
        return;
      }
      setPromotedProfile(null);
      onAuthenticated(authz.profile);
      onNavigatePortal('/teamhead');
    } catch (err: unknown) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      handlingSignInRef.current = false;
      setLinkingGoogleForPromotion(false);
    }
  };

  const handleSwitchAccount = async () => {
    setErrorMessage(null);
    setResetNotice(null);
    checkedPortalUidRef.current = null;
    await signOutAccount();
    setPendingUser(null);
    setPromotedProfile(null);
    setView('signin');
  };

  const openSignUpView = () => {
    setErrorMessage(null);
    setResetNotice(null);
    setView('signup');
  };

  const openForgotPasswordView = () => {
    setErrorMessage(null);
    setResetNotice(null);
    setResetEmail(loginEmail.trim());
    setView('forgot_password');
  };

  const openSignInView = () => {
    setErrorMessage(null);
    setResetNotice(null);
    setView('signin');
  };

  const anyBusy = signingIn || emailSigningIn || submittingRegistration;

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
                  onClick={handleSwitchAccount}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-4 py-2.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Try a Different Account
                </button>
              </div>
            </div>
          ) : view === 'wrong_portal' ? (
            <div className="mt-6">
              <h1 className="font-editorial text-2xl font-semibold text-[#141D17]">
                Team Head Access Granted
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                Your account ({promotedProfile?.email || pendingUser?.email}) has been granted Team Head privileges. Sign in with Google to access the Team Head Portal.
              </p>
              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]"
                >
                  {errorMessage}
                </div>
              )}
              <div className="mt-6 flex flex-col gap-2.5">
                <GoogleSignInButton
                  onClick={handlePromotedGoogleSignIn}
                  disabled={linkingGoogleForPromotion}
                  label={
                    linkingGoogleForPromotion
                      ? 'Verifying Google Account...'
                      : 'Sign in with Google'
                  }
                />
                <button
                  type="button"
                  onClick={handleSwitchAccount}
                  disabled={linkingGoogleForPromotion}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-4 py-2.5 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  Switch Account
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
                Complete Registration
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#424E46]">
                {isHead
                  ? 'Welcome to the Team Head Portal. Complete your profile below to set up your workspace access.'
                  : 'Complete your Team Member profile below to access the shared CAS workspace.'}
              </p>

              <FirstTimeRegistrationForm
                portalKind={portalKind}
                verifiedEmail={pendingUser.email || ''}
                initialFullName={
                  pendingUser.displayName &&
                  !pendingUser.displayName.includes('@')
                    ? pendingUser.displayName
                    : ''
                }
                accountLabel={
                  inferAuthProvider(pendingUser) === 'google.com'
                    ? 'Signed in Google Account'
                    : 'Signed in Account'
                }
                submitting={submittingRegistration}
                serverError={errorMessage}
                onSubmit={handleRegistrationSubmit}
                onSwitchAccount={handleSwitchAccount}
              />
            </div>
          ) : !isHead && view === 'signup' ? (
            <div>
              <h1 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                Create Team Member Account
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#424E46]">
                Register your CAS Team Member profile to join the shared workspace immediately.
              </p>

              <div className="mt-3.5 h-0.5 w-12 bg-[#E5AF28]" aria-hidden="true" />

              <TeamMemberSignUpForm
                submitting={submittingRegistration}
                serverError={errorMessage}
                onSubmit={handleManualSignUpSubmit}
                onBackToSignIn={openSignInView}
              />
            </div>
          ) : !isHead && view === 'forgot_password' ? (
            <div>
              <h1 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                Reset Password
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[#424E46]">
                Enter the email address registered with your Team Member account and we will send a Firebase password reset link.
              </p>

              <div className="mt-3.5 h-0.5 w-12 bg-[#E5AF28]" aria-hidden="true" />

              <form
                onSubmit={handleForgotPasswordSubmit}
                noValidate
                className="mt-5 space-y-4"
              >
                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]"
                  >
                    {errorMessage}
                  </div>
                )}

                {resetNotice && (
                  <div className="flex items-start gap-2 rounded-md border border-[#C7DEC9] bg-[#F2F7F3] px-3.5 py-2.5 text-xs leading-relaxed text-[#0F401D]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{resetNotice}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reset-email"
                    className="block text-xs font-medium text-[#141D17]"
                  >
                    Email Address
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    disabled={resettingPassword}
                    className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={resettingPassword}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#0F401D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0A2E14] disabled:opacity-60"
                >
                  {resettingPassword ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending Reset Link...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>Send Reset Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openSignInView}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-[#E4E2D8] bg-white px-4 py-2 text-xs font-medium text-[#141D17] hover:bg-[#F3F2EC]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </form>
            </div>
          ) : (
            <div>
              <h1 className="mt-5 font-editorial text-2xl font-semibold text-[#141D17]">
                {isHead ? 'Team Head Portal' : 'Team Member Portal'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#424E46]">
                {isHead
                  ? 'Sign in to manage team activities, content planning, and collaboration.'
                  : 'Welcome back! Sign in to access your CAS Content Hub workspace.'}
              </p>

              <div className="mt-4 h-0.5 w-12 bg-[#E5AF28]" aria-hidden="true" />

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]"
                >
                  {errorMessage}
                </div>
              )}

              {isHead ? (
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
                    Use your Google account to sign in or register while Team Head registration is open.
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-5">
                  {/* Option A: Email and Password */}
                  <form
                    onSubmit={handleEmailPasswordSignIn}
                    noValidate
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-medium text-[#141D17]"
                      >
                        Email Address
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@example.com"
                        disabled={anyBusy}
                        className="mt-1 w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] px-3 py-2.5 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-medium text-[#141D17]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={openForgotPasswordView}
                          disabled={anyBusy}
                          className="text-xs font-medium text-[#0F401D] underline-offset-4 hover:underline"
                        >
                          Forgot Password?
                        </button>
                      </div>
                      <div className="relative mt-1">
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          disabled={anyBusy}
                          className="w-full rounded-md border border-[#D5D4CB] bg-[#FAF9F5] py-2.5 pl-3 pr-10 text-sm text-[#141D17] focus-visible:outline-2 focus-visible:outline-[#0F401D]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowLoginPassword((prev) => !prev)
                          }
                          aria-label={
                            showLoginPassword
                              ? 'Hide password'
                              : 'Show password'
                          }
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-[#5B665F] hover:text-[#141D17]"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={anyBusy}
                      className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#0F401D] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0A2E14] disabled:opacity-60"
                    >
                      {emailSigningIn ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Signing In...</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="h-4 w-4" />
                          <span>Sign In</span>
                        </>
                      )}
                    </button>

                    <p className="text-center text-xs text-[#424E46]">
                      New to the CAS Team?{' '}
                      <button
                        type="button"
                        onClick={openSignUpView}
                        disabled={anyBusy}
                        className="font-semibold text-[#0F401D] underline-offset-4 hover:underline"
                      >
                        Sign Up
                      </button>
                    </p>
                  </form>

                  {/* Divider */}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-[#E4E2D8]" />
                    <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-[#5B665F]">
                      OR
                    </span>
                    <div className="flex-grow border-t border-[#E4E2D8]" />
                  </div>

                  {/* Option B: Google Sign-In */}
                  <div className="flex flex-col items-center rounded-md border border-[#E4E2D8] bg-[#FAF9F5] px-4 py-4">
                    <GoogleSignInButton
                      onClick={handleGoogleContinue}
                      disabled={anyBusy}
                      label={
                        signingIn
                          ? 'Connecting to Google...'
                          : 'Continue with Google'
                      }
                    />
                  </div>
                </div>
              )}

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

      {/* Option B: Automatic Promotion Notification Pop-up for Promoted Users */}
      {promotedProfile && promotedProfile.role === 'team_head' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141D17]/55 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promotion-popup-title"
        >
          <div className="w-full max-w-md rounded-lg border border-[#C7DEC9] bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#C7DEC9] bg-[#F2F7F3] text-[#0F401D]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="promotion-popup-title"
                  className="font-editorial text-2xl font-semibold text-[#141D17]"
                >
                  Congratulations! You&apos;ve been promoted!
                </h2>
                <p className="mt-1 text-xs font-medium text-[#0F401D]">
                  {promotedProfile.fullName} · {promotedProfile.email}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm leading-relaxed text-[#424E46]">
              <p>
                Your CAS Content Hub account has been granted{' '}
                <strong className="text-[#141D17]">Team Head</strong> access.
              </p>
              <p>
                To continue, please sign in using your Google account to access the Team Head Portal.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mt-4 rounded-md border border-[#E6C4C8] bg-[#FDF4F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#6B1422]"
              >
                {errorMessage}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3">
              <GoogleSignInButton
                onClick={handlePromotedGoogleSignIn}
                disabled={linkingGoogleForPromotion}
                label={
                  linkingGoogleForPromotion
                    ? 'Connecting Google Account...'
                    : 'Sign in with Google'
                }
              />

              <button
                type="button"
                disabled={linkingGoogleForPromotion}
                onClick={handleSwitchAccount}
                className="inline-flex min-h-[40px] w-full items-center justify-center rounded-md border border-[#E4E2D8] bg-white px-4 py-2 text-xs font-medium text-[#5B665F] hover:bg-[#FAF9F5] hover:text-[#141D17]"
              >
                Use a Different Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
