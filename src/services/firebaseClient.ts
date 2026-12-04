import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  linkWithPopup,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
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
  firstName?: string;
  lastName?: string;
  nickname?: string;
  fullName: string;
  email: string;
  program: CasProgram;
  section: string;
  profilePicture: string;
  schoolId: string;
  role: CasAccountRole;
  hasVisitedDashboard?: boolean;
  isOwner?: boolean;
  isAdmin?: boolean;
  accountStatus?: 'Active' | 'Suspended';
  teamPosition?: string;
  authProvider?: AuthProviderType;
  authorizationClaims?: Record<string, boolean>;
  promotionNoticePending?: boolean;
  promotedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function composeFullName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function isUserProfileComplete(profile?: UserProfile | null): boolean {
  return Boolean(
    profile &&
      profile.firstName?.trim() &&
      profile.lastName?.trim() &&
      profile.nickname?.trim()
  );
}

export function deriveSuggestedNamesFromFullName(fullName?: string): {
  firstName: string;
  lastName: string;
} {
  const cleaned = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.includes('@')) {
    return { firstName: '', lastName: '' };
  }
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: parts[0] || '', lastName: '' };
  }
  return {
    firstName: parts.slice(0, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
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
  firstName: string;
  lastName: string;
  nickname: string;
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
  emailVerified: boolean;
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

export async function linkOrSignInGoogleForPromotedUser(
  expectedEmail?: string
): Promise<User> {
  const current = auth.currentUser;
  if (!current) {
    return signInWithGoogleAccount();
  }

  const alreadyGoogle = current.providerData.some(
    (p) => p.providerId === 'google.com'
  );
  if (alreadyGoogle && current.emailVerified) {
    return current;
  }

  try {
    const linked = await linkWithPopup(current, googleLoginProvider);
    await linked.user.reload().catch(() => undefined);
    if (!linked.user.emailVerified) {
      throw new Error(
        'A verified Google email address is required to access the Team Head Portal.'
      );
    }
    return linked.user;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';

    if (code === 'auth/provider-already-linked') {
      await current.reload().catch(() => undefined);
      return current;
    }

    if (code === 'auth/credential-already-in-use') {
      const signedInGoogleUser = await signInWithGoogleAccount();
      if (
        expectedEmail &&
        (signedInGoogleUser.email || '').trim().toLowerCase() !==
          expectedEmail.trim().toLowerCase()
      ) {
        throw new Error(
          `Please sign in with the Google account matching your profile (${expectedEmail}) so we can verify your promoted account without creating duplicates.`
        );
      }
      return signedInGoogleUser;
    }

    throw err;
  }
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

export async function compressSeriesCoverImage(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Cover image must be a JPG, PNG, or WEBP image.');
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    throw new Error('Cover image must be 5 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('Unable to read the selected cover image.'));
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
        throw new Error('Unable to process cover image.');
      }
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL(mime, quality);
    };

    const candidates = [
      renderDataUrl(560, 'image/webp', 0.8),
      renderDataUrl(480, 'image/jpeg', 0.78),
      renderDataUrl(360, 'image/jpeg', 0.7),
      renderDataUrl(280, 'image/jpeg', 0.62),
    ];

    const validDataUrl = candidates.find(
      (url) =>
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url) &&
        url.length <= 62000
    );

    if (!validDataUrl) {
      throw new Error(
        'Selected cover image is too complex to compress. Please choose a simpler or smaller image.'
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
    const profile = { ...(snap.data() as UserProfile), uid: snap.id };
    setActiveDiagnosticRole(profile.role);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onProfile: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        setActiveDiagnosticRole('unregistered');
        onProfile(null);
        return;
      }
      const profile = { ...(snap.data() as UserProfile), uid: snap.id };
      setActiveDiagnosticRole(profile.role);
      onProfile(profile);
    },
    (error) => {
      if (onError) {
        onError(
          new Error(
            formatFirestoreErrorMessage(error, {
              operationType: OperationType.GET,
              path,
            })
          )
        );
      }
    }
  );
}

