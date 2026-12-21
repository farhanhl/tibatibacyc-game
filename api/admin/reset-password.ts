import type { IncomingMessage, ServerResponse } from 'node:http';
import { cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

type ReqWithBody = IncomingMessage & { body?: unknown };

function sendJson(res: ServerResponse, status: number, payload: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getAdminServices(): {
  adminAuth: ReturnType<typeof getAuth>;
  adminDb: ReturnType<typeof getFirestore>;
} {
  if (getApps().length === 0) {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (rawJson) {
      const parsed = JSON.parse(rawJson) as ServiceAccount;
      initializeApp({ credential: cert(parsed) });
    } else {
      const projectId = process.env.FIREBASE_PROJECT_ID || 'tibatibacyc-game';
      const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
      const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
      if (!clientEmail || !privateKey) {
        throw new Error('FIREBASE_ADMIN_UNCONFIGURED');
      }
      initializeApp({
        credential: cert({ projectId, clientEmail, privateKey }),
      });
    }
  }
  return {
    adminAuth: getAuth(),
    adminDb: getFirestore(),
  };
}

async function readJsonBody(req: ReqWithBody): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {};
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export default async function handler(req: ReqWithBody, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  let adminAuth: ReturnType<typeof getAuth>;
  let adminDb: ReturnType<typeof getFirestore>;
  try {
    ({ adminAuth, adminDb } = getAdminServices());
  } catch {
    sendJson(res, 503, {
      error: 'Firebase Admin SDK belum dikonfigurasi di environment Vercel.',
    });
    return;
  }

  const authHeader = String(req.headers.authorization ?? '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    sendJson(res, 401, { error: 'Token otorisasi tidak ditemukan.' });
    return;
  }

  let callerUid: string;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    callerUid = decoded.uid;
  } catch {
    sendJson(res, 401, { error: 'Token tidak valid atau kedaluwarsa.' });
    return;
  }

  const callerSnap = await adminDb.collection('users').doc(callerUid).get();
  const callerData = callerSnap.data() as { role?: string; status?: string; username?: string } | undefined;
  if (!callerSnap.exists || callerData?.role !== 'super_admin' || callerData?.status !== 'active') {
    sendJson(res, 403, { error: 'Akses ditolak: hanya super_admin aktif.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Payload JSON tidak valid.' });
    return;
  }

  const targetUid = typeof body.targetUid === 'string' ? body.targetUid.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

  if (!targetUid) {
    sendJson(res, 400, { error: 'targetUid wajib diisi.' });
    return;
  }
  if (targetUid === callerUid) {
    sendJson(res, 400, { error: 'Gunakan menu Ganti Password untuk akun sendiri.' });
    return;
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    sendJson(res, 400, { error: 'Password baru harus 6 sampai 128 karakter.' });
    return;
  }
  if (reason.length < 3) {
    sendJson(res, 400, { error: 'Alasan reset password wajib diisi (minimal 3 karakter).' });
    return;
  }

  const targetSnap = await adminDb.collection('users').doc(targetUid).get();
  if (!targetSnap.exists) {
    sendJson(res, 404, { error: 'Akun target tidak ditemukan.' });
    return;
  }
  const targetData = targetSnap.data() as { username?: string };
  const targetUsername = targetData.username ?? targetUid;

  await adminAuth.updateUser(targetUid, { password: newPassword });
  await adminAuth.revokeRefreshTokens(targetUid);

  await adminDb.collection('admin_audit_logs').add({
    adminUid: callerUid,
    adminUsername: callerData.username ?? 'admin',
    action: 'reset_password',
    targetUid,
    targetUsername,
    before: null,
    after: { passwordReset: true },
    reason,
    createdAt: FieldValue.serverTimestamp(),
  });

  sendJson(res, 200, { ok: true, targetUsername });
}
