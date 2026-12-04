import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VERIFIED_OWNER_UID = (
  process.env.OWNER_UID || 'mq34oYKD2qchHIgapGzV880yHE53'
).trim();
const VERIFIED_OWNER_EMAIL = (
  process.env.OWNER_EMAIL || 'johnlloydyesha@gmail.com'
)
  .trim()
  .toLowerCase();

function getFirebaseProjectId(): string {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return '';
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: string;
    };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const projectId = getFirebaseProjectId();
const adminApp =
  projectId && projectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId })
    : null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-owner', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (
      typeof authHeader !== 'string' ||
      !authHeader.startsWith('Bearer ') ||
      authHeader.length <= 7
    ) {
      res.status(401).json({
        verifiedOwner: false,
        error: 'Missing Bearer Firebase ID token.',
      });
      return;
    }

    if (!adminApp) {
      res.status(503).json({
        verifiedOwner: false,
        error: 'Firebase project configuration is missing or incomplete.',
      });
      return;
    }

    const idToken = authHeader.slice(7).trim();
    try {
      const decoded = await getAuth(adminApp).verifyIdToken(idToken);
      const tokenEmail = (decoded.email || '').trim().toLowerCase();
      const signInProvider = decoded.firebase?.sign_in_provider || '';

      if (
        decoded.uid !== VERIFIED_OWNER_UID ||
        decoded.email_verified !== true ||
        signInProvider !== 'google.com' ||
        tokenEmail !== VERIFIED_OWNER_EMAIL
      ) {
        res.status(403).json({
          verifiedOwner: false,
          error:
            'Server verification rejected: authenticated Firebase UID is not the verified CAS Content Hub Owner.',
        });
        return;
      }

      res.json({
        verifiedOwner: true,
        uid: decoded.uid,
        email: tokenEmail,
        emailVerified: true,
        signInProvider: 'google.com',
        verificationMethod: 'firebase_id_token_uid_bound',
      });
    } catch {
      res.status(401).json({
        verifiedOwner: false,
        error: 'Invalid or expired Firebase ID token.',
      });
    }
  });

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