async function createTeamMemberProfileDirect(
  user: User,
  input: RegistrationFormInput,
  authProvider: AuthProviderType,
  precomputedPictureUrl?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const nickname = input.nickname.trim().slice(0, 40);
  const fullName = composeFullName(firstName, lastName);

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name must be between 1 and 60 characters.');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name must be between 1 and 60 characters.');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname must be between 1 and 40 characters.');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('First Name and Last Name combined must be at least 2 characters.');
  }

  const profilePictureUrl =
    precomputedPictureUrl !== undefined
      ? precomputedPictureUrl
      : input.profilePictureFile
      ? await uploadProfilePicture(user.uid, input.profilePictureFile)
      : '';

  const nowIso = new Date().toISOString();
  const baseProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
    uid: user.uid,
    firstName,
    lastName,
    nickname,
    fullName,
    email: (user.email || '').trim(),
    program: input.program,
    section: input.section.trim(),
    profilePicture: profilePictureUrl,
    schoolId: input.schoolId.trim(),
    role: 'team_member',
    hasVisitedDashboard: false,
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
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const nickname = input.nickname.trim();
  const trimmedName = composeFullName(firstName, lastName);
  const trimmedSection = input.section.trim();
  const trimmedSchoolId = input.schoolId.trim();
  const trimmedEmail = input.email.trim();

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name must be between 1 and 60 characters.');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name must be between 1 and 60 characters.');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname must be between 1 and 40 characters.');
  }
  if (trimmedName.length < 2 || trimmedName.length > 120) {
    throw new Error('First Name and Last Name combined must be between 2 and 120 characters.');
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
        firstName,
        lastName,
        nickname,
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

const OWNER_ELIGIBLE_FULL_NAME = 'John Lloyd Romero';
const OWNER_ELIGIBLE_EMAIL = 'johnlloydyesha@gmail.com';
const DEFAULT_MAX_TEAM_HEADS = 5;

function genGovernanceId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function writeGovernanceActivityLog(
  actor: { uid: string; fullName: string; role: CasAccountRole },
  input: {
    action: string;
    targetType: 'member' | 'settings';
    targetId: string;
    targetTitle: string;
    details: string;
  }
): Promise<void> {
  const id = genGovernanceId('log');
  await setDoc(doc(db, 'activity_logs', id), {
    id,
    actorUid: actor.uid,
    actorName: actor.fullName.slice(0, 120) || 'Administrator',
    actorRole: actor.role,
    action: input.action.slice(0, 120),
    targetType: input.targetType,
    targetId: input.targetId.slice(0, 128),
    targetTitle: input.targetTitle.slice(0, 200),
    details: input.details.slice(0, 600),
    createdAt: serverTimestamp(),
  });
}

async function verifyOwnerSessionWithServer(user: User): Promise<void> {
  if (!user.emailVerified) {
    throw new Error(
      'Verified Google Sign-In is required for Owner authorization.'
    );
  }
  const idToken = await user.getIdToken();
  let response: globalThis.Response;
  try {
    response = await fetch('/api/auth/verify-owner', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    throw new Error(
      'Unable to reach server-side Owner verification service. Please retry.'
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new Error('Server-side Owner verification failed.');
    }
    return;
  }

  const payload = (await response.json().catch(() => null)) as {
    verifiedOwner?: boolean;
    error?: string;
  } | null;

  if (!response.ok || !payload?.verifiedOwner) {
    throw new Error(
      payload?.error ||
        'Server-side Owner authorization check rejected this session.'
    );
  }
}

export async function authorizeTeamHeadUser(
  user: User
): Promise<TeamHeadAuthorizeResponse> {
  const existingProfile = await getUserProfile(user.uid);
  const isVerifiedGoogle =
    Boolean(user.emailVerified) &&
    user.providerData.some((p) => p.providerId === 'google.com');

  if (existingProfile) {
    if (existingProfile.accountStatus === 'Suspended') {
      return {
        authorized: false,
        message:
          'Your account is currently suspended. Contact the Owner or a Team Head administrator.',
      };
    }

    if (isOwnerProfile(existingProfile)) {
      return {
        authorized: true,
        registered: true,
        profile: existingProfile,
      };
    }

    if (existingProfile.role !== 'team_head') {
      return {
        authorized: false,
        message:
          'Your account is registered as a Team Member and cannot access the Team Head Portal.',
      };
    }

    if (!isVerifiedGoogle) {
      return {
        authorized: false,
        message:
          'Verified Google Sign-In is required for Team Head accounts.',
      };
    }

    if (
      existingProfile.authProvider !== 'google.com' ||
      existingProfile.promotionNoticePending === true
    ) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          authProvider: 'google.com',
          promotionNoticePending: false,
          updatedAt: serverTimestamp(),
        });
        const syncedProfile: UserProfile = {
          ...existingProfile,
          uid: user.uid,
          authProvider: 'google.com',
          promotionNoticePending: false,
        };
        setActiveDiagnosticRole(syncedProfile.role);
        return {
          authorized: true,
          registered: true,
          profile: syncedProfile,
        };
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users/${user.uid}`,
          existingProfile.role
        );
      }
    }

    setActiveDiagnosticRole(existingProfile.role);
    return {
      authorized: true,
      registered: true,
      profile: existingProfile,
    };
  }

  if (!isVerifiedGoogle) {
    return {
      authorized: false,
      message:
        'Verified Google Sign-In is required to register or sign in as a Team Head.',
    };
  }

  const registrationOpen = await fetchTeamHeadRegistrationStatus();
  if (!registrationOpen) {
    return {
      authorized: false,
      message:
        'New Team Head account registration is currently turned off. Existing Team Heads and the Owner can still sign in.',
    };
  }

  try {
    const limitSnap = await getDoc(doc(db, 'system_config', 'team_head_limit'));
    if (limitSnap.exists()) {
      const data = limitSnap.data() as {
        maxTeamHeads?: number;
        activeTeamHeadCount?: number;
      };
      const maxTeamHeads =
        typeof data.maxTeamHeads === 'number' && data.maxTeamHeads >= 1
          ? data.maxTeamHeads
          : DEFAULT_MAX_TEAM_HEADS;
      const activeTeamHeadCount =
        typeof data.activeTeamHeadCount === 'number'
          ? data.activeTeamHeadCount
          : 0;
      if (
        typeof data.activeTeamHeadCount === 'number' &&
        activeTeamHeadCount >= maxTeamHeads
      ) {
        return {
          authorized: false,
          message: `Team Head account limit reached (${activeTeamHeadCount}/${maxTeamHeads}). Ask the Owner to increase the Team Head Account Limit or deactivate an existing Team Head account.`,
        };
      }
      return {
        authorized: true,
        registered: false,
        email: (user.email || '').toLowerCase(),
        uid: user.uid,
        activeTeamHeadCount,
        maxTeamHeads,
      };
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.GET,
      'system_config/team_head_limit'
    );
  }

  return {
    authorized: true,
    registered: false,
    email: (user.email || '').toLowerCase(),
    uid: user.uid,
    activeTeamHeadCount: 0,
    maxTeamHeads: DEFAULT_MAX_TEAM_HEADS,
  };
}

export async function registerTeamHeadAccount(
  user: User,
  input: RegistrationFormInput
): Promise<UserProfile> {
  const isVerifiedGoogle =
    Boolean(user.emailVerified) &&
    user.providerData.some((p) => p.providerId === 'google.com');
  if (!isVerifiedGoogle) {
    throw new Error(
      'Verified Google Sign-In is required for Team Head registration.'
    );
  }

  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const nickname = input.nickname.trim().slice(0, 40);
  const trimmedName = composeFullName(firstName, lastName);
  const trimmedSection = input.section.trim();
  const trimmedSchoolId = input.schoolId.trim();

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name must be between 1 and 60 characters.');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name must be between 1 and 60 characters.');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname must be between 1 and 40 characters.');
  }
  if (trimmedName.length < 2 || trimmedName.length > 120) {
    throw new Error('First Name and Last Name combined must be between 2 and 120 characters.');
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

  const profilePicture = input.profilePictureFile
    ? await uploadProfilePicture(user.uid, input.profilePictureFile)
    : '';

  const userRef = doc(db, 'users', user.uid);
  const regRef = doc(db, 'platform_settings', 'registration');
  const limitRef = doc(db, 'system_config', 'team_head_limit');
  const nowIso = new Date().toISOString();

  let slotDetails = 'Registered Team Head account';

  const createdProfile: UserProfile = {
    uid: user.uid,
    firstName,
    lastName,
    nickname,
    fullName: trimmedName,
    email: (user.email || '').trim(),
    program: input.program,
    section: trimmedSection,
    profilePicture,
    schoolId: trimmedSchoolId,
    role: 'team_head',
    hasVisitedDashboard: false,
    isOwner: false,
    isAdmin: true,
    accountStatus: 'Active',
    authProvider: 'google.com',
  };

  try {
    await runTransaction(db, async (tx) => {
      const [userSnap, regSnap, limitSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(regRef),
        tx.get(limitRef),
      ]);

      if (userSnap.exists()) {
        throw new Error('An account profile already exists for this Google user.');
      }

      const regOpen =
        !regSnap.exists() || regSnap.data()?.teamHeadRegistrationOpen !== false;
      if (!regOpen) {
        throw new Error(
          'New Team Head account registration is currently turned off.'
        );
      }

      if (limitSnap.exists()) {
        const limitData = limitSnap.data() as {
          maxTeamHeads?: number;
          activeTeamHeadCount?: number;
        };
        const maxTeamHeads =
          typeof limitData.maxTeamHeads === 'number' &&
          limitData.maxTeamHeads >= 1
            ? limitData.maxTeamHeads
            : DEFAULT_MAX_TEAM_HEADS;
        if (typeof limitData.activeTeamHeadCount === 'number') {
          if (limitData.activeTeamHeadCount >= maxTeamHeads) {
            throw new Error(
              `Team Head account limit reached (${limitData.activeTeamHeadCount}/${maxTeamHeads}). Only the Owner can raise the Team Head limit.`
            );
          }
          const nextCount = limitData.activeTeamHeadCount + 1;
          tx.update(limitRef, {
            activeTeamHeadCount: nextCount,
            updatedAt: serverTimestamp(),
          });
          slotDetails = `Slot ${nextCount}/${maxTeamHeads}`;
        }
      }

      tx.set(userRef, {
        ...createdProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    setActiveDiagnosticRole('team_head');
    await writeGovernanceActivityLog(
      { uid: user.uid, fullName: trimmedName, role: 'team_head' },
      {
        action: 'Registered new Team Head account',
        targetType: 'member',
        targetId: user.uid,
        targetTitle: trimmedName,
        details: slotDetails,
      }
    ).catch(() => undefined);

    return {
      ...createdProfile,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already exists') ||
        error.message.includes('turned off') ||
        error.message.includes('limit reached'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`, 'team_head');
  }
}

