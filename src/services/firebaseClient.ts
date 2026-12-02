import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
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

export type CasProgram = 'BACOMM' | 'BSSW';
export type CasAccountRole = 'team_member' | 'team_head' | 'owner';
export type AuthProviderType = 'password' | 'google.com';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  program: CasProgram;
  section: string;
  profilePicture: string;
  schoolId: string;
  role: CasAccountRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  accountStatus?: 'Active' | 'Suspended';
  teamPosition?: string;
  authProvider?: AuthProviderType;
  authorizationClaims?: Record<string, boolean>;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function isOwnerProfile(profile?: UserProfile | null): boolean {
  return Boolean(profile && profile.role === 'owner' && profile.isOwner === true);
}

export function isStaffAdminProfile(profile?: UserProfile | null): boolean {
  return Boolean(
    profile && (isOwnerProfile(profile) || profile.role === 'team_head')
  );
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authStatus: string;
  userRole: string;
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

let cachedActiveRole = 'unloaded';

export function setActiveDiagnosticRole(role?: string | null) {
  cachedActiveRole = role ? String(role) : 'unassigned';
}

export function getAuthStatusLabel(): string {
  const user = auth.currentUser;
  if (!user) return 'Signed out';
  const isGoogle = user.providerData.some(
    (p) => p.providerId === 'google.com'
  );
  const providerLabel = isGoogle
    ? user.emailVerified
      ? 'Google (verified)'
      : 'Google (unverified)'
    : 'Email/Password';
  return `Signed in (${providerLabel})`;
}

export function formatFirestoreErrorMessage(
  error: unknown,
  context: {
    operationType: OperationType;
    path: string | null;
    currentRole?: string | null;
  }
): string {
  const rawMessage =
    error instanceof Error ? error.message : String(error || 'Unknown error');

  if (rawMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
      if (parsed.error && parsed.operationType) {
        return `${parsed.error} (Operation: ${parsed.operationType}, Resource: ${
          parsed.path || 'unknown'
        }, Auth: ${parsed.authStatus || getAuthStatusLabel()}, Role: ${
          parsed.userRole || context.currentRole || cachedActiveRole
        })`;
      }
    } catch {
      // fall through
    }
  }

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  const roleLabel = context.currentRole || cachedActiveRole;
  const authLabel = getAuthStatusLabel();
  const pathLabel = context.path || 'unknown';

  const baseReason =
    code === 'permission-denied' ||
    rawMessage.includes('Missing or insufficient permissions')
      ? 'Missing or insufficient permissions.'
      : rawMessage;

  return `${baseReason} (Operation: ${context.operationType}, Resource: ${pathLabel}, Auth: ${authLabel}, Role: ${roleLabel})`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  currentRole?: string | null
): never {
  const authStatus = getAuthStatusLabel();
  const userRole = currentRole || cachedActiveRole;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authStatus,
    userRole,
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
  };
  console.error(
    'Firestore Error:',
    JSON.stringify({
      error: errInfo.error,
      operationType: errInfo.operationType,
      path: errInfo.path,
      authStatus: errInfo.authStatus,
      userRole: errInfo.userRole,
      hasUser: Boolean(auth.currentUser?.uid),
    })
  );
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

export interface RegistrationFormInput {
  fullName: string;
  program: CasProgram;
  section: string;
  schoolId: string;
  profilePictureFile?: File | null;
}

export interface ManualRegistrationInput extends RegistrationFormInput {
  email: string;
  password: string;
  confirmPassword: string;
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
  activeTeamHeadCount?: number;
  maxTeamHeads?: number;
  message?: string;
}

export interface OwnerClaimStatusResponse {
  claimed: boolean;
  callerIsOwner: boolean;
  callerEligible: boolean;
  secretConfigured: boolean;
  iamReady: boolean;
}

