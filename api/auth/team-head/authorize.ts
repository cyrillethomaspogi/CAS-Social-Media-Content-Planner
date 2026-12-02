import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { DecodedIdToken, getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

interface VercelRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status(code: number): VercelResponse;
  json(body: unknown): VercelResponse;
}

interface FirestoreFieldValue {
  stringValue?: string;
  timestampValue?: string;
  booleanValue?: boolean;
}

interface FirestoreDocument {
  fields?: Record<string, FirestoreFieldValue>;
}

const adminApp =
  getApps().length > 0
    ? getApp()
    : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
const firestoreBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId
)}/databases/${encodeURIComponent(databaseId)}`;

async function verifyCaller(
  authorization: string | string[] | undefined
): Promise<{ decoded: DecodedIdToken; idToken: string } | null> {
  const authHeader = Array.isArray(authorization)
    ? authorization[0] || ''
    : authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;

  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) return null;
    return { decoded, idToken };
  } catch {
    return null;
  }
}

async function fetchUserProfile(uid: string, idToken: string) {
  const url = `${firestoreBase}/documents/users/${encodeURIComponent(uid)}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (response.status === 404) return null;
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Firestore read failed (${response.status}): ${text}`);
  }

  const document = (await response.json()) as FirestoreDocument;
  const fields = document.fields || {};
  return {
    uid: fields.uid?.stringValue || '',
    fullName: fields.fullName?.stringValue || '',
    email: fields.email?.stringValue || '',
    program: fields.program?.stringValue || 'BACOMM',
    section: fields.section?.stringValue || '',
    profilePicture: fields.profilePicture?.stringValue || '',
    schoolId: fields.schoolId?.stringValue || '',
    role: fields.role?.stringValue || 'team_member',
    createdAt: fields.createdAt?.timestampValue || '',
    updatedAt: fields.updatedAt?.timestampValue || '',
  };
}

async function isTeamHeadRegistrationOpen(idToken: string): Promise<boolean> {
  const envFlag = (process.env.TEAM_HEAD_REGISTRATION_OPEN || '')
    .trim()
    .toLowerCase();
  if (envFlag === 'false') return false;

  const response = await fetch(
    `${firestoreBase}/documents/platform_settings/registration`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );

  if (response.status === 404) return true;
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Unable to verify Team Head registration status (${response.status}): ${text}`
    );
  }

  const document = (await response.json()) as FirestoreDocument;
  return document.fields?.teamHeadRegistrationOpen?.booleanValue !== false;
}

export default async function handler(
  request: VercelRequest,
  response: VercelResponse
) {
  if (request.method !== 'POST') {
    return response.status(405).json({
      authorized: false,
      message: 'Method not allowed.',
    });
  }

  const caller = await verifyCaller(request.headers.authorization);
  if (!caller) {
    return response.status(401).json({
      authorized: false,
      message: 'Verified Google Sign-In is required.',
    });
  }

  const { decoded, idToken } = caller;
  const email = (decoded.email || '').toLowerCase();

  try {
    const [existingProfile, registrationOpen] = await Promise.all([
      fetchUserProfile(decoded.uid, idToken),
      isTeamHeadRegistrationOpen(idToken),
    ]);

    if (existingProfile) {
      if (existingProfile.role !== 'team_head') {
        return response.status(403).json({
          authorized: false,
          message:
            'Your Google account is registered as a Team Member and cannot access the Team Head Portal.',
        });
      }

      return response.json({
        authorized: true,
        registered: true,
        profile: existingProfile,
      });
    }

    if (!registrationOpen) {
      return response.status(403).json({
        authorized: false,
        message:
          'New Team Head account registration is currently turned off. Existing Team Heads can still sign in.',
      });
    }

    return response.json({
      authorized: true,
      registered: false,
      email,
      uid: decoded.uid,
    });
  } catch (error: unknown) {
    return response.status(500).json({
      authorized: false,
      message:
        error instanceof Error
          ? error.message
          : 'Unable to verify Team Head authorization.',
    });
  }
}