export async function fetchOwnerClaimStatus(
  user: User
): Promise<OwnerClaimStatusResponse> {
  const callerProfile = await getUserProfile(user.uid);
  const callerEmail = (user.email || callerProfile?.email || '')
    .trim()
    .toLowerCase();
  const callerEligible =
    callerProfile?.fullName?.trim() === OWNER_ELIGIBLE_FULL_NAME &&
    callerEmail === OWNER_ELIGIBLE_EMAIL;
  const emailVerified = Boolean(user.emailVerified);

  if (!callerEligible && !isOwnerProfile(callerProfile)) {
    return {
      claimed: false,
      callerIsOwner: false,
      callerEligible: false,
      emailVerified,
      secretConfigured: false,
      iamReady: true,
    };
  }

  try {
    const ownerSnap = await getDoc(doc(db, 'system_config', 'owner'));
    const ownerUid = ownerSnap.exists()
      ? String(ownerSnap.data()?.ownerUid || '')
      : '';
    return {
      claimed: ownerSnap.exists() && Boolean(ownerUid),
      callerIsOwner:
        ownerSnap.exists() &&
        ownerUid === user.uid &&
        isOwnerProfile(callerProfile),
      callerEligible,
      emailVerified,
      secretConfigured: false,
      iamReady: true,
    };
  } catch (error) {
    if (!emailVerified && callerEligible) {
      return {
        claimed: false,
        callerIsOwner: false,
        callerEligible: true,
        emailVerified: false,
        secretConfigured: false,
        iamReady: true,
      };
    }
    handleFirestoreError(
      error,
      OperationType.GET,
      'system_config/owner',
      callerProfile?.role
    );
  }
}