export interface OwnerAdminOverviewResponse {
  maxTeamHeads: number;
  activeTeamHeadCount: number;
  totalTeamHeadCount: number;
  overLimit: boolean;
  ownerConfig: {
    ownerUid: string;
    ownerEmail: string;
    ownerName: string;
    claimedAt: string;
  } | null;
  users: UserProfile[];
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_DATA_URL_LENGTH = 42000;
export const EMAIL_ADDRESS_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SCHOOL_ID_REGEX = /^[a-zA-Z0-9-]+$/;

export function inferAuthProvider(user: User): AuthProviderType {
  return user.providerData.some((p) => p.providerId === 'google.com')
    ? 'google.com'
    : 'password';
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/missing-email':
      return 'Please enter your email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email address is already registered. Please sign in or reset your password.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many unsuccessful attempts. Please wait a few moments before trying again or reset your password.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in using your registered email and password.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not currently enabled in Firebase Authentication.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion. Click Continue with Google whenever you are ready.';
    case 'auth/cancelled-popup-request':
      return 'A Google sign-in window is already open. Please complete or close the existing popup.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Network error during authentication. Please check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    default: {
      if (error instanceof Error) {
        if (error.message.startsWith('{')) {
          return formatFirestoreErrorMessage(error, {
            operationType: OperationType.GET,
            path: 'users',
          });
        }
        return error.message;
      }
      return 'Unable to complete authentication right now.';
    }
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

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const trimmedEmail = email.trim();
  if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }
  const result = await signInWithEmailAndPassword(auth, trimmedEmail, password);
  return result.user;
}

export async function sendPasswordRecoveryEmail(email: string): Promise<void> {
  const trimmedEmail = email.trim();
  if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
    throw new Error('Please enter a valid email address to reset your password.');
  }
  await sendPasswordResetEmail(auth, trimmedEmail);
}

export async function signOutAccount(): Promise<void> {
  setActiveDiagnosticRole(null);
  await signOut(auth);
}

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
      setActiveDiagnosticRole('unregistered');
      return null;
    }
    const profile = snap.data() as UserProfile;
    setActiveDiagnosticRole(profile.role);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

async function createTeamMemberProfileDirect(
  user: User,
  input: RegistrationFormInput,
  authProvider: AuthProviderType,
  precomputedPictureUrl?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const profilePictureUrl =
    precomputedPictureUrl !== undefined
      ? precomputedPictureUrl
      : input.profilePictureFile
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
    role: 'team_member',
    isOwner: false,
    isAdmin: false,
    accountStatus: 'Active',
    authProvider,
  };

  try {
    const existingSnap = await getDoc(doc(db, 'users', user.uid));
    if (existingSnap.exists()) {
      throw new Error(
        'An account profile already exists for this user. Please sign in instead.'
      );
    }

    await setDoc(doc(db, 'users', user.uid), {
      ...baseProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setActiveDiagnosticRole('team_member');
    return {
      ...baseProfile,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path, 'team_member');
  }
}

export async function registerTeamMemberProfile(
  user: User,
  input: RegistrationFormInput
): Promise<UserProfile> {
  return createTeamMemberProfileDirect(user, input, inferAuthProvider(user));
}

export async function registerWithEmailPassword(
  input: ManualRegistrationInput
): Promise<UserProfile> {
  const trimmedName = input.fullName.trim();
  const trimmedSection = input.section.trim();
  const trimmedSchoolId = input.schoolId.trim();
  const trimmedEmail = input.email.trim();

  if (trimmedName.length < 2 || trimmedName.length > 120) {
    throw new Error('Full Name must be between 2 and 120 characters.');
  }
  if (input.program !== 'BACOMM' && input.program !== 'BSSW') {
    throw new Error('Program must be either BACOMM or BSSW.');
  }
  if (trimmedSection.length < 1 || trimmedSection.length > 40) {
    throw new Error('Section must be between 1 and 40 characters.');
  }
  if (
    !SCHOOL_ID_REGEX.test(trimmedSchoolId) ||
    trimmedSchoolId.length < 2 ||
    trimmedSchoolId.length > 40
  ) {
    throw new Error('School ID must be 2 to 40 letters, numbers, or hyphens.');
  }
  if (!EMAIL_ADDRESS_REGEX.test(trimmedEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (input.password.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  if (input.password !== input.confirmPassword) {
    throw new Error('Password and Confirm Password do not match.');
  }

  const preparedPictureUrl = input.profilePictureFile
    ? await uploadProfilePicture('pending', input.profilePictureFile)
    : '';

  const credential = await createUserWithEmailAndPassword(
    auth,
    trimmedEmail,
    input.password
  );
  const createdUser = credential.user;

  try {
    await updateProfile(createdUser, { displayName: trimmedName }).catch(
      () => undefined
    );
    return await createTeamMemberProfileDirect(
      createdUser,
      {
        fullName: trimmedName,
        program: input.program,
        section: trimmedSection,
        schoolId: trimmedSchoolId,
        profilePictureFile: null,
      },
      'password',
      preparedPictureUrl
    );
  } catch (err) {
    await deleteUser(createdUser).catch(() => undefined);
    throw err;
  }
}

async function parseJsonResponseSafely<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    const rawText = await res.text().catch(() => '');
    const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
    throw new Error(
      `Server returned an unexpected response (${res.status})${
        snippet && !snippet.startsWith('<') ? `: ${snippet}` : '.'
      }`
    );
  }
  return (await res.json()) as T;
}

async function authorizedApiRequest<T>(
  user: User,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const idToken = await user.getIdToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await parseJsonResponseSafely<
    T & { message?: string; error?: string }
  >(res);
  if (!res.ok) {
    throw new Error(data.message || data.error || `Request failed (${res.status}).`);
  }
  return data;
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
  const data = await parseJsonResponseSafely<VerifiedSessionResponse>(res);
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
  const data = await parseJsonResponseSafely<TeamHeadAuthorizeResponse>(res);
  return { ok: res.ok, status: res.status, data };
}

export async function registerTeamHeadAccount(
  user: User,
  input: RegistrationFormInput
): Promise<UserProfile> {
  const profilePicture = input.profilePictureFile
    ? await uploadProfilePicture(user.uid, input.profilePictureFile)
    : '';

  const result = await authorizedApiRequest<{
    ok: boolean;
    profile: UserProfile;
  }>(user, '/api/auth/team-head/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: input.fullName.trim(),
      program: input.program,
      section: input.section.trim(),
      schoolId: input.schoolId.trim(),
      profilePicture,
    }),
  });

  await user.getIdToken(true).catch(() => undefined);
  setActiveDiagnosticRole(result.profile.role);
  return result.profile;
}

