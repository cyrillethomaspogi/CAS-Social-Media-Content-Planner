import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OWNER_ELIGIBLE_FULL_NAME = 'John Lloyd Romero';
const DEFAULT_MAX_TEAM_HEADS = 5;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf-8')
);

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const FIRESTORE_DB_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const adminDb = getFirestore(adminApp, FIRESTORE_DB_ID);

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId
)}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}`;

export type ServerAccountRole = 'team_member' | 'team_head' | 'owner';

export interface ServerUserProfile {
  uid: string;
  fullName: string;
  email: string;
  program: 'BACOMM' | 'BSSW';
  section: string;
  profilePicture: string;
  schoolId: string;
  role: ServerAccountRole;
  isOwner?: boolean;
  isAdmin?: boolean;
  accountStatus?: 'Active' | 'Suspended';
  teamPosition?: string;
  authProvider?: 'password' | 'google.com';
  authorizationClaims?: Record<string, boolean>;
  createdAt: string;
  updatedAt: string;
}

class ApiHttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isAdminIamError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message =
    err instanceof Error ? err.message : String((err as { message?: unknown }).message || '');
  return (
    code === 7 ||
    code === 'permission-denied' ||
    code === 'PERMISSION_DENIED' ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('Missing or insufficient permissions') ||
    message.includes('iam.serviceAccounts')
  );
}

function handleRouteError(res: Response, err: unknown, fallbackMessage: string) {
  if (err instanceof ApiHttpError) {
    return res.status(err.status).json({
      error: err.code,
      message: err.message,
    });
  }
  if (isAdminIamError(err)) {
    return res.status(503).json({
      error: 'ADMIN_IAM_REQUIRED',
      message:
        'Backend administration permissions (Cloud Datastore User & Firebase Authentication Admin) have not yet been granted to the runtime service account on this Firebase project.',
    });
  }
  return res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : fallbackMessage,
  });
}

async function verifyCaller(
  req: Request,
  options: { requireVerifiedEmail?: boolean } = {}
): Promise<{ decoded: DecodedIdToken; idToken: string } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email) {
      return null;
    }
    const signInProvider = decoded.firebase?.sign_in_provider;
    if (options.requireVerifiedEmail) {
      if (decoded.email_verified !== true) {
        return null;
      }
    } else if (
      decoded.email_verified !== true &&
      signInProvider !== 'password'
    ) {
      return null;
    }
    return { decoded, idToken };
  } catch {
    return null;
  }
}

function serializeTimestamp(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate?: unknown }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    '_seconds' in val &&
    typeof (val as { _seconds?: unknown })._seconds === 'number'
  ) {
    return new Date((val as { _seconds: number })._seconds * 1000).toISOString();
  }
  return '';
}

function normalizeUserDoc(data: Record<string, unknown>, fallbackUid: string): ServerUserProfile {
  const roleRaw = data.role;
  const role: ServerAccountRole =
    roleRaw === 'owner' || roleRaw === 'team_head' ? roleRaw : 'team_member';

  return {
    uid: typeof data.uid === 'string' && data.uid ? data.uid : fallbackUid,
    fullName: typeof data.fullName === 'string' ? data.fullName : '',
    email: typeof data.email === 'string' ? data.email : '',
    program: data.program === 'BSSW' ? 'BSSW' : 'BACOMM',
    section: typeof data.section === 'string' ? data.section : '',
    profilePicture:
      typeof data.profilePicture === 'string' ? data.profilePicture : '',
    schoolId: typeof data.schoolId === 'string' ? data.schoolId : '',
    role,
    isOwner: data.isOwner === true,
    isAdmin: data.isAdmin === true || role === 'owner' || role === 'team_head',
    accountStatus: data.accountStatus === 'Suspended' ? 'Suspended' : 'Active',
    ...(typeof data.teamPosition === 'string' && data.teamPosition
      ? { teamPosition: data.teamPosition }
      : {}),
    ...(data.authProvider === 'password' || data.authProvider === 'google.com'
      ? { authProvider: data.authProvider }
      : {}),
    ...(data.authorizationClaims && typeof data.authorizationClaims === 'object'
      ? {
          authorizationClaims: data.authorizationClaims as Record<string, boolean>,
        }
      : {}),
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt),
  };
}

interface FirestoreFieldValue {
  stringValue?: string;
  timestampValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  mapValue?: { fields?: Record<string, FirestoreFieldValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
}

function decodeRestUser(doc: FirestoreDocument, fallbackUid: string): ServerUserProfile {
  const f = doc.fields || {};
  const roleRaw = f.role?.stringValue;
  const role: ServerAccountRole =
    roleRaw === 'owner' || roleRaw === 'team_head' ? roleRaw : 'team_member';
  const claimsMap: Record<string, boolean> = {};
  const rawClaims = f.authorizationClaims?.mapValue?.fields;
  if (rawClaims) {
    for (const [k, v] of Object.entries(rawClaims)) {
      if (typeof v.booleanValue === 'boolean') {
        claimsMap[k] = v.booleanValue;
      }
    }
  }

  return {
    uid: f.uid?.stringValue || fallbackUid,
    fullName: f.fullName?.stringValue || '',
    email: f.email?.stringValue || '',
    program: f.program?.stringValue === 'BSSW' ? 'BSSW' : 'BACOMM',
    section: f.section?.stringValue || '',
    profilePicture: f.profilePicture?.stringValue || '',
    schoolId: f.schoolId?.stringValue || '',
    role,
    isOwner: f.isOwner?.booleanValue === true,
    isAdmin: f.isAdmin?.booleanValue === true || role === 'owner' || role === 'team_head',
    accountStatus:
      f.accountStatus?.stringValue === 'Suspended' ? 'Suspended' : 'Active',
    ...(f.teamPosition?.stringValue
      ? { teamPosition: f.teamPosition.stringValue }
      : {}),
    ...(f.authProvider?.stringValue === 'password' ||
    f.authProvider?.stringValue === 'google.com'
      ? {
          authProvider: f.authProvider.stringValue as 'password' | 'google.com',
        }
      : {}),
    ...(Object.keys(claimsMap).length > 0
      ? { authorizationClaims: claimsMap }
      : {}),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
  };
}

async function fetchUserProfileWithRestFallback(
  uid: string,
  idToken: string
): Promise<ServerUserProfile | null> {
  try {
    const snap = await adminDb.collection('users').doc(uid).get();
    if (!snap.exists) return null;
    return normalizeUserDoc((snap.data() || {}) as Record<string, unknown>, uid);
  } catch (err) {
    if (!isAdminIamError(err)) throw err;
    const url = `${FIRESTORE_BASE}/documents/users/${encodeURIComponent(uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Firestore read failed (${res.status}): ${errText}`);
    }
    const doc = (await res.json()) as FirestoreDocument;
    return decodeRestUser(doc, uid);
  }
}

async function isTeamHeadRegistrationOpenWithFallback(
  idToken: string
): Promise<boolean> {
  const envFlag = (process.env.TEAM_HEAD_REGISTRATION_OPEN || '')
    .trim()
    .toLowerCase();
  if (envFlag === 'false') {
    return false;
  }

  try {
    const snap = await adminDb
      .collection('platform_settings')
      .doc('registration')
      .get();
    if (!snap.exists) return true;
    return snap.data()?.teamHeadRegistrationOpen !== false;
  } catch (err) {
    if (!isAdminIamError(err)) throw err;
    const url = `${FIRESTORE_BASE}/documents/platform_settings/registration`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 404) return true;
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(
        `Unable to verify Team Head registration status (${res.status}): ${errText}`
      );
    }
    const doc = (await res.json()) as FirestoreDocument;
    return doc.fields?.teamHeadRegistrationOpen?.booleanValue !== false;
  }
}

async function getTeamHeadLimitAndCount(): Promise<{
  maxTeamHeads: number;
  activeTeamHeadCount: number;
  totalTeamHeadCount: number;
}> {
  const [limitSnap, headUsersSnap] = await Promise.all([
    adminDb.collection('system_config').doc('team_head_limit').get(),
    adminDb.collection('users').where('role', '==', 'team_head').get(),
  ]);

  const rawMax = limitSnap.exists ? limitSnap.data()?.maxTeamHeads : undefined;
  const maxTeamHeads =
    typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
      ? rawMax
      : DEFAULT_MAX_TEAM_HEADS;

  const totalTeamHeadCount = headUsersSnap.size;
  const activeTeamHeadCount = headUsersSnap.docs.filter(
    (d) => d.data().accountStatus !== 'Suspended'
  ).length;

  return { maxTeamHeads, activeTeamHeadCount, totalTeamHeadCount };
}

async function assertVerifiedOwnerCaller(
  uid: string
): Promise<ServerUserProfile> {
  const [userSnap, ownerSnap] = await Promise.all([
    adminDb.collection('users').doc(uid).get(),
    adminDb.collection('system_config').doc('owner').get(),
  ]);

  if (!userSnap.exists) {
    throw new ApiHttpError(
      403,
      'OWNER_REQUIRED',
      'Registered Owner profile is required.'
    );
  }
  const profile = normalizeUserDoc(
    (userSnap.data() || {}) as Record<string, unknown>,
    uid
  );

  if (profile.accountStatus === 'Suspended') {
    throw new ApiHttpError(
      403,
      'ACCOUNT_SUSPENDED',
      'This account is currently suspended.'
    );
  }

  if (
    profile.role !== 'owner' ||
    profile.isOwner !== true ||
    !ownerSnap.exists ||
    ownerSnap.data()?.ownerUid !== uid
  ) {
    throw new ApiHttpError(
      403,
      'OWNER_REQUIRED',
      'Only the verified CAS Content Hub Owner may perform this operation.'
    );
  }

  return profile;
}

function timingSafeSecretEqual(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

function hashBootstrapPassphrase(passphrase: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passphrase, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function validateRegistrationPayload(body: unknown): {
  valid: boolean;
  error?: string;
  data?: {
    fullName: string;
    program: 'BACOMM' | 'BSSW';
    section: string;
    profilePicture: string;
    schoolId: string;
  };
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid registration payload.' };
  }
  const b = body as Record<string, unknown>;
  const fullName = typeof b.fullName === 'string' ? b.fullName.trim() : '';
  const program = typeof b.program === 'string' ? b.program.trim() : '';
  const section = typeof b.section === 'string' ? b.section.trim() : '';
  const profilePicture =
    typeof b.profilePicture === 'string' ? b.profilePicture.trim() : '';
  const schoolId = typeof b.schoolId === 'string' ? b.schoolId.trim() : '';

  if (fullName.length < 2 || fullName.length > 120) {
    return {
      valid: false,
      error: 'Full Name must be between 2 and 120 characters.',
    };
  }
  if (program !== 'BACOMM' && program !== 'BSSW') {
    return { valid: false, error: 'Program must be either BACOMM or BSSW.' };
  }
  if (section.length < 1 || section.length > 40) {
    return {
      valid: false,
      error: 'Section must be between 1 and 40 characters.',
    };
  }
  if (
    !/^[a-zA-Z0-9-]+$/.test(schoolId) ||
    schoolId.length < 2 ||
    schoolId.length > 40
  ) {
    return {
      valid: false,
      error: 'School ID must be 2-40 alphanumeric or hyphen characters.',
    };
  }
  if (
    profilePicture !== '' &&
    !(
      (profilePicture.length <= 2048 &&
        profilePicture.startsWith('https://')) ||
      (profilePicture.length <= 45000 &&
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
          profilePicture
        ))
    )
  ) {
    return {
      valid: false,
      error: 'Profile picture must be a valid HTTPS URL or compact image.',
    };
  }

  return {
    valid: true,
    data: { fullName, program, section, profilePicture, schoolId },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  // 1. Verify active authenticated session & role authority (supports Google & Email/Password)
  app.get('/api/auth/session', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req, { requireVerifiedEmail: false });
    if (!caller) {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
    const { decoded, idToken } = caller;
    const email = (decoded.email || '').toLowerCase();

    try {
      const profile = await fetchUserProfileWithRestFallback(
        decoded.uid,
        idToken
      );
      if (!profile) {
        return res.json({
          authenticated: true,
          registered: false,
          uid: decoded.uid,
          email,
        });
      }

      return res.json({
        authenticated: true,
        registered: true,
        profile,
      });
    } catch (err: unknown) {
      return handleRouteError(res, err, 'Unable to verify session.');
    }
  });

  // 2. Owner Initialization Status Check (Permanent UID Binding)
  app.get('/api/owner/claim-status', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req, { requireVerifiedEmail: false });
    if (!caller) {
      return res.status(401).json({
        error: 'UNAUTHENTICATED',
        message: 'Sign in required.',
      });
    }
    const { decoded, idToken } = caller;
    const secretConfigured = Boolean((process.env.OWNER_CLAIM_SECRET || '').trim());

    try {
      const callerProfile = await fetchUserProfileWithRestFallback(
        decoded.uid,
        idToken
      );
      const callerEligible =
        callerProfile?.fullName?.trim() === OWNER_ELIGIBLE_FULL_NAME;

      try {
        const ownerSnap = await adminDb
          .collection('system_config')
          .doc('owner')
          .get();
        const ownerUid = ownerSnap.exists
          ? String(ownerSnap.data()?.ownerUid || '')
          : '';
        return res.json({
          claimed: ownerSnap.exists && Boolean(ownerUid),
          callerIsOwner:
            ownerSnap.exists &&
            ownerUid === decoded.uid &&
            callerProfile?.role === 'owner' &&
            callerProfile?.isOwner === true,
          callerEligible,
          secretConfigured,
          iamReady: true,
        });
      } catch (err) {
        if (!isAdminIamError(err)) throw err;
        const alreadyOwner =
          callerProfile?.role === 'owner' && callerProfile?.isOwner === true;
        return res.json({
          claimed: alreadyOwner,
          callerIsOwner: alreadyOwner,
          callerEligible,
          secretConfigured,
          iamReady: false,
        });
      }
    } catch (err: unknown) {
      return handleRouteError(res, err, 'Unable to check Owner claim status.');
    }
  });

  // 3. One-Time Trusted Owner Claim (Permanent UID Binding + Firebase Custom Claims)
  app.post('/api/owner/claim', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req, { requireVerifiedEmail: false });
    if (!caller) {
      return res.status(401).json({
        error: 'UNAUTHENTICATED',
        message: 'Please sign in before claiming the Owner role.',
      });
    }
    const { decoded } = caller;
    const body = (req.body || {}) as Record<string, unknown>;
    const claimSecret =
      typeof body.claimSecret === 'string' ? body.claimSecret.trim() : '';
    const setupPassphrase =
      typeof body.setupPassphrase === 'string'
        ? body.setupPassphrase.trim()
        : '';

    const envSecret = (process.env.OWNER_CLAIM_SECRET || '').trim();
    if (envSecret) {
      if (!claimSecret || !timingSafeSecretEqual(claimSecret, envSecret)) {
        return res.status(403).json({
          error: 'INVALID_CLAIM_SECRET',
          message: 'Invalid Owner claim verification secret.',
        });
      }
    } else if (setupPassphrase.length < 10 || setupPassphrase.length > 128) {
      return res.status(400).json({
        error: 'INVALID_SETUP_PASSPHRASE',
        message:
          'Enter a one-time Owner initialization passphrase of 10 to 128 characters.',
      });
    }

    try {
      const updatedProfile = await adminDb.runTransaction(async (tx) => {
        const ownerRef = adminDb.collection('system_config').doc('owner');
        const limitRef = adminDb
          .collection('system_config')
          .doc('team_head_limit');
        const userRef = adminDb.collection('users').doc(decoded.uid);
        const headQuery = adminDb
          .collection('users')
          .where('role', '==', 'team_head');

        const [ownerSnap, limitSnap, userSnap, headSnap] = await Promise.all([
          tx.get(ownerRef),
          tx.get(limitRef),
          tx.get(userRef),
          tx.get(headQuery),
        ]);

        if (ownerSnap.exists) {
          throw new ApiHttpError(
            409,
            'OWNER_ALREADY_CLAIMED',
            'Owner privileges have already been permanently claimed and locked.'
          );
        }

        if (!userSnap.exists) {
          throw new ApiHttpError(
            400,
            'PROFILE_REQUIRED',
            'Complete your account profile registration before claiming Owner privileges.'
          );
        }

        const userData = userSnap.data() || {};
        if (String(userData.fullName || '').trim() !== OWNER_ELIGIBLE_FULL_NAME) {
          throw new ApiHttpError(
            403,
            'OWNER_NOT_ELIGIBLE',
            'This account is not eligible for the initial Owner claim.'
          );
        }

        if (userData.accountStatus === 'Suspended') {
          throw new ApiHttpError(
            403,
            'ACCOUNT_SUSPENDED',
            'A suspended account cannot claim Owner privileges.'
          );
        }

        const existingActiveHeads = headSnap.docs.filter(
          (d) => d.data().accountStatus !== 'Suspended'
        ).length;

        const passphraseHash = envSecret
          ? undefined
          : hashBootstrapPassphrase(setupPassphrase);

        tx.set(ownerRef, {
          ownerUid: decoded.uid,
          ownerEmail: String(userData.email || decoded.email || ''),
          ownerName: String(userData.fullName || OWNER_ELIGIBLE_FULL_NAME),
          authProvider: String(
            userData.authProvider ||
              decoded.firebase?.sign_in_provider ||
              'password'
          ),
          claimMethod: envSecret ? 'env_secret' : 'bootstrap_passphrase',
          ...(passphraseHash ? { passphraseHash } : {}),
          claimedAt: FieldValue.serverTimestamp(),
        });

        if (!limitSnap.exists) {
          tx.set(limitRef, {
            maxTeamHeads: Math.max(DEFAULT_MAX_TEAM_HEADS, existingActiveHeads),
            updatedByUid: decoded.uid,
            updatedByEmail: String(userData.email || decoded.email || ''),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }

        tx.update(userRef, {
          role: 'owner',
          isOwner: true,
          isAdmin: true,
          accountStatus: 'Active',
          authorizationClaims: {
            owner: true,
            admin: true,
          },
          updatedAt: FieldValue.serverTimestamp(),
        });

        const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        tx.set(adminDb.collection('activity_logs').doc(logId), {
          id: logId,
          actorUid: decoded.uid,
          actorName: String(userData.fullName || OWNER_ELIGIBLE_FULL_NAME).slice(
            0,
            120
          ),
          actorRole: 'owner',
          action: 'Claimed permanent Owner / Super Admin identity',
          targetType: 'member',
          targetId: decoded.uid,
          targetTitle: String(userData.fullName || OWNER_ELIGIBLE_FULL_NAME),
          details: 'Bound Owner role permanently to verified Firebase UID.',
          createdAt: FieldValue.serverTimestamp(),
        });

        return normalizeUserDoc(
          {
            ...userData,
            role: 'owner',
            isOwner: true,
            isAdmin: true,
            accountStatus: 'Active',
            authorizationClaims: { owner: true, admin: true },
          },
          decoded.uid
        );
      });

      await adminAuth.setCustomUserClaims(decoded.uid, {
        role: 'owner',
        isOwner: true,
        isAdmin: true,
      });

      return res.json({
        ok: true,
        profile: updatedProfile,
      });
    } catch (err: unknown) {
      return handleRouteError(res, err, 'Unable to complete Owner claim.');
    }
  });

  // 4. Authorize /teamhead access (Owner, verified Team Head, or new Google registration within configured limit)
  app.post(
    '/api/auth/team-head/authorize',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req, { requireVerifiedEmail: false });
      if (!caller) {
        return res.status(401).json({
          authorized: false,
          message: 'Sign-in is required to access the Team Head Portal.',
        });
      }
      const { decoded, idToken } = caller;
      const email = (decoded.email || '').toLowerCase();

      try {
        const existingProfile = await fetchUserProfileWithRestFallback(
          decoded.uid,
          idToken
        );

        if (existingProfile) {
          if (existingProfile.accountStatus === 'Suspended') {
            return res.status(403).json({
              authorized: false,
              message:
                'Your account is currently suspended. Contact the Owner or a Team Head administrator.',
            });
          }

          if (existingProfile.role === 'owner' && existingProfile.isOwner === true) {
            return res.json({
              authorized: true,
              registered: true,
              profile: existingProfile,
            });
          }

          if (existingProfile.role !== 'team_head') {
            return res.status(403).json({
              authorized: false,
              message:
                'Your account is registered as a Team Member and cannot access the Team Head Portal.',
            });
          }

          if (decoded.email_verified !== true) {
            return res.status(403).json({
              authorized: false,
              message:
                'Verified Google Sign-In is required for Team Head accounts.',
            });
          }

          return res.json({
            authorized: true,
            registered: true,
            profile: existingProfile,
          });
        }

        // Unregistered account attempting to register at /teamhead
        if (
          decoded.email_verified !== true ||
          decoded.firebase?.sign_in_provider !== 'google.com'
        ) {
          return res.status(403).json({
            authorized: false,
            message:
              'Verified Google Sign-In is required to register as a Team Head.',
          });
        }

        const registrationOpen = await isTeamHeadRegistrationOpenWithFallback(
          idToken
        );
        if (!registrationOpen) {
          return res.status(403).json({
            authorized: false,
            message:
              'New Team Head account registration is currently turned off. Existing Team Heads and the Owner can still sign in.',
          });
        }

        try {
          const limitInfo = await getTeamHeadLimitAndCount();
          if (limitInfo.activeTeamHeadCount >= limitInfo.maxTeamHeads) {
            return res.status(403).json({
              authorized: false,
              message: `Team Head account limit reached (${limitInfo.activeTeamHeadCount}/${limitInfo.maxTeamHeads}). Ask the Owner to increase the Team Head Account Limit or deactivate an existing Team Head account.`,
            });
          }
          return res.json({
            authorized: true,
            registered: false,
            email,
            uid: decoded.uid,
            activeTeamHeadCount: limitInfo.activeTeamHeadCount,
            maxTeamHeads: limitInfo.maxTeamHeads,
          });
        } catch (err) {
          if (!isAdminIamError(err)) throw err;
          return res.status(503).json({
            authorized: false,
            error: 'ADMIN_IAM_REQUIRED',
            message:
              'Team Head registration limit checks require backend Cloud Datastore User IAM permissions on this Firebase project.',
          });
        }
      } catch (err: unknown) {
        return handleRouteError(
          res,
          err,
          'Unable to verify Team Head authorization.'
        );
      }
    }
  );

  // 5. Register a new Team Head account (Transactional Team Head limit enforcement + Custom Claims)
  app.post(
    '/api/auth/team-head/register',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req, { requireVerifiedEmail: true });
      if (
        !caller ||
        caller.decoded.firebase?.sign_in_provider !== 'google.com'
      ) {
        return res.status(401).json({
          error: 'UNAUTHENTICATED',
          message: 'Verified Google Sign-In is required for Team Head registration.',
        });
      }
      const { decoded } = caller;
      const rawEmail = decoded.email || '';

      const validation = validateRegistrationPayload(req.body);
      if (!validation.valid || !validation.data) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: validation.error,
        });
      }
      const cleanData = validation.data;

      try {
        const createdProfile = await adminDb.runTransaction(async (tx) => {
          const userRef = adminDb.collection('users').doc(decoded.uid);
          const regRef = adminDb
            .collection('platform_settings')
            .doc('registration');
          const limitRef = adminDb
            .collection('system_config')
            .doc('team_head_limit');
          const headQuery = adminDb
            .collection('users')
            .where('role', '==', 'team_head');

          const [userSnap, regSnap, limitSnap, headSnap] = await Promise.all([
            tx.get(userRef),
            tx.get(regRef),
            tx.get(limitRef),
            tx.get(headQuery),
          ]);

          if (userSnap.exists) {
            throw new ApiHttpError(
              409,
              'ALREADY_REGISTERED',
              'An account profile already exists for this Google user.'
            );
          }

          const envFlag = (process.env.TEAM_HEAD_REGISTRATION_OPEN || '')
            .trim()
            .toLowerCase();
          const regOpen =
            envFlag !== 'false' &&
            (!regSnap.exists || regSnap.data()?.teamHeadRegistrationOpen !== false);
          if (!regOpen) {
            throw new ApiHttpError(
              403,
              'REGISTRATION_CLOSED',
              'New Team Head account registration is currently turned off.'
            );
          }

          const rawMax = limitSnap.exists
            ? limitSnap.data()?.maxTeamHeads
            : undefined;
          const maxTeamHeads =
            typeof rawMax === 'number' && Number.isInteger(rawMax) && rawMax >= 1
              ? rawMax
              : DEFAULT_MAX_TEAM_HEADS;

          const activeTeamHeadCount = headSnap.docs.filter(
            (d) => d.data().accountStatus !== 'Suspended'
          ).length;

          if (activeTeamHeadCount >= maxTeamHeads) {
            throw new ApiHttpError(
              403,
              'TEAM_HEAD_LIMIT_REACHED',
              `Team Head account limit reached (${activeTeamHeadCount}/${maxTeamHeads}). Only the Owner can raise the Team Head limit.`
            );
          }

          const newDoc = {
            uid: decoded.uid,
            fullName: cleanData.fullName,
            email: rawEmail,
            program: cleanData.program,
            section: cleanData.section,
            profilePicture: cleanData.profilePicture,
            schoolId: cleanData.schoolId,
            role: 'team_head' as const,
            isOwner: false,
            isAdmin: true,
            accountStatus: 'Active' as const,
            authProvider: 'google.com' as const,
            authorizationClaims: { teamHead: true },
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          };

          tx.set(userRef, newDoc);

          const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          tx.set(adminDb.collection('activity_logs').doc(logId), {
            id: logId,
            actorUid: decoded.uid,
            actorName: cleanData.fullName.slice(0, 120),
            actorRole: 'team_head',
            action: 'Registered new Team Head account',
            targetType: 'member',
            targetId: decoded.uid,
            targetTitle: cleanData.fullName,
            details: `Slot ${activeTeamHeadCount + 1}/${maxTeamHeads}`,
            createdAt: FieldValue.serverTimestamp(),
          });

          return normalizeUserDoc(newDoc, decoded.uid);
        });

        await adminAuth.setCustomUserClaims(decoded.uid, {
          role: 'team_head',
          isOwner: false,
          isAdmin: true,
        });

        return res.status(201).json({
          ok: true,
          profile: createdProfile,
        });
      } catch (err: unknown) {
        return handleRouteError(
          res,
          err,
          'Unable to complete Team Head registration.'
        );
      }
    }
  );

  // 6. Owner Administration Overview (Team Head Limit + User Governance)
  app.get('/api/admin/overview', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req, { requireVerifiedEmail: false });
    if (!caller) {
      return res.status(401).json({
        error: 'UNAUTHENTICATED',
        message: 'Sign in required.',
      });
    }

    try {
      await assertVerifiedOwnerCaller(caller.decoded.uid);

      const [limitInfo, ownerSnap, allUsersSnap] = await Promise.all([
        getTeamHeadLimitAndCount(),
        adminDb.collection('system_config').doc('owner').get(),
        adminDb.collection('users').get(),
      ]);

      const users = allUsersSnap.docs
        .map((d) =>
          normalizeUserDoc((d.data() || {}) as Record<string, unknown>, d.id)
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName));

      return res.json({
        maxTeamHeads: limitInfo.maxTeamHeads,
        activeTeamHeadCount: limitInfo.activeTeamHeadCount,
        totalTeamHeadCount: limitInfo.totalTeamHeadCount,
        overLimit: limitInfo.activeTeamHeadCount > limitInfo.maxTeamHeads,
        ownerConfig: ownerSnap.exists
          ? {
              ownerUid: String(ownerSnap.data()?.ownerUid || ''),
              ownerEmail: String(ownerSnap.data()?.ownerEmail || ''),
              ownerName: String(ownerSnap.data()?.ownerName || ''),
              claimedAt: serializeTimestamp(ownerSnap.data()?.claimedAt),
            }
          : null,
        users,
      });
    } catch (err: unknown) {
      return handleRouteError(res, err, 'Unable to load Owner governance overview.');
    }
  });

  // 7. Update Configurable Team Head Account Limit (Owner Only; preserves existing accounts when lowered)
  app.put(
    '/api/admin/team-head-limit',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req, { requireVerifiedEmail: false });
      if (!caller) {
        return res.status(401).json({
          error: 'UNAUTHENTICATED',
          message: 'Sign in required.',
        });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rawLimit = body.maxTeamHeads;
      if (
        typeof rawLimit !== 'number' ||
        !Number.isInteger(rawLimit) ||
        rawLimit < 1 ||
        rawLimit > 100
      ) {
        return res.status(400).json({
          error: 'INVALID_LIMIT',
          message:
            'Team Head account limit must be a positive whole integer between 1 and 100.',
        });
      }

      try {
        const ownerProfile = await assertVerifiedOwnerCaller(caller.decoded.uid);

        const result = await adminDb.runTransaction(async (tx) => {
          const limitRef = adminDb
            .collection('system_config')
            .doc('team_head_limit');
          const headSnap = await tx.get(
            adminDb.collection('users').where('role', '==', 'team_head')
          );

          const activeTeamHeadCount = headSnap.docs.filter(
            (d) => d.data().accountStatus !== 'Suspended'
          ).length;

          tx.set(limitRef, {
            maxTeamHeads: rawLimit,
            updatedByUid: ownerProfile.uid,
            updatedByEmail: ownerProfile.email,
            updatedAt: FieldValue.serverTimestamp(),
          });

          const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          tx.set(adminDb.collection('activity_logs').doc(logId), {
            id: logId,
            actorUid: ownerProfile.uid,
            actorName: ownerProfile.fullName.slice(0, 120),
            actorRole: 'owner',
            action: 'Updated Team Head account limit',
            targetType: 'settings',
            targetId: 'team_head_limit',
            targetTitle: `Max Team Heads: ${rawLimit}`,
            details: `Active Team Heads: ${activeTeamHeadCount}/${rawLimit}`,
            createdAt: FieldValue.serverTimestamp(),
          });

          return {
            maxTeamHeads: rawLimit,
            activeTeamHeadCount,
            overLimit: activeTeamHeadCount > rawLimit,
          };
        });

        return res.json({
          ok: true,
          ...result,
          warning: result.overLimit
            ? `Current active Team Heads (${result.activeTeamHeadCount}) exceed the new limit (${result.maxTeamHeads}). Existing Team Head accounts were preserved, and new Team Head additions or promotions are blocked until slots open.`
            : null,
        });
      } catch (err: unknown) {
        return handleRouteError(
          res,
          err,
          'Unable to update Team Head account limit.'
        );
      }
    }
  );

  // 8. Assign / Remove Team Head Role (Owner Only; Atomic Limit Enforcement)
  app.post(
    '/api/admin/users/:uid/role',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req, { requireVerifiedEmail: false });
      if (!caller) {
        return res.status(401).json({
          error: 'UNAUTHENTICATED',
          message: 'Sign in required.',
        });
      }

      const targetUid = String(req.params.uid || '').trim();
      if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
        return res.status(400).json({
          error: 'INVALID_UID',
          message: 'Invalid target user identifier.',
        });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const targetRole = body.role;
      if (targetRole !== 'team_head' && targetRole !== 'team_member') {
        return res.status(400).json({
          error: 'INVALID_ROLE',
          message:
            'Role can only be assigned as team_head or team_member. Owner privileges cannot be reassigned.',
        });
      }

      try {
        const ownerProfile = await assertVerifiedOwnerCaller(caller.decoded.uid);

        const updatedProfile = await adminDb.runTransaction(async (tx) => {
          const targetRef = adminDb.collection('users').doc(targetUid);
          const ownerConfigRef = adminDb.collection('system_config').doc('owner');
          const limitRef = adminDb
            .collection('system_config')
            .doc('team_head_limit');
          const headQuery = adminDb
            .collection('users')
            .where('role', '==', 'team_head');

          const [targetSnap, ownerConfigSnap, limitSnap, headSnap] =
            await Promise.all([
              tx.get(targetRef),
              tx.get(ownerConfigRef),
              tx.get(limitRef),
              tx.get(headQuery),
            ]);

          if (!targetSnap.exists) {
            throw new ApiHttpError(
              404,
              'USER_NOT_FOUND',
              'Target user profile not found.'
            );
          }

          const targetData = targetSnap.data() || {};
          if (
            targetData.role === 'owner' ||
            targetData.isOwner === true ||
            (ownerConfigSnap.exists && ownerConfigSnap.data()?.ownerUid === targetUid)
          ) {
            throw new ApiHttpError(
              403,
              'OWNER_PROTECTED',
              'The Owner account role cannot be modified or downgraded.'
            );
          }

          if (targetRole === 'team_head' && targetData.role !== 'team_head') {
            if (targetData.authProvider !== 'google.com') {
              throw new ApiHttpError(
                400,
                'GOOGLE_ACCOUNT_REQUIRED',
                'Only Google Sign-In accounts can be promoted to Team Head because the Team Head Portal requires verified Google authentication.'
              );
            }

            const rawMax = limitSnap.exists
              ? limitSnap.data()?.maxTeamHeads
              : undefined;
            const maxTeamHeads =
              typeof rawMax === 'number' &&
              Number.isInteger(rawMax) &&
              rawMax >= 1
                ? rawMax
                : DEFAULT_MAX_TEAM_HEADS;

            const activeTeamHeadCount = headSnap.docs.filter(
              (d) => d.data().accountStatus !== 'Suspended'
            ).length;

            if (
              targetData.accountStatus !== 'Suspended' &&
              activeTeamHeadCount >= maxTeamHeads
            ) {
              throw new ApiHttpError(
                403,
                'TEAM_HEAD_LIMIT_REACHED',
                `Cannot assign Team Head role: active Team Head limit (${activeTeamHeadCount}/${maxTeamHeads}) has been reached.`
              );
            }
          }

          const nextClaims =
            targetRole === 'team_head' ? { teamHead: true } : {};

          tx.update(targetRef, {
            role: targetRole,
            isOwner: false,
            isAdmin: targetRole === 'team_head',
            authorizationClaims: nextClaims,
            updatedAt: FieldValue.serverTimestamp(),
          });

          const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          tx.set(adminDb.collection('activity_logs').doc(logId), {
            id: logId,
            actorUid: ownerProfile.uid,
            actorName: ownerProfile.fullName.slice(0, 120),
            actorRole: 'owner',
            action:
              targetRole === 'team_head'
                ? 'Assigned Team Head role'
                : 'Changed role to Team Member',
            targetType: 'member',
            targetId: targetUid,
            targetTitle: String(targetData.fullName || targetUid),
            details: `Role updated to ${targetRole}`,
            createdAt: FieldValue.serverTimestamp(),
          });

          return normalizeUserDoc(
            {
              ...targetData,
              role: targetRole,
              isOwner: false,
              isAdmin: targetRole === 'team_head',
              authorizationClaims: nextClaims,
            },
            targetUid
          );
        });

        await adminAuth.setCustomUserClaims(targetUid, {
          role: targetRole,
          isOwner: false,
          isAdmin: targetRole === 'team_head',
        });

        return res.json({
          ok: true,
          profile: updatedProfile,
        });
      } catch (err: unknown) {
        return handleRouteError(res, err, 'Unable to update user role.');
      }
    }
  );

  // 9. Disable / Reactivate Account Status (Owner -> any non-Owner; Team Head -> Team Members only; Reactivating Team Head checks limit)
  app.post(
    '/api/admin/users/:uid/status',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req, { requireVerifiedEmail: false });
      if (!caller) {
        return res.status(401).json({
          error: 'UNAUTHENTICATED',
          message: 'Sign in required.',
        });
      }

      const targetUid = String(req.params.uid || '').trim();
      if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
        return res.status(400).json({
          error: 'INVALID_UID',
          message: 'Invalid target user identifier.',
        });
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const nextStatus = body.accountStatus;
      if (nextStatus !== 'Active' && nextStatus !== 'Suspended') {
        return res.status(400).json({
          error: 'INVALID_STATUS',
          message: 'Account status must be Active or Suspended.',
        });
      }

      if (targetUid === caller.decoded.uid) {
        return res.status(400).json({
          error: 'SELF_MODIFICATION_BLOCKED',
          message: 'You cannot disable or suspend your own active account.',
        });
      }

      try {
        const updatedProfile = await adminDb.runTransaction(async (tx) => {
          const actorRef = adminDb.collection('users').doc(caller.decoded.uid);
          const targetRef = adminDb.collection('users').doc(targetUid);
          const ownerConfigRef = adminDb.collection('system_config').doc('owner');
          const limitRef = adminDb
            .collection('system_config')
            .doc('team_head_limit');
          const headQuery = adminDb
            .collection('users')
            .where('role', '==', 'team_head');

          const [actorSnap, targetSnap, ownerConfigSnap, limitSnap, headSnap] =
            await Promise.all([
              tx.get(actorRef),
              tx.get(targetRef),
              tx.get(ownerConfigRef),
              tx.get(limitRef),
              tx.get(headQuery),
            ]);

          if (!actorSnap.exists) {
            throw new ApiHttpError(
              403,
              'UNAUTHORIZED',
              'Authenticated administrator profile required.'
            );
          }

          const actorData = actorSnap.data() || {};
          if (actorData.accountStatus === 'Suspended') {
            throw new ApiHttpError(
              403,
              'ACCOUNT_SUSPENDED',
              'Your account is suspended.'
            );
          }

          const isOwnerActor =
            actorData.role === 'owner' &&
            actorData.isOwner === true &&
            ownerConfigSnap.exists &&
            ownerConfigSnap.data()?.ownerUid === caller.decoded.uid;

          const isTeamHeadActor =
            actorData.role === 'team_head' &&
            caller.decoded.email_verified === true;

          if (!isOwnerActor && !isTeamHeadActor) {
            throw new ApiHttpError(
              403,
              'FORBIDDEN',
              'Only the Owner or an active Team Head may update user account status.'
            );
          }

          if (!targetSnap.exists) {
            throw new ApiHttpError(
              404,
              'USER_NOT_FOUND',
              'Target user profile not found.'
            );
          }

          const targetData = targetSnap.data() || {};
          if (
            targetData.role === 'owner' ||
            targetData.isOwner === true ||
            (ownerConfigSnap.exists && ownerConfigSnap.data()?.ownerUid === targetUid)
          ) {
            throw new ApiHttpError(
              403,
              'OWNER_PROTECTED',
              'The Owner account status cannot be modified or suspended.'
            );
          }

          if (!isOwnerActor && targetData.role !== 'team_member') {
            throw new ApiHttpError(
              403,
              'OWNER_REQUIRED',
              'Only the Owner may disable or reactivate Team Head accounts.'
            );
          }

          if (
            targetData.role === 'team_head' &&
            targetData.accountStatus === 'Suspended' &&
            nextStatus === 'Active'
          ) {
            const rawMax = limitSnap.exists
              ? limitSnap.data()?.maxTeamHeads
              : undefined;
            const maxTeamHeads =
              typeof rawMax === 'number' &&
              Number.isInteger(rawMax) &&
              rawMax >= 1
                ? rawMax
                : DEFAULT_MAX_TEAM_HEADS;

            const activeTeamHeadCount = headSnap.docs.filter(
              (d) => d.data().accountStatus !== 'Suspended'
            ).length;

            if (activeTeamHeadCount >= maxTeamHeads) {
              throw new ApiHttpError(
                403,
                'TEAM_HEAD_LIMIT_REACHED',
                `Cannot reactivate Team Head account: active Team Head limit (${activeTeamHeadCount}/${maxTeamHeads}) has been reached.`
              );
            }
          }

          tx.update(targetRef, {
            accountStatus: nextStatus,
            updatedAt: FieldValue.serverTimestamp(),
          });

          const logId = `log_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
          tx.set(adminDb.collection('activity_logs').doc(logId), {
            id: logId,
            actorUid: caller.decoded.uid,
            actorName: String(actorData.fullName || 'Administrator').slice(
              0,
              120
            ),
            actorRole: isOwnerActor ? 'owner' : 'team_head',
            action:
              nextStatus === 'Suspended'
                ? 'Disabled user account'
                : 'Reactivated user account',
            targetType: 'member',
            targetId: targetUid,
            targetTitle: String(targetData.fullName || targetUid),
            details: `Account status set to ${nextStatus}`,
            createdAt: FieldValue.serverTimestamp(),
          });

          return normalizeUserDoc(
            {
              ...targetData,
              accountStatus: nextStatus,
            },
            targetUid
          );
        });

        return res.json({
          ok: true,
          profile: updatedProfile,
        });
      } catch (err: unknown) {
        return handleRouteError(
          res,
          err,
          'Unable to update user account status.'
        );
      }
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAS Content Hub server running on port ${PORT}`);
  });
}

startServer();