export async function claimOwnerAccount(user: User): Promise<UserProfile> {
  await user.reload().catch(() => undefined);
  const currentUser = auth.currentUser || user;
  const normalizedEmail = (currentUser.email || '').trim().toLowerCase();

  if (normalizedEmail !== OWNER_ELIGIBLE_EMAIL) {
    throw new Error(
      'This account is not eligible for the initial Owner claim.'
    );
  }
  if (!currentUser.emailVerified) {
    throw new Error(
      'Please verify your identity with Google Sign-In before executing the one-time Owner claim.'
    );
  }

  const ownerRef = doc(db, 'system_config', 'owner');
  const userRef = doc(db, 'users', currentUser.uid);

  let updatedProfile: UserProfile | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const [ownerSnap, userSnap] = await Promise.all([
        tx.get(ownerRef),
        tx.get(userRef),
      ]);

      if (ownerSnap.exists()) {
        throw new Error(
          'Owner privileges have already been permanently claimed and locked.'
        );
      }
      if (!userSnap.exists()) {
        throw new Error(
          'Complete your account profile registration before claiming Owner privileges.'
        );
      }

      const userData = userSnap.data() as UserProfile;
      if ((userData.fullName || '').trim() !== OWNER_ELIGIBLE_FULL_NAME) {
        throw new Error(
          'This account is not eligible for the initial Owner claim.'
        );
      }
      if (userData.accountStatus === 'Suspended') {
        throw new Error('A suspended account cannot claim Owner privileges.');
      }

      tx.set(ownerRef, {
        ownerUid: currentUser.uid,
        ownerFullName: OWNER_ELIGIBLE_FULL_NAME,
        claimed: true,
        claimedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        role: 'owner',
        isOwner: true,
        isAdmin: true,
        accountStatus: 'Active',
        authorizationClaims: {
          owner: true,
          admin: true,
        },
        updatedAt: serverTimestamp(),
      });

      updatedProfile = {
        ...userData,
        uid: currentUser.uid,
        role: 'owner',
        isOwner: true,
        isAdmin: true,
        accountStatus: 'Active',
        authorizationClaims: { owner: true, admin: true },
        updatedAt: new Date().toISOString(),
      };
    });

    if (!updatedProfile) {
      throw new Error('Unable to complete Owner claim.');
    }

    setActiveDiagnosticRole('owner');

    // Sync Team Head limit singleton and audit log now that Owner role is active
    try {
      const [limitSnap, headsSnap] = await Promise.all([
        getDoc(doc(db, 'system_config', 'team_head_limit')),
        getDocs(
          query(collection(db, 'users'), where('role', '==', 'team_head'))
        ),
      ]);
      const activeHeadCount = headsSnap.docs.filter(
        (d) => (d.data() as UserProfile).accountStatus !== 'Suspended'
      ).length;
      const existingMax = limitSnap.exists()
        ? Number((limitSnap.data() as { maxTeamHeads?: number }).maxTeamHeads)
        : 0;
      const nextMax =
        Number.isInteger(existingMax) && existingMax >= 1
          ? existingMax
          : Math.max(DEFAULT_MAX_TEAM_HEADS, activeHeadCount);

      await setDoc(doc(db, 'system_config', 'team_head_limit'), {
        maxTeamHeads: nextMax,
        activeTeamHeadCount: activeHeadCount,
        updatedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking limit initialization; Owner Governance view can initialize/save anytime
    }

    await writeGovernanceActivityLog(
      {
        uid: currentUser.uid,
        fullName: OWNER_ELIGIBLE_FULL_NAME,
        role: 'owner',
      },
      {
        action: 'Claimed permanent Owner / Super Admin identity',
        targetType: 'member',
        targetId: currentUser.uid,
        targetTitle: OWNER_ELIGIBLE_FULL_NAME,
        details: 'Bound Owner role permanently to verified Firebase UID.',
      }
    ).catch(() => undefined);

    return updatedProfile;
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      'system_config/owner',
      'team_member'
    );
  }
}