export async function fetchOwnerClaimStatus(
  user: User
): Promise<OwnerClaimStatusResponse> {
  return authorizedApiRequest<OwnerClaimStatusResponse>(
    user,
    '/api/owner/claim-status',
    { method: 'GET' }
  );
}

export async function claimOwnerAccount(
  user: User,
  payload: { claimSecret?: string; setupPassphrase?: string }
): Promise<UserProfile> {
  const result = await authorizedApiRequest<{
    ok: boolean;
    profile: UserProfile;
  }>(user, '/api/owner/claim', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await user.getIdToken(true).catch(() => undefined);
  setActiveDiagnosticRole(result.profile.role);
  return result.profile;
}

export async function fetchOwnerAdminOverview(
  user: User
): Promise<OwnerAdminOverviewResponse> {
  return authorizedApiRequest<OwnerAdminOverviewResponse>(
    user,
    '/api/admin/overview',
    { method: 'GET' }
  );
}

export async function updateTeamHeadLimit(
  user: User,
  maxTeamHeads: number
): Promise<{
  ok: boolean;
  maxTeamHeads: number;
  activeTeamHeadCount: number;
  overLimit: boolean;
  warning: string | null;
}> {
  return authorizedApiRequest(user, '/api/admin/team-head-limit', {
    method: 'PUT',
    body: JSON.stringify({ maxTeamHeads }),
  });
}

export async function updateUserRoleAsOwner(
  user: User,
  targetUid: string,
  role: 'team_head' | 'team_member'
): Promise<UserProfile> {
  const res = await authorizedApiRequest<{
    ok: boolean;
    profile: UserProfile;
  }>(user, `/api/admin/users/${encodeURIComponent(targetUid)}/role`, {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
  return res.profile;
}

export async function updateUserStatusAdmin(
  user: User,
  targetUid: string,
  accountStatus: 'Active' | 'Suspended'
): Promise<UserProfile> {
  const res = await authorizedApiRequest<{
    ok: boolean;
    profile: UserProfile;
  }>(user, `/api/admin/users/${encodeURIComponent(targetUid)}/status`, {
    method: 'POST',
    body: JSON.stringify({ accountStatus }),
  });
  return res.profile;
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
    handleFirestoreError(error, OperationType.WRITE, path, actor.role);
  }
}
