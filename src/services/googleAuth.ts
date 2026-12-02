import {
  signInWithPopup,
  reauthenticateWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { auth } from './firebaseClient';

export const SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive',
];

function buildWorkspaceProvider(loginHint?: string | null) {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  if (loginHint) {
    provider.setCustomParameters({
      login_hint: loginHint,
      prompt: 'consent',
    });
  } else {
    provider.setCustomParameters({ prompt: 'consent' });
  }
  return provider;
}

const legacySheetsProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => legacySheetsProvider.addScope(scope));

let isSigningIn = false;
// In-memory access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
const tokenListeners = new Set<(connected: boolean) => void>();

function notifyTokenListeners() {
  const connected = Boolean(cachedAccessToken);
  tokenListeners.forEach((cb) => cb(connected));
}

export const subscribeWorkspaceConnection = (
  listener: (connected: boolean) => void
) => {
  tokenListeners.add(listener);
  listener(Boolean(cachedAccessToken));
  return () => {
    tokenListeners.delete(listener);
  };
};

export const clearWorkspaceAccessToken = () => {
  cachedAccessToken = null;
  notifyTokenListeners();
};

export const getWorkspaceAccessToken = (): string | null => cachedAccessToken;

export const authorizeGoogleWorkspace = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const current = auth.currentUser;
    const provider = buildWorkspaceProvider(current?.email);

    const result = current
      ? await reauthenticateWithPopup(current, provider)
      : await signInWithPopup(auth, provider);

    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Could not obtain Google Docs and Drive authorization. Please grant the requested permissions and try again.'
      );
    }

    cachedAccessToken = credential.accessToken;
    notifyTokenListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/user-mismatch') {
      throw new Error(
        'Please authorize Google Docs and Drive using the same Google account you used to sign into CAS Content Hub.'
      );
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error(
        'Google authorization popup was closed before completing consent.'
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Browser blocked the Google authorization popup. Please allow popups for this site and retry.'
      );
    }
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
        notifyTokenListeners();
      }
      onAuthCleared?.(user);
    }
  });
};

export const signInWithGoogleForSheets = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, legacySheetsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not retrieve a Google Workspace access token.');
    }
    cachedAccessToken = credential.accessToken;
    notifyTokenListeners();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getSheetsAccessToken = (): string | null => cachedAccessToken;

export const signOutGoogleSheets = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  notifyTokenListeners();
};