export async function fetchOwnerAdminOverview(
  user: User
): Promise<OwnerAdminOverviewResponse> {
  try {
    const [limitSnap, ownerSnap, usersSnap] = await Promise.all([
      getDoc(doc(db, 'system_config', 'team_head_limit')),
      getDoc(doc(db, 'system_config', 'owner')),
      getDocs(collection(db, 'users')),
    ]);

    const users = usersSnap.docs
      .map((d) => ({ ...(d.data() as UserProfile), uid: d.id }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const headUsers = users.filter((u) => u.role === 'team_head');
    const totalTeamHeadCount = headUsers.length;
    const activeTeamHeadCount = headUsers.filter(
      (u) => u.accountStatus !== 'Suspended'
    ).length;

    const rawMax = limitSnap.exists()
      ? (limitSnap.data() as { maxTeamHeads?: unknown }).maxTeamHeads
      : undefined;
    const maxTeamHeads =
      typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
        ? rawMax
        : DEFAULT_MAX_TEAM_HEADS;

    // Keep cached activeTeamHeadCount synchronized for Team Head registration gate
    const recordedCount = limitSnap.exists()
      ? (limitSnap.data() as { activeTeamHeadCount?: unknown }).activeTeamHeadCount
      : undefined;
    if (!limitSnap.exists() || recordedCount !== activeTeamHeadCount) {
      await setDoc(doc(db, 'system_config', 'team_head_limit'), {
        maxTeamHeads,
        activeTeamHeadCount,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }

    const ownerDoc = ownerSnap.exists()
      ? (ownerSnap.data() as {
          ownerUid?: string;
          ownerFullName?: string;
          claimedAt?: unknown;
        })
      : null;
    const ownerProfileRow = users.find((u) => u.uid === ownerDoc?.ownerUid);

    const rawClaimedAt = ownerDoc?.claimedAt;
    const claimedAtStr =
      rawClaimedAt &&
      typeof rawClaimedAt === 'object' &&
      'toDate' in rawClaimedAt &&
      typeof (rawClaimedAt as { toDate?: unknown }).toDate === 'function'
        ? (rawClaimedAt as { toDate: () => Date }).toDate().toISOString()
        : typeof rawClaimedAt === 'string'
        ? rawClaimedAt
        : '';

    return {
      maxTeamHeads,
      activeTeamHeadCount,
      totalTeamHeadCount,
      overLimit: activeTeamHeadCount > maxTeamHeads,
      ownerConfig: ownerDoc
        ? {
            ownerUid: String(ownerDoc.ownerUid || ''),
            ownerEmail: ownerProfileRow?.email || user.email || '',
            ownerName: String(
              ownerDoc.ownerFullName || OWNER_ELIGIBLE_FULL_NAME
            ),
            claimedAt: claimedAtStr,
          }
        : null,
      users,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users', 'owner');
  }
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
  if (!Number.isInteger(maxTeamHeads) || maxTeamHeads < 1 || maxTeamHeads > 100) {
    throw new Error(
      'Team Head account limit must be a positive whole integer between 1 and 100.'
    );
  }

  try {
    await verifyOwnerSessionWithServer(user);
    const [ownerProfile, headsSnap] = await Promise.all([
      getUserProfile(user.uid),
      getDocs(query(collection(db, 'users'), where('role', '==', 'team_head'))),
    ]);
    if (!isOwnerProfile(ownerProfile)) {
      throw new Error(
        'Only the verified CAS Content Hub Owner may update the Team Head limit.'
      );
    }

    const activeTeamHeadCount = headsSnap.docs.filter(
      (d) => (d.data() as UserProfile).accountStatus !== 'Suspended'
    ).length;

    await setDoc(doc(db, 'system_config', 'team_head_limit'), {
      maxTeamHeads,
      activeTeamHeadCount,
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });

    await writeGovernanceActivityLog(
      {
        uid: user.uid,
        fullName: ownerProfile!.fullName,
        role: 'owner',
      },
      {
        action: 'Updated Team Head account limit',
        targetType: 'settings',
        targetId: 'team_head_limit',
        targetTitle: `Max Team Heads: ${maxTeamHeads}`,
        details: `Active Team Heads: ${activeTeamHeadCount}/${maxTeamHeads}`,
      }
    ).catch(() => undefined);

    const overLimit = activeTeamHeadCount > maxTeamHeads;
    return {
      ok: true,
      maxTeamHeads,
      activeTeamHeadCount,
      overLimit,
      warning: overLimit
        ? `Current active Team Heads (${activeTeamHeadCount}) exceed the new limit (${maxTeamHeads}). Existing Team Head accounts were preserved, and new Team Head additions or promotions are blocked until slots open.`
        : null,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      'system_config/team_head_limit',
      'owner'
    );
  }
}

export async function updateUserRoleAsOwner(
  user: User,
  targetUid: string,
  role: 'team_head' | 'team_member'
): Promise<UserProfile> {
  try {
    await verifyOwnerSessionWithServer(user);
    const [ownerProfile, headsSnap] = await Promise.all([
      getUserProfile(user.uid),
      getDocs(query(collection(db, 'users'), where('role', '==', 'team_head'))),
    ]);
    if (!isOwnerProfile(ownerProfile)) {
      throw new Error(
        'Only the verified CAS Content Hub Owner may modify user roles.'
      );
    }

    const activeHeadUids = new Set(
      headsSnap.docs
        .filter((d) => (d.data() as UserProfile).accountStatus !== 'Suspended')
        .map((d) => d.id)
    );

    const targetRef = doc(db, 'users', targetUid);
    const ownerConfigRef = doc(db, 'system_config', 'owner');
    const limitRef = doc(db, 'system_config', 'team_head_limit');

    let updatedProfile: UserProfile | null = null;
    let promotedNow = false;

    await runTransaction(db, async (tx) => {
      const [targetSnap, ownerConfigSnap, limitSnap] = await Promise.all([
        tx.get(targetRef),
        tx.get(ownerConfigRef),
        tx.get(limitRef),
      ]);

      if (!targetSnap.exists()) {
        throw new Error('Target user profile not found.');
      }

      const targetData = targetSnap.data() as UserProfile;
      if (
        targetData.role === 'owner' ||
        targetData.isOwner === true ||
        (ownerConfigSnap.exists() && ownerConfigSnap.data()?.ownerUid === targetUid)
      ) {
        throw new Error(
          'The Owner account role cannot be modified or downgraded.'
        );
      }

      const rawMax = limitSnap.exists()
        ? (limitSnap.data() as { maxTeamHeads?: unknown }).maxTeamHeads
        : undefined;
      const maxTeamHeads =
        typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
          ? rawMax
          : DEFAULT_MAX_TEAM_HEADS;

      const isCurrentlyActiveHead =
        targetData.role === 'team_head' &&
        targetData.accountStatus !== 'Suspended';
      if (isCurrentlyActiveHead) {
        activeHeadUids.add(targetUid);
      } else {
        activeHeadUids.delete(targetUid);
      }

      const currentActiveHeadCount = activeHeadUids.size;
      const targetActiveAfter =
        role === 'team_head' && targetData.accountStatus !== 'Suspended';

      if (
        role === 'team_head' &&
        targetData.role !== 'team_head' &&
        targetData.accountStatus !== 'Suspended' &&
        currentActiveHeadCount >= maxTeamHeads
      ) {
        throw new Error(
          `Cannot assign Team Head role: active Team Head limit (${currentActiveHeadCount}/${maxTeamHeads}) has been reached.`
        );
      }

      const nextActiveCount =
        currentActiveHeadCount +
        (targetActiveAfter && !isCurrentlyActiveHead ? 1 : 0) -
        (!targetActiveAfter && isCurrentlyActiveHead ? 1 : 0);

      promotedNow = role === 'team_head' && targetData.role !== 'team_head';
      const nextClaims: Record<string, boolean> =
        role === 'team_head' ? { teamHead: true } : {};

      const rolePatch: Record<string, unknown> = {
        uid: targetUid,
        role,
        isOwner: false,
        isAdmin: role === 'team_head',
        authorizationClaims: nextClaims,
        promotionNoticePending: promotedNow ? true : false,
        updatedAt: serverTimestamp(),
      };
      if (promotedNow) {
        rolePatch.promotedAt = serverTimestamp();
      }

      tx.update(targetRef, rolePatch);
      tx.set(limitRef, {
        maxTeamHeads,
        activeTeamHeadCount: Math.max(0, nextActiveCount),
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });

      updatedProfile = {
        ...targetData,
        uid: targetUid,
        role,
        isOwner: false,
        isAdmin: role === 'team_head',
        authorizationClaims: nextClaims,
        promotionNoticePending: promotedNow ? true : false,
        updatedAt: new Date().toISOString(),
      };
    });

    if (!updatedProfile) {
      throw new Error('Unable to update user role.');
    }

    await writeGovernanceActivityLog(
      {
        uid: user.uid,
        fullName: ownerProfile!.fullName,
        role: 'owner',
      },
      {
        action:
          role === 'team_head'
            ? 'Assigned Team Head role'
            : 'Changed role to Team Member',
        targetType: 'member',
        targetId: targetUid,
        targetTitle: (updatedProfile as UserProfile).fullName || targetUid,
        details: `Role updated to ${role}`,
      }
    ).catch(() => undefined);

    return updatedProfile;
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${targetUid}`,
      'owner'
    );
  }
}

export async function deleteUserAccountAsOwner(
  user: User,
  targetUid: string
): Promise<{ ok: boolean; deletedUid: string; fullName: string; email: string }> {
  if (targetUid === user.uid) {
    throw new Error('You cannot delete your own Owner account.');
  }

  try {
    await verifyOwnerSessionWithServer(user);
    const [ownerProfile, headsSnap] = await Promise.all([
      getUserProfile(user.uid),
      getDocs(query(collection(db, 'users'), where('role', '==', 'team_head'))),
    ]);
    if (!isOwnerProfile(ownerProfile)) {
      throw new Error(
        'Only the verified CAS Content Hub Owner may delete user accounts.'
      );
    }

    const activeHeadUids = new Set(
      headsSnap.docs
        .filter((d) => (d.data() as UserProfile).accountStatus !== 'Suspended')
        .map((d) => d.id)
    );

    const targetRef = doc(db, 'users', targetUid);
    const ownerConfigRef = doc(db, 'system_config', 'owner');
    const drivePrefRef = doc(db, 'users', targetUid, 'preferences', 'drive');
    const limitRef = doc(db, 'system_config', 'team_head_limit');

    let deletedInfo: { fullName: string; email: string } | null = null;

    await runTransaction(db, async (tx) => {
      const [targetSnap, ownerConfigSnap, drivePrefSnap, limitSnap] =
        await Promise.all([
          tx.get(targetRef),
          tx.get(ownerConfigRef),
          tx.get(drivePrefRef),
          tx.get(limitRef),
        ]);

      if (!targetSnap.exists()) {
        throw new Error('Target user profile not found.');
      }

      const targetData = targetSnap.data() as UserProfile;
      if (
        targetData.role === 'owner' ||
        targetData.isOwner === true ||
        (ownerConfigSnap.exists() && ownerConfigSnap.data()?.ownerUid === targetUid)
      ) {
        throw new Error('The Owner account cannot be deleted.');
      }

      if (drivePrefSnap.exists()) {
        tx.delete(drivePrefRef);
      }
      tx.delete(targetRef);

      if (limitSnap.exists()) {
        const rawMax = (limitSnap.data() as { maxTeamHeads?: unknown })
          .maxTeamHeads;
        const maxTeamHeads =
          typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
            ? rawMax
            : DEFAULT_MAX_TEAM_HEADS;
        activeHeadUids.delete(targetUid);
        tx.set(limitRef, {
          maxTeamHeads,
          activeTeamHeadCount: activeHeadUids.size,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      deletedInfo = {
        fullName: targetData.fullName || targetUid,
        email: targetData.email || '',
      };
    });

    if (!deletedInfo) {
      throw new Error('Unable to delete user account.');
    }
    const confirmedDeleted = deletedInfo as { fullName: string; email: string };

    await writeGovernanceActivityLog(
      {
        uid: user.uid,
        fullName: ownerProfile!.fullName,
        role: 'owner',
      },
      {
        action: 'Deleted user account',
        targetType: 'member',
        targetId: targetUid,
        targetTitle: confirmedDeleted.fullName,
        details: `Removed account (${confirmedDeleted.email}) while preserving shared team content, tasks, ideas, and calendar records.`,
      }
    ).catch(() => undefined);

    return {
      ok: true,
      deletedUid: targetUid,
      fullName: confirmedDeleted.fullName,
      email: confirmedDeleted.email,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${targetUid}`,
      'owner'
    );
  }
}

export async function updateUserStatusAdmin(
  user: User,
  targetUid: string,
  accountStatus: 'Active' | 'Suspended'
): Promise<UserProfile> {
  if (targetUid === user.uid) {
    throw new Error('You cannot disable or suspend your own active account.');
  }

  try {
    const actorProfile = await getUserProfile(user.uid);
    if (!actorProfile || actorProfile.accountStatus === 'Suspended') {
      throw new Error('Active administrator profile required.');
    }

    const actorIsOwner = isOwnerProfile(actorProfile);
    const actorIsHead = actorProfile.role === 'team_head' && user.emailVerified;
    if (!actorIsOwner && !actorIsHead) {
      throw new Error(
        'Only the Owner or an active Team Head may update user account status.'
      );
    }
    if (actorIsOwner) {
      await verifyOwnerSessionWithServer(user);
    }

    const activeHeadUids = new Set<string>();
    if (actorIsOwner) {
      const headsSnap = await getDocs(
        query(collection(db, 'users'), where('role', '==', 'team_head'))
      );
      headsSnap.docs.forEach((d) => {
        if ((d.data() as UserProfile).accountStatus !== 'Suspended') {
          activeHeadUids.add(d.id);
        }
      });
    }

    const targetRef = doc(db, 'users', targetUid);
    const ownerConfigRef = doc(db, 'system_config', 'owner');
    const limitRef = doc(db, 'system_config', 'team_head_limit');

    let updatedProfile: UserProfile | null = null;

    await runTransaction(db, async (tx) => {
      const [targetSnap, ownerConfigSnap, limitSnap] = await Promise.all([
        tx.get(targetRef),
        actorIsOwner ? tx.get(ownerConfigRef) : Promise.resolve(null),
        actorIsOwner ? tx.get(limitRef) : Promise.resolve(null),
      ]);

      if (!targetSnap.exists()) {
        throw new Error('Target user profile not found.');
      }

      const targetData = targetSnap.data() as UserProfile;
      if (
        targetData.role === 'owner' ||
        targetData.isOwner === true ||
        (ownerConfigSnap &&
          ownerConfigSnap.exists() &&
          ownerConfigSnap.data()?.ownerUid === targetUid)
      ) {
        throw new Error(
          'The Owner account status cannot be modified or suspended.'
        );
      }

      if (!actorIsOwner && targetData.role !== 'team_member') {
        throw new Error(
          'Only the Owner may disable or reactivate Team Head accounts.'
        );
      }

      if (actorIsOwner && targetData.role === 'team_head') {
        const rawMax =
          limitSnap && limitSnap.exists()
            ? (limitSnap.data() as { maxTeamHeads?: unknown }).maxTeamHeads
            : undefined;
        const maxTeamHeads =
          typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
            ? rawMax
            : DEFAULT_MAX_TEAM_HEADS;

        if (
          targetData.accountStatus === 'Suspended' &&
          accountStatus === 'Active' &&
          activeHeadUids.size >= maxTeamHeads
        ) {
          throw new Error(
            `Cannot reactivate Team Head account: active Team Head limit (${activeHeadUids.size}/${maxTeamHeads}) has been reached.`
          );
        }

        if (accountStatus === 'Active') {
          activeHeadUids.add(targetUid);
        } else {
          activeHeadUids.delete(targetUid);
        }

        tx.set(limitRef, {
          maxTeamHeads,
          activeTeamHeadCount: activeHeadUids.size,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      }

      const safeRole =
        targetData.role === 'team_head' || targetData.role === 'team_member'
          ? targetData.role
          : 'team_member';

      const statusPatch: Record<string, unknown> = {
        uid: targetUid,
        accountStatus,
        updatedAt: serverTimestamp(),
      };
      if (actorIsOwner) {
        statusPatch.isOwner = false;
        statusPatch.isAdmin = safeRole === 'team_head';
        if (targetData.role !== safeRole) {
          statusPatch.role = safeRole;
        }
      }

      tx.update(targetRef, statusPatch);

      updatedProfile = {
        ...targetData,
        uid: targetUid,
        ...(actorIsOwner
          ? {
              isOwner: false,
              isAdmin: targetData.role === 'team_head',
            }
          : {}),
        accountStatus,
        updatedAt: new Date().toISOString(),
      };
    });

    if (!updatedProfile) {
      throw new Error('Unable to update user account status.');
    }

    await writeGovernanceActivityLog(
      {
        uid: user.uid,
        fullName: actorProfile.fullName,
        role: actorProfile.role,
      },
      {
        action:
          accountStatus === 'Suspended'
            ? 'Disabled user account'
            : 'Reactivated user account',
        targetType: 'member',
        targetId: targetUid,
        targetTitle: (updatedProfile as UserProfile).fullName || targetUid,
        details: `Account status set to ${accountStatus}`,
      }
    ).catch(() => undefined);

    return updatedProfile;
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${targetUid}`,
      'owner'
    );
  }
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

export async function completeLegacyUserProfile(
  profile: UserProfile,
  input: {
    firstName: string;
    lastName: string;
    nickname: string;
  }
): Promise<UserProfile> {
  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const nickname = input.nickname.trim().slice(0, 40);
  const fullName = composeFullName(firstName, lastName);

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name is required (1 to 60 characters).');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name is required (1 to 60 characters).');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname is required (1 to 40 characters).');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('First Name and Last Name combined must be at least 2 characters.');
  }

  const path = `users/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      uid: profile.uid,
      firstName,
      lastName,
      nickname,
      fullName,
      updatedAt: serverTimestamp(),
    });
    return {
      ...profile,
      firstName,
      lastName,
      nickname,
      fullName,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, profile.role);
  }
}

export async function markDashboardGreetingVisited(
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      uid,
      hasVisitedDashboard: true,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking first-visit marker sync
  }
}

export async function updateUserProfileAsOwner(
  user: User,
  targetUid: string,
  input: {
    firstName: string;
    lastName: string;
    nickname: string;
    program: CasProgram;
    section: string;
    schoolId: string;
    teamPosition?: string;
  }
): Promise<UserProfile> {
  if (targetUid === user.uid) {
    throw new Error('Edit your own Owner profile from Account Settings.');
  }

  const firstName = input.firstName.trim().slice(0, 60);
  const lastName = input.lastName.trim().slice(0, 60);
  const nickname = input.nickname.trim().slice(0, 40);
  const fullName = composeFullName(firstName, lastName);
  const section = input.section.trim().slice(0, 40);
  const schoolId = input.schoolId.trim().slice(0, 40);
  const teamPosition = (input.teamPosition || '').trim().slice(0, 80);

  if (firstName.length < 1 || firstName.length > 60) {
    throw new Error('First Name must be between 1 and 60 characters.');
  }
  if (lastName.length < 1 || lastName.length > 60) {
    throw new Error('Last Name must be between 1 and 60 characters.');
  }
  if (nickname.length < 1 || nickname.length > 40) {
    throw new Error('Nickname must be between 1 and 40 characters.');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('First Name and Last Name combined must be at least 2 characters.');
  }
  if (input.program !== 'BACOMM' && input.program !== 'BSSW') {
    throw new Error('Program must be either BACOMM or BSSW.');
  }
  if (section.length < 1 || section.length > 40) {
    throw new Error('Section must be between 1 and 40 characters.');
  }
  if (!SCHOOL_ID_REGEX.test(schoolId) || schoolId.length < 2 || schoolId.length > 40) {
    throw new Error('School ID must be 2 to 40 letters, numbers, or hyphens.');
  }

  try {
    await verifyOwnerSessionWithServer(user);
    const [ownerProfile, ownerConfigSnap] = await Promise.all([
      getUserProfile(user.uid),
      getDoc(doc(db, 'system_config', 'owner')),
    ]);

    if (
      !user.emailVerified ||
      !isOwnerProfile(ownerProfile) ||
      !ownerConfigSnap.exists() ||
      ownerConfigSnap.data()?.ownerUid !== user.uid
    ) {
      throw new Error(
        'Only the verified CAS Content Hub Owner may update authorized user profile details.'
      );
    }

    const targetRef = doc(db, 'users', targetUid);
    const targetSnap = await getDoc(targetRef);
    if (!targetSnap.exists()) {
      throw new Error('Target user profile not found.');
    }

    const targetData = targetSnap.data() as UserProfile;
    if (
      targetData.role === 'owner' ||
      targetData.isOwner === true ||
      ownerConfigSnap.data()?.ownerUid === targetUid
    ) {
      throw new Error('The Owner account profile must be updated from Account Settings.');
    }

    const safeRole: 'team_head' | 'team_member' =
      targetData.role === 'team_head' ? 'team_head' : 'team_member';

    const profilePatch: Record<string, unknown> = {
      uid: targetUid,
      role: safeRole,
      isOwner: false,
      isAdmin: safeRole === 'team_head',
      firstName,
      lastName,
      nickname,
      fullName,
      program: input.program,
      section,
      schoolId,
      teamPosition,
      updatedAt: serverTimestamp(),
    };

    await updateDoc(targetRef, profilePatch);

    const updatedProfile: UserProfile = {
      ...targetData,
      uid: targetUid,
      role: safeRole,
      isOwner: false,
      isAdmin: safeRole === 'team_head',
      firstName,
      lastName,
      nickname,
      fullName,
      program: input.program,
      section,
      schoolId,
      teamPosition,
      updatedAt: new Date().toISOString(),
    };

    await writeGovernanceActivityLog(
      {
        uid: user.uid,
        fullName: ownerProfile!.fullName,
        role: 'owner',
      },
      {
        action: 'Updated user profile details',
        targetType: 'member',
        targetId: targetUid,
        targetTitle: fullName,
        details: `${input.program} · Section ${section} (${schoolId})`,
      }
    ).catch(() => undefined);

    return updatedProfile;
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.startsWith('{') &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('permission-denied')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${targetUid}`,
      'owner'
    );
  }
}
