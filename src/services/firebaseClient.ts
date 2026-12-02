import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(firebaseApp);
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn('Auth persistence setup warning:', err);
});

const databaseId = (firebaseConfig as { firestoreDatabaseId?: string })
  .firestoreDatabaseId;
export const db = databaseId
  ? getFirestore(firebaseApp, databaseId)
  : getFirestore(firebaseApp);

export const googleLoginProvider = new GoogleAuthProvider();
googleLoginProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testFirestoreConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

export type CasProgram = 'BACOMM' | 'BSSW';
export type CasAccountRole = 'team_member' | 'team_head';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  program: CasProgram;
  section: string;
  profilePicture: string;
  schoolId: string;
  role: CasAccountRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RegistrationFormInput {
  fullName: string;
  program: CasProgram;
  section: string;
  schoolId: string;
  profilePictureFile?: File | null;
}

export interface VerifiedSessionResponse {
  authenticated: boolean;
  registered: boolean;
  uid?: string;
  email?: string;
  profile?: UserProfile;
  error?: string;
  message?: string;
}

export interface TeamHeadAuthorizeResponse {
  authorized: boolean;
  registered?: boolean;
  email?: string;
  uid?: string;
  profile?: UserProfile;
  message?: string;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_DATA_URL_LENGTH = 42000;

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion. Click Continue with Google whenever you are ready.';
    case 'auth/cancelled-popup-request':
      return 'A Google sign-in window is already open. Please complete or close the existing popup.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error during Google sign-in. Please check your connection and try again.';
    case 'auth/user-disabled':
      return 'This Google account has been disabled.';
    default:
      return error instanceof Error
        ? error.message
        : 'Unable to sign in with Google right now.';
  }
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleLoginProvider);
  if (!result.user.email || !result.user.emailVerified) {
    await signOut(auth);
    throw new Error(
      'A verified Google email address is required to access CAS Content Hub.'
    );
  }
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

/**
 * Compresses a selected avatar locally into a lightweight JPEG/WEBP data URI
 * so profile setup completes instantly without blocking on external bucket uploads.
 */
export async function uploadProfilePicture(
  _uid: string,
  file: File
): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Profile picture must be a JPG, PNG, or WEBP image.');
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    throw new Error('Profile picture must be 5 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('Unable to read the selected profile picture.'));
      image.src = objectUrl;
    });

    const renderDataUrl = (maxDim: number, mime: string, quality: number) => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to process profile picture.');
      }
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL(mime, quality);
    };

    const candidates = [
      renderDataUrl(160, 'image/webp', 0.82),
      renderDataUrl(160, 'image/jpeg', 0.8),
      renderDataUrl(120, 'image/jpeg', 0.72),
      renderDataUrl(96, 'image/jpeg', 0.65),
    ];

    const validDataUrl = candidates.find(
      (url) =>
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) &&
        url.length <= MAX_AVATAR_DATA_URL_LENGTH
    );

    if (!validDataUrl) {
      throw new Error(
        'Selected image is too complex to compress. Please pick a smaller photo.'
      );
    }
    return validDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return null;
    }
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function createProfileDirect(
  user: User,
  input: RegistrationFormInput,
  role: CasAccountRole
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const profilePictureUrl = input.profilePictureFile
    ? await uploadProfilePicture(user.uid, input.profilePictureFile)
    : '';

  const nowIso = new Date().toISOString();
  const baseProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
    uid: user.uid,
    fullName: input.fullName.trim(),
    email: (user.email || '').trim(),
    program: input.program,
    section: input.section.trim(),
    profilePicture: profilePictureUrl,
    schoolId: input.schoolId.trim(),
    role,
  };

  try {
    await setDoc(doc(db, 'users', user.uid), {
      ...baseProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...baseProfile,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    if (code === 'permission-denied' && role === 'team_head') {
      throw new Error(
        'New Team Head account registration is currently turned off or this Google account is already registered.'
      );
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function registerTeamMemberProfile(
  user: User,
  input: RegistrationFormInput
): Promise<UserProfile> {
  return createProfileDirect(user, input, 'team_member');
}

export async function fetchVerifiedSession(
  idToken: string
): Promise<{ ok: boolean; status: number; data: VerifiedSessionResponse }> {
  const res = await fetch('/api/auth/session', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await res.json()) as VerifiedSessionResponse;
  return { ok: res.ok, status: res.status, data };
}

export async function authorizeTeamHeadAccess(
  idToken: string
): Promise<{ ok: boolean; status: number; data: TeamHeadAuthorizeResponse }> {
  const res = await fetch('/api/auth/team-head/authorize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
  });
  const data = (await res.json()) as TeamHeadAuthorizeResponse;
  return { ok: res.ok, status: res.status, data };
}

export async function registerTeamHeadAccount(
  user: User,
  input: RegistrationFormInput
): Promise<UserProfile> {
  return createProfileDirect(user, input, 'team_head');
}

export async function fetchTeamHeadRegistrationStatus(): Promise<boolean> {
  const path = 'platform_settings/registration';
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'registration'));
    if (!snap.exists()) {
      return true;
    }
    const data = snap.data() as { teamHeadRegistrationOpen?: boolean };
    return data.teamHeadRegistrationOpen !== false;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setTeamHeadRegistrationOpen(
  actor: UserProfile,
  open: boolean
): Promise<boolean> {
  const path = 'platform_settings/registration';
  try {
    await setDoc(doc(db, 'platform_settings', 'registration'), {
      teamHeadRegistrationOpen: open,
      updatedByUid: actor.uid,
      updatedByEmail: actor.email,
      updatedAt: serverTimestamp(),
    });
    return open;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
