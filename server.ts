import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId
)}/databases/${encodeURIComponent(FIRESTORE_DB_ID)}`;

async function verifyCaller(
  req: Request
): Promise<{ decoded: DecodedIdToken; idToken: string } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      return null;
    }
    return { decoded, idToken };
  } catch {
    return null;
  }
}

interface FirestoreFieldValue {
  stringValue?: string;
  timestampValue?: string;
  booleanValue?: boolean;
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreFieldValue>;
}

function decodeFirestoreUser(doc: FirestoreDocument) {
  const f = doc.fields || {};
  return {
    uid: f.uid?.stringValue || '',
    fullName: f.fullName?.stringValue || '',
    email: f.email?.stringValue || '',
    program: (f.program?.stringValue || 'BACOMM') as 'BACOMM' | 'BSSW',
    section: f.section?.stringValue || '',
    profilePicture: f.profilePicture?.stringValue || '',
    schoolId: f.schoolId?.stringValue || '',
    role: (f.role?.stringValue || 'team_member') as 'team_member' | 'team_head',
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
  };
}

async function fetchUserProfile(uid: string, idToken: string) {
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
  return decodeFirestoreUser(doc);
}

/**
 * Checks whether new Team Head account registration is open.
 * Existing Team Head accounts can always sign in regardless of this setting.
 */
async function isTeamHeadRegistrationOpen(idToken: string): Promise<boolean> {
  const envFlag = (process.env.TEAM_HEAD_REGISTRATION_OPEN || '')
    .trim()
    .toLowerCase();
  if (envFlag === 'false') {
    return false;
  }

  const url = `${FIRESTORE_BASE}/documents/platform_settings/registration`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (res.status === 404) {
    return true;
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Unable to verify Team Head registration status (${res.status}): ${errText}`
    );
  }
  const doc = (await res.json()) as FirestoreDocument;
  return doc.fields?.teamHeadRegistrationOpen?.booleanValue !== false;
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

  // Verify active authenticated session & role authority
  app.get('/api/auth/session', async (req: Request, res: Response) => {
    const caller = await verifyCaller(req);
    if (!caller) {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
    const { decoded, idToken } = caller;
    const email = (decoded.email || '').toLowerCase();

    try {
      const profile = await fetchUserProfile(decoded.uid, idToken);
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
      return res.status(500).json({
        error: 'SESSION_CHECK_FAILED',
        message: err instanceof Error ? err.message : 'Unable to verify session.',
      });
    }
  });

  // Authorize /teamhead access: unlimited when registration is open; existing Team Heads always allowed
  app.post(
    '/api/auth/team-head/authorize',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req);
      if (!caller) {
        return res.status(401).json({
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
            return res.status(403).json({
              authorized: false,
              message:
                'Your Google account is registered as a Team Member and cannot access the Team Head Portal.',
            });
          }
          return res.json({
            authorized: true,
            registered: true,
            profile: existingProfile,
          });
        }

        if (!registrationOpen) {
          return res.status(403).json({
            authorized: false,
            message:
              'New Team Head account registration is currently turned off. Existing Team Heads can still sign in.',
          });
        }

        return res.json({
          authorized: true,
          registered: false,
          email,
          uid: decoded.uid,
        });
      } catch (err: unknown) {
        return res.status(500).json({
          authorized: false,
          message:
            err instanceof Error
              ? err.message
              : 'Unable to verify Team Head authorization.',
        });
      }
    }
  );

  // Register a new Team Head account (unlimited while registration toggle is open)
  app.post(
    '/api/auth/team-head/register',
    async (req: Request, res: Response) => {
      const caller = await verifyCaller(req);
      if (!caller) {
        return res.status(401).json({
          error: 'UNAUTHENTICATED',
          message: 'Verified Google Sign-In is required.',
        });
      }
      const { decoded, idToken } = caller;
      const rawEmail = decoded.email || '';

      const validation = validateRegistrationPayload(req.body);
      if (!validation.valid || !validation.data) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: validation.error,
        });
      }

      try {
        const existingProfile = await fetchUserProfile(decoded.uid, idToken);
        if (existingProfile) {
          return res.status(409).json({
            error: 'ALREADY_REGISTERED',
            message: 'An account profile already exists for this Google user.',
          });
        }

        const registrationOpen = await isTeamHeadRegistrationOpen(idToken);
        if (!registrationOpen) {
          return res.status(403).json({
            error: 'REGISTRATION_CLOSED',
            message:
              'New Team Head account registration is currently turned off.',
          });
        }

        const docPrefix = `projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DB_ID}/documents`;
        const commitRes = await fetch(`${FIRESTORE_BASE}/documents:commit`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            writes: [
              {
                update: {
                  name: `${docPrefix}/users/${decoded.uid}`,
                  fields: {
                    uid: { stringValue: decoded.uid },
                    fullName: { stringValue: validation.data.fullName },
                    email: { stringValue: rawEmail },
                    program: { stringValue: validation.data.program },
                    section: { stringValue: validation.data.section },
                    profilePicture: {
                      stringValue: validation.data.profilePicture,
                    },
                    schoolId: { stringValue: validation.data.schoolId },
                    role: { stringValue: 'team_head' },
                  },
                },
                updateTransforms: [
                  { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
                  { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
                ],
                currentDocument: { exists: false },
              },
            ],
          }),
        });

        if (!commitRes.ok) {
          const errBody = await commitRes.json().catch(() => ({}));
          throw new Error(
            errBody?.error?.message ||
              `Registration commit failed (${commitRes.status}).`
          );
        }

        const createdProfile = await fetchUserProfile(decoded.uid, idToken);
        return res.status(201).json({
          ok: true,
          profile: createdProfile,
        });
      } catch (err: unknown) {
        return res.status(500).json({
          error: 'REGISTRATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to complete Team Head registration.',
        });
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
