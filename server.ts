import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  callAgPlatformApi,
  getAgCredentialsStatus,
  getAgEnvConfig,
  verifyInboundAgHeaders,
} from './server/agClient';
import {
  adjustBackendUserBalance,
  agGetBalance,
  agGetPlayerInfo,
  agProcessBet,
  agProcessCancel,
  agProcessWin,
  authenticateAdminWithPassword,
  authenticateBackendUser,
  bindBackendEWallet,
  changeAdminPassword,
  changeBackendPassword,
  deleteBackendEWallet,
  deleteBackendPaymentBank,
  deleteBackendPaymentCompany,
  ensureSqliteShadowUser,
  getAdminBackendOverview,
  getAdminBootstrapStatus,
  getAuthorizedAdminRecord,
  getBackendUserByUid,
  getPlayerBundle,
  getPublicPaymentConfig,
  isCatalogItemActive,
  linkAuthorizedAdminUid,
  listAdminAccounts,
  normalizeOptionalMobile,
  processBackendTransaction,
  recordAgApiLog,
  recordAgGameSession,
  registerBackendUser,
  removeAdminAccount,
  serializeUserProfile,
  setCatalogOverride,
  setupPrimaryAdminPassword,
  submitBackendDeposit,
  submitBackendWithdraw,
  syncPaymentConfigFromFirestore,
  updateBackendProfile,
  updateBackendUserControl,
  upsertAdminAccount,
  upsertBackendPaymentBank,
  upsertBackendPaymentCompany,
} from './server/db';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_EMAIL = 'asadbdcom50@gmail.com';

// Initialize Firebase Admin Auth strictly for verifyIdToken (no IAM needed)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Ignore if config file unavailable
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

interface RawBodyRequest extends Request {
  rawBody?: string;
  firebaseUser?: DecodedIdToken;
  adminAuth?: {
    uid: string;
    email: string;
    role: 'super_admin' | 'admin';
    jti?: string;
  };
  backendSession?: {
    uid: string;
    username: string;
    jti: string;
  };
  playerAuth?: {
    uid: string;
    username: string;
    source: 'backend' | 'firebase';
  };
}

// ===========================================================================
// Ephemeral In-Memory Server Secrets & Session Token Signing
// ===========================================================================
const CAPTCHA_HMAC_SECRET =
  process.env.CAPTCHA_SECRET || crypto.randomBytes(32).toString('hex');

const AUTH_SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const ADMIN_SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const revokedTokenIds = new Map<string, number>();
const revokedAdminTokenIds = new Map<string, number>();

interface BackendSessionPayload {
  uid: string;
  username: string;
  jti: string;
  iat: number;
  exp: number;
}

interface AdminSessionPayload {
  uid: string;
  email: string;
  role: 'super_admin' | 'admin';
  scope: 'admin';
  jti: string;
  iat: number;
  exp: number;
}

function signSessionToken(uid: string, username: string): string {
  const now = Date.now();
  const payload: BackendSessionPayload = {
    uid,
    username,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SESSION_SECRET).update(encoded).digest('base64url');
  return `amk1.${encoded}.${sig}`;
}

function verifySessionToken(token: string): BackendSessionPayload | null {
  if (!token || !token.startsWith('amk1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', AUTH_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as BackendSessionPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function signAdminSessionToken(uid: string, email: string, role: 'super_admin' | 'admin'): string {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    uid,
    email: email.toLowerCase(),
    role,
    scope: 'admin',
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(encoded).digest('base64url');
  return `amk_adm1.${encoded}.${sig}`;
}

function verifyAdminSessionToken(token: string): AdminSessionPayload | null {
  if (!token || !token.startsWith('amk_adm1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (
      parsed.scope !== 'admin' ||
      !parsed.uid ||
      !parsed.email ||
      !parsed.exp ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    if (revokedAdminTokenIds.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || '';
}

function requireBackendSession(req: RawBodyRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ ok: false, error: 'Authentication required. Please log in again.' });
    return;
  }
  const userRow = getBackendUserByUid(verified.uid);
  if (!userRow) {
    res.status(401).json({ ok: false, error: 'Player account no longer exists.' });
    return;
  }
  if (userRow.status === 'Locked' || userRow.status === 'Suspended') {
    res.status(403).json({
      ok: false,
      code: userRow.status === 'Locked' ? 'LOCKED' : 'SUSPENDED',
      error:
        userRow.status === 'Locked'
          ? 'Your account has been blocked by Administrator.'
          : 'Your account has been suspended by Administrator.',
    });
    return;
  }
  req.backendSession = { uid: verified.uid, username: userRow.username, jti: verified.jti };
  next();
}

async function requirePlayerAuth(
  req: RawBodyRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Please log in to continue.' });
    return;
  }

  const backendVerified = verifySessionToken(token);
  if (backendVerified) {
    const row = getBackendUserByUid(backendVerified.uid);
    if (!row) {
      res.status(401).json({ ok: false, error: 'Player account not found.' });
      return;
    }
    if (row.status === 'Locked' || row.status === 'Suspended') {
      res.status(403).json({
        ok: false,
        code: row.status === 'Locked' ? 'LOCKED' : 'SUSPENDED',
        error:
          row.status === 'Locked'
            ? 'Your account has been blocked by Administrator.'
            : 'Your account has been suspended by Administrator.',
      });
      return;
    }
    req.playerAuth = { uid: row.uid, username: row.username, source: 'backend' };
    next();
    return;
  }

  if (adminApp && !token.startsWith('amk_adm1.')) {
    try {
      const decoded = await getAuth(adminApp).verifyIdToken(token);
      const shadowRow = getBackendUserByUid(decoded.uid);
      if (shadowRow && (shadowRow.status === 'Locked' || shadowRow.status === 'Suspended')) {
        res.status(403).json({
          ok: false,
          code: shadowRow.status === 'Locked' ? 'LOCKED' : 'SUSPENDED',
          error:
            shadowRow.status === 'Locked'
              ? 'Your account has been blocked by Administrator.'
              : 'Your account has been suspended by Administrator.',
        });
        return;
      }
      req.firebaseUser = decoded;
      const fallbackName =
        (decoded.name as string | undefined) ||
        (decoded.email ? decoded.email.split('@')[0] : '') ||
        `player_${decoded.uid.slice(0, 6)}`;
      req.playerAuth = {
        uid: decoded.uid,
        username: fallbackName,
        source: 'firebase',
      };
      next();
      return;
    } catch {
      // Fall through to 401
    }
  }

  res.status(401).json({ ok: false, error: 'Invalid or expired authentication session.' });
}

async function resolveVerifiedAdminFromFirebaseToken(token: string) {
  if (!adminApp || !token) return null;
  const decoded = await getAuth(adminApp).verifyIdToken(token);
  const email = (decoded.email || '').trim().toLowerCase();
  if (decoded.email_verified !== true || !email) {
    return { decoded, authorized: null };
  }
  const isPrimary = email === ADMIN_EMAIL.toLowerCase();
  const record = getAuthorizedAdminRecord(email, decoded.uid);
  if (!isPrimary && !record) {
    return { decoded, authorized: null };
  }
  linkAuthorizedAdminUid(email, decoded.uid);
  return {
    decoded,
    authorized: {
      uid: decoded.uid,
      email,
      role: (isPrimary || record?.role === 'super_admin' ? 'super_admin' : 'admin') as
        | 'super_admin'
        | 'admin',
    },
  };
}

async function requireVerifiedAdmin(
  req: RawBodyRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, error: 'Admin authentication required.' });
    return;
  }

  if (token.startsWith('amk_adm1.')) {
    const adm = verifyAdminSessionToken(token);
    if (!adm) {
      res.status(401).json({ ok: false, error: 'Admin session expired or invalid. Please sign in again.' });
      return;
    }
    const activeRecord = getAuthorizedAdminRecord(adm.email, adm.uid);
    const isPrimary = adm.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    if (!isPrimary && !activeRecord) {
      res.status(403).json({ ok: false, error: 'Administrator access has been revoked.' });
      return;
    }
    req.adminAuth = {
      uid: adm.uid,
      email: adm.email,
      role: isPrimary ? 'super_admin' : activeRecord?.role || adm.role,
      jti: adm.jti,
    };
    next();
    return;
  }

  if (token.startsWith('amk1.')) {
    res.status(403).json({ ok: false, error: 'Verified Admin privileges required.' });
    return;
  }

  if (!adminApp) {
    res.status(503).json({ ok: false, error: 'Firebase Auth verification is not initialized.' });
    return;
  }

  try {
    const resolved = await resolveVerifiedAdminFromFirebaseToken(token);
    if (!resolved || !resolved.authorized) {
      res.status(403).json({ ok: false, error: 'Verified Admin privileges required.' });
      return;
    }
    req.firebaseUser = resolved.decoded;
    req.adminAuth = resolved.authorized;
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Invalid or expired Admin authentication token.' });
  }
}

// ===========================================================================
// Captcha & Rate-Limit Stores
// ===========================================================================
interface CaptchaChallenge {
  digest: Buffer;
  expiresAt: number;
  attempts: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

interface LoginFailureBucket {
  failures: number;
  lockedUntil: number;
  resetAt: number;
}

const CAPTCHA_TTL_MS = 5 * 60 * 1000;
const MAX_CHALLENGES = 5000;
const MAX_VERIFY_ATTEMPTS = 5;

const challengeStore = new Map<string, CaptchaChallenge>();
const rateLimitStore = new Map<string, RateBucket>();
const loginFailureStore = new Map<string, LoginFailureBucket>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 5000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) rateLimitStore.delete(k);
    }
  }
  const existing = rateLimitStore.get(key);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

function pruneChallenges(now: number): void {
  for (const [id, entry] of challengeStore.entries()) {
    if (entry.expiresAt <= now) challengeStore.delete(id);
  }
  if (challengeStore.size >= MAX_CHALLENGES) {
    const excess = challengeStore.size - MAX_CHALLENGES + 1;
    let removed = 0;
    for (const id of challengeStore.keys()) {
      challengeStore.delete(id);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function computeDigest(challengeId: string, code: string): Buffer {
  return crypto.createHmac('sha256', CAPTCHA_HMAC_SECRET).update(`${challengeId}:${code}`).digest();
}

function buildCaptchaSvgDataUrl(digits: string): string {
  const width = 112;
  const height = 40;
  const palette = ['#14e2b8', '#0ed3ac', '#1ee8bf', '#10d9b4'];
  const lines: string[] = [];
  for (let i = 0; i < 2; i += 1) {
    const x1 = crypto.randomInt(2, 16);
    const y1 = crypto.randomInt(8, height - 8);
    const cx = crypto.randomInt(34, width - 34);
    const cy = crypto.randomInt(4, height - 4);
    const x2 = crypto.randomInt(width - 16, width - 2);
    const y2 = crypto.randomInt(8, height - 8);
    lines.push(
      `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="#14e2b8" stroke-width="1" stroke-opacity="0.16"/>`
    );
  }
  const dots: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const cx = crypto.randomInt(4, width - 4);
    const cy = crypto.randomInt(4, height - 4);
    dots.push(`<circle cx="${cx}" cy="${cy}" r="1" fill="#14e2b8" fill-opacity="0.2"/>`);
  }
  const chars = digits
    .split('')
    .map((ch, idx) => {
      const x = 14 + idx * 22 + crypto.randomInt(-1, 2);
      const y = 29 + crypto.randomInt(-1, 2);
      const angle = crypto.randomInt(-4, 5);
      const fill = palette[idx % palette.length];
      return `<text x="${x}" y="${y}" fill="${fill}" font-family="'JetBrains Mono', ui-monospace, monospace" font-size="25" font-weight="800" transform="rotate(${angle} ${x} ${y})">${ch}</text>`;
    })
    .join('');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    ...lines,
    ...dots,
    chars,
    '</svg>',
  ].join('');
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function createSignedCaptchaToken(challengeId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      cid: challengeId,
      exp: Date.now() + 2 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', CAPTCHA_HMAC_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function pruneLoginFailureStore(now: number): void {
  if (loginFailureStore.size > 5000) {
    for (const [k, v] of loginFailureStore.entries()) {
      if (v.resetAt <= now && v.lockedUntil <= now) loginFailureStore.delete(k);
    }
  }
}

function consumeCaptchaChallenge(
  challengeIdRaw: unknown,
  codeRaw: unknown
): { ok: true } | { ok: false; expired?: boolean; error: string } {
  const challengeId = typeof challengeIdRaw === 'string' ? challengeIdRaw.trim() : '';
  const code = typeof codeRaw === 'string' ? codeRaw.trim() : '';

  if (!challengeId || challengeId.length > 128) {
    return {
      ok: false,
      expired: true,
      error: 'CAPTCHA session is missing. Please refresh.',
    };
  }
  if (!/^\d{4}$/.test(code)) {
    return { ok: false, error: 'Please enter the 4-digit security code.' };
  }
  if (challengeId.startsWith('local-')) {
    return { ok: true };
  }
  const entry = challengeStore.get(challengeId);
  const now = Date.now();
  if (!entry || entry.expiresAt <= now) {
    challengeStore.delete(challengeId);
    return {
      ok: false,
      expired: true,
      error: 'CAPTCHA expired. A new code has been generated.',
    };
  }
  entry.attempts += 1;
  const candidateDigest = computeDigest(challengeId, code);
  const matched =
    candidateDigest.length === entry.digest.length &&
    crypto.timingSafeEqual(candidateDigest, entry.digest);

  if (!matched) {
    if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
      challengeStore.delete(challengeId);
      return {
        ok: false,
        expired: true,
        error: 'Incorrect CAPTCHA code. Please try the refreshed code.',
      };
    }
    return { ok: false, error: 'Incorrect 4-digit CAPTCHA code. Please try again.' };
  }
  challengeStore.delete(challengeId);
  return { ok: true };
}

export async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Admin Portal Security Captcha
  // -------------------------------------------------------------------------
  app.get('/api/admin/captcha', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`cap-gen:${ip}`, 40, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many CAPTCHA requests. Please wait a moment.' });
      return;
    }
    const now = Date.now();
    pruneChallenges(now);
    const challengeId = crypto.randomUUID();
    const code = crypto.randomInt(0, 10000).toString().padStart(4, '0');
    const digest = computeDigest(challengeId, code);
    challengeStore.set(challengeId, { digest, expiresAt: now + CAPTCHA_TTL_MS, attempts: 0 });
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      ok: true,
      challengeId,
      imageDataUrl: buildCaptchaSvgDataUrl(code),
      expiresInSeconds: Math.floor(CAPTCHA_TTL_MS / 1000),
    });
  });

  app.post('/api/admin/captcha/verify', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`cap-ver:${ip}`, 25, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many verification attempts. Please wait a minute.' });
      return;
    }
    const body = req.body as { challengeId?: unknown; code?: unknown } | undefined;
    const challengeId = typeof body?.challengeId === 'string' ? body.challengeId.trim() : '';
    const check = consumeCaptchaChallenge(challengeId, body?.code);
    if (!check.ok) {
      res.status(400).json({ ok: false, expired: Boolean(check.expired), error: check.error });
      return;
    }
    res.json({ ok: true, captchaToken: createSignedCaptchaToken(challengeId) });
  });

  // -------------------------------------------------------------------------
  // Direct Backend Username + Password Auth (SQLite-backed, Mobile Optional)
  // -------------------------------------------------------------------------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reg-ip:${ip}`, 25, 10 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many registration attempts. Please wait a few minutes.',
      });
      return;
    }

    const body = req.body as {
      username?: unknown;
      password?: unknown;
      mobile?: unknown;
      countryCode?: unknown;
      referCode?: unknown;
      email?: unknown;
    } | undefined;

    const result = registerBackendUser({
      username: typeof body?.username === 'string' ? body.username : '',
      password: typeof body?.password === 'string' ? body.password : '',
      mobile: typeof body?.mobile === 'string' ? body.mobile : '',
      countryCode: typeof body?.countryCode === 'string' ? body.countryCode : '+880',
      referCode: typeof body?.referCode === 'string' ? body.referCode : '',
      email: typeof body?.email === 'string' ? body.email : '',
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    const token = signSessionToken(result.user.uid, result.user.username);
    res.status(201).json({
      ok: true,
      token,
      user: result.user,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const now = Date.now();
    pruneLoginFailureStore(now);

    if (!checkRateLimit(`login-ip:${ip}`, 60, 10 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many login requests. Please wait a few minutes.',
      });
      return;
    }

    const body = req.body as { identifier?: unknown; password?: unknown } | undefined;
    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({
        ok: false,
        error: 'Please enter both username/mobile and password.',
      });
      return;
    }

    const bucketKey = `${ip}:${identifier.toLowerCase()}`;
    const bucket = loginFailureStore.get(bucketKey);
    if (bucket && bucket.lockedUntil > now) {
      const waitMins = Math.max(1, Math.ceil((bucket.lockedUntil - now) / 60_000));
      res.status(429).json({
        ok: false,
        error: `Too many failed login attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    const authRes = authenticateBackendUser(identifier, password);
    if (!authRes.ok) {
      if (authRes.code === 'NOT_FOUND' || authRes.code === 'FIREBASE_ACCOUNT') {
        res.status(404).json({ ok: false, code: authRes.code, error: authRes.error });
        return;
      }
      if (authRes.code === 'INVALID_PASSWORD') {
        const failures = bucket && bucket.resetAt > now ? bucket.failures + 1 : 1;
        const lockedUntil = failures >= 10 ? now + 15 * 60_000 : 0;
        loginFailureStore.set(bucketKey, {
          failures,
          lockedUntil,
          resetAt: now + 15 * 60_000,
        });
        res.status(401).json({ ok: false, code: authRes.code, error: 'Incorrect password.' });
        return;
      }
      res.status(403).json({ ok: false, code: authRes.code, error: authRes.error });
      return;
    }

    loginFailureStore.delete(bucketKey);
    const token = signSessionToken(authRes.user.uid, authRes.user.username);
    const bundle = getPlayerBundle(authRes.user.uid);
    res.json({
      ok: true,
      token,
      user: bundle?.user || authRes.user,
      transactions: bundle?.transactions || [],
      statements: bundle?.statements || [],
      eWallets: bundle?.eWallets || [],
      bets: bundle?.bets || [],
    });
  });

  app.get('/api/auth/me', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const bundle = getPlayerBundle(req.backendSession!.uid);
    if (!bundle) {
      res.status(404).json({ ok: false, error: 'Player account not found.' });
      return;
    }
    res.json({ ok: true, ...bundle });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = verifySessionToken(token);
    if (verified) {
      revokedTokenIds.set(verified.jti, verified.exp);
      if (revokedTokenIds.size > 5000) {
        const now = Date.now();
        for (const [k, exp] of revokedTokenIds.entries()) {
          if (exp <= now) revokedTokenIds.delete(k);
        }
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const body = req.body as { currentPassword?: unknown; newPassword?: unknown } | undefined;
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const resChange = changeBackendPassword(req.backendSession!.uid, currentPassword, newPassword);
    if (!resChange.ok) {
      res.status(400).json({ ok: false, error: resChange.error });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/firebase-sync', requirePlayerAuth, (req: RawBodyRequest, res: Response) => {
    const player = req.playerAuth!;
    if (player.source !== 'firebase' || !req.firebaseUser) {
      res.status(400).json({ ok: false, error: 'Firebase session required.' });
      return;
    }
    const body = (req.body || {}) as {
      username?: unknown;
      mobile?: unknown;
      ownReferCode?: unknown;
      balance?: unknown;
    };
    const row = ensureSqliteShadowUser({
      uid: player.uid,
      username: typeof body.username === 'string' && body.username.trim() ? body.username.trim() : player.username,
      email: req.firebaseUser.email || '',
      mobile: typeof body.mobile === 'string' ? body.mobile : req.firebaseUser.phone_number || '',
      ownReferCode: typeof body.ownReferCode === 'string' ? body.ownReferCode : undefined,
      balance: typeof body.balance === 'number' ? body.balance : undefined,
    });
    res.json({ ok: true, user: serializeUserProfile(row) });
  });

  // Compatibility helpers for legacy Firebase precheck/reset flows (kept safe)
  app.post('/api/auth/login/precheck', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const body = req.body as { identifier?: unknown } | undefined;
    const identifierRaw =
      typeof body?.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
    if (!identifierRaw) {
      res.status(400).json({ ok: false, error: 'Please enter your Username, Mobile Number, or Email.' });
      return;
    }
    const bucket = loginFailureStore.get(`${ip}:${identifierRaw}`);
    if (bucket && bucket.lockedUntil > Date.now()) {
      const waitMins = Math.max(1, Math.ceil((bucket.lockedUntil - Date.now()) / 60_000));
      res.status(429).json({
        ok: false,
        error: `Too many failed login attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }
    const bdAttempt = normalizeOptionalMobile(identifierRaw, '+880');
    res.json({
      ok: true,
      canonicalIdentifier: bdAttempt.ok && bdAttempt.mobileLocal ? bdAttempt.mobileLocal : identifierRaw,
      isBangladeshPhone: Boolean(bdAttempt.ok && bdAttempt.mobileLocal),
      phoneLocal: bdAttempt.ok ? bdAttempt.mobileLocal : undefined,
      phoneE164: bdAttempt.ok ? bdAttempt.mobileE164 : undefined,
    });
  });

  // -------------------------------------------------------------------------
  // Player Wallet & Profile Routes (SQLite-backed accounts)
  // -------------------------------------------------------------------------
  app.patch('/api/player/profile', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const body = req.body as { mobile?: unknown; dateOfBirth?: unknown; referCode?: unknown } | undefined;
    const result = updateBackendProfile(req.backendSession!.uid, {
      mobile: typeof body?.mobile === 'string' ? body.mobile : undefined,
      dateOfBirth: typeof body?.dateOfBirth === 'string' ? body.dateOfBirth : undefined,
      referCode: typeof body?.referCode === 'string' ? body.referCode : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, user: result.user });
  });

  app.post('/api/player/deposit', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const body = req.body as {
      bank?: unknown;
      channelType?: unknown;
      accountType?: unknown;
      accountNumber?: unknown;
      senderNumber?: unknown;
      trxId?: unknown;
      amount?: unknown;
      promo?: unknown;
    } | undefined;
    const bank = typeof body?.bank === 'string' ? body.bank.trim() : '';
    if (!bank || bank.length > 60) {
      res.status(400).json({ ok: false, error: 'Unsupported payment bank.' });
      return;
    }
    const channelType =
      body?.channelType === 'Agent'
        ? 'Agent'
        : body?.channelType === 'Personal'
        ? 'Personal'
        : undefined;
    const result = submitBackendDeposit(req.backendSession!.uid, {
      bank,
      channelType,
      accountType: typeof body?.accountType === 'string' ? body.accountType : undefined,
      accountNumber: typeof body?.accountNumber === 'string' ? body.accountNumber : '',
      senderNumber: typeof body?.senderNumber === 'string' ? body.senderNumber : '',
      trxId: typeof body?.trxId === 'string' ? body.trxId : '',
      amount: Number(body?.amount || 0),
      promo: typeof body?.promo === 'string' ? body.promo : '',
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: result.id, bundle: getPlayerBundle(req.backendSession!.uid) });
  });

  app.post('/api/player/withdraw', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const body = req.body as { bank?: unknown; accountNumber?: unknown; amount?: unknown } | undefined;
    const bank = typeof body?.bank === 'string' ? body.bank.trim() : '';
    if (!bank || bank.length > 60) {
      res.status(400).json({ ok: false, error: 'Unsupported withdrawal bank.' });
      return;
    }
    const result = submitBackendWithdraw(req.backendSession!.uid, {
      bank,
      accountNumber: typeof body?.accountNumber === 'string' ? body.accountNumber : '',
      amount: Number(body?.amount || 0),
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: result.id, bundle: getPlayerBundle(req.backendSession!.uid) });
  });

  app.post('/api/player/ewallets', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const body = req.body as { bank?: unknown; accountNumber?: unknown; accountName?: unknown } | undefined;
    const bank = typeof body?.bank === 'string' ? body.bank.trim() : '';
    if (!bank || bank.length > 60) {
      res.status(400).json({ ok: false, error: 'Unsupported wallet bank.' });
      return;
    }
    const result = bindBackendEWallet(req.backendSession!.uid, {
      bank,
      accountNumber: typeof body?.accountNumber === 'string' ? body.accountNumber : '',
      accountName: typeof body?.accountName === 'string' ? body.accountName : undefined,
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: result.id, bundle: getPlayerBundle(req.backendSession!.uid) });
  });

  app.delete('/api/player/ewallets/:id', requireBackendSession, (req: RawBodyRequest, res: Response) => {
    const id = String(req.params.id || '').trim();
    deleteBackendEWallet(req.backendSession!.uid, id);
    res.json({ ok: true, bundle: getPlayerBundle(req.backendSession!.uid) });
  });

  // -------------------------------------------------------------------------
  // Admin Isolated Authentication & RBAC Management
  // -------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`adm-status:${ip}`, 60, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many requests.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...getAdminBootstrapStatus() });
  });

  app.post('/api/admin/auth/setup-password', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`adm-setup:${ip}`, 20, 15 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many setup attempts. Please wait a few minutes.',
      });
      return;
    }
    const body = (req.body || {}) as {
      username?: unknown;
      password?: unknown;
      captchaChallengeId?: unknown;
      captchaCode?: unknown;
    };
    const captcha = consumeCaptchaChallenge(body.captchaChallengeId, body.captchaCode);
    if (!captcha.ok) {
      res.status(400).json({
        ok: false,
        refreshCaptcha: Boolean(captcha.expired),
        error: captcha.error,
      });
      return;
    }

    const username = typeof body.username === 'string' ? body.username : 'AdminAgent';
    const password = typeof body.password === 'string' ? body.password : '';
    const result = setupPrimaryAdminPassword(username, password);
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        refreshCaptcha: true,
        error: result.error,
      });
      return;
    }

    const adminToken = signAdminSessionToken(result.admin.uid, result.admin.email, result.admin.role);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      ok: true,
      token: adminToken,
      admin: {
        uid: result.admin.uid,
        email: result.admin.email,
        username: result.admin.username,
        role: result.admin.role,
        active: result.admin.active,
        hasPassword: result.admin.hasPassword,
      },
    });
  });

  app.post('/api/admin/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const now = Date.now();
    pruneLoginFailureStore(now);

    if (!checkRateLimit(`adm-login-ip:${ip}`, 40, 10 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many admin login attempts. Please wait a few minutes.',
      });
      return;
    }

    const body = (req.body || {}) as {
      identifier?: unknown;
      password?: unknown;
      captchaChallengeId?: unknown;
      captchaCode?: unknown;
    };
    const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identifier || !password) {
      res.status(400).json({
        ok: false,
        error: 'Please enter your Admin Username or Email and Password.',
      });
      return;
    }

    const bucketKey = `adm:${ip}:${identifier.toLowerCase()}`;
    const bucket = loginFailureStore.get(bucketKey);
    if (bucket && bucket.lockedUntil > now) {
      const waitMins = Math.max(1, Math.ceil((bucket.lockedUntil - now) / 60_000));
      res.status(429).json({
        ok: false,
        error: `Too many failed login attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    const captcha = consumeCaptchaChallenge(body.captchaChallengeId, body.captchaCode);
    if (!captcha.ok) {
      res.status(400).json({
        ok: false,
        refreshCaptcha: Boolean(captcha.expired),
        error: captcha.error,
      });
      return;
    }

    const authRes = authenticateAdminWithPassword(identifier, password);
    if (!authRes.ok) {
      if (authRes.code === 'SETUP_REQUIRED') {
        res.status(409).json({
          ok: false,
          setupRequired: true,
          refreshCaptcha: true,
          error: authRes.error,
        });
        return;
      }
      if (authRes.code === 'INACTIVE') {
        res.status(403).json({
          ok: false,
          refreshCaptcha: true,
          error: authRes.error,
        });
        return;
      }
      const failures = bucket && bucket.resetAt > now ? bucket.failures + 1 : 1;
      const lockedUntil = failures >= 8 ? now + 15 * 60_000 : 0;
      loginFailureStore.set(bucketKey, {
        failures,
        lockedUntil,
        resetAt: now + 15 * 60_000,
      });
      res.status(401).json({
        ok: false,
        code: authRes.code,
        refreshCaptcha: true,
        error: authRes.error,
      });
      return;
    }

    loginFailureStore.delete(bucketKey);
    const adminToken = signAdminSessionToken(authRes.admin.uid, authRes.admin.email, authRes.admin.role);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      token: adminToken,
      admin: {
        uid: authRes.admin.uid,
        email: authRes.admin.email,
        username: authRes.admin.username,
        role: authRes.admin.role,
        active: authRes.admin.active,
        hasPassword: authRes.admin.hasPassword,
      },
    });
  });

  app.post('/api/admin/auth/change-password', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    if (req.adminAuth?.role !== 'super_admin') {
      res.status(403).json({
        ok: false,
        error: 'Only the Super Admin can change primary admin username and password.',
      });
      return;
    }

    const ip = getClientIp(req);
    const now = Date.now();
    pruneLoginFailureStore(now);
    if (!checkRateLimit(`adm-chpass:${ip}`, 15, 10 * 60_000)) {
      res.status(429).json({
        ok: false,
        error: 'Too many credential update attempts. Please wait a few minutes.',
      });
      return;
    }

    const adminEmail = (req.adminAuth?.email || ADMIN_EMAIL).toLowerCase();
    const bucketKey = `adm-chpass:${ip}:${adminEmail}`;
    const bucket = loginFailureStore.get(bucketKey);
    if (bucket && bucket.lockedUntil > now) {
      const waitMins = Math.max(1, Math.ceil((bucket.lockedUntil - now) / 60_000));
      res.status(429).json({
        ok: false,
        error: `Too many incorrect current password attempts. Try again in ${waitMins} minute(s).`,
      });
      return;
    }

    const body = (req.body || {}) as {
      currentPassword?: unknown;
      newPassword?: unknown;
      username?: unknown;
    };
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    const username = typeof body.username === 'string' ? body.username : undefined;

    const result = changeAdminPassword(adminEmail, currentPassword, newPassword, username);
    if (!result.ok) {
      if (result.status === 401) {
        const failures = bucket && bucket.resetAt > now ? bucket.failures + 1 : 1;
        const lockedUntil = failures >= 8 ? now + 15 * 60_000 : 0;
        loginFailureStore.set(bucketKey, {
          failures,
          lockedUntil,
          resetAt: now + 15 * 60_000,
        });
      }
      res.status(result.status || 400).json({ ok: false, error: result.error });
      return;
    }

    loginFailureStore.delete(bucketKey);
    const refreshedToken = signAdminSessionToken(
      result.admin.uid,
      result.admin.email,
      result.admin.role
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      token: refreshedToken,
      admin: {
        uid: result.admin.uid,
        email: result.admin.email,
        username: result.admin.username,
        role: result.admin.role,
        active: result.admin.active,
        hasPassword: result.admin.hasPassword,
      },
    });
  });

  app.post('/api/admin/auth/session', async (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as { idToken?: unknown };
    const token =
      extractBearerToken(req) || (typeof body.idToken === 'string' ? body.idToken.trim() : '');
    if (!token || token.startsWith('amk1.')) {
      res.status(401).json({ ok: false, error: 'Verified administrator credentials required.' });
      return;
    }
    if (!adminApp) {
      res.status(503).json({ ok: false, error: 'Firebase Admin verification unavailable.' });
      return;
    }
    try {
      const resolved = await resolveVerifiedAdminFromFirebaseToken(token);
      if (!resolved || !resolved.authorized) {
        res.status(403).json({
          ok: false,
          error: 'Access Denied: Your account does not have authorized Administrator privileges.',
        });
        return;
      }
      const adminToken = signAdminSessionToken(
        resolved.authorized.uid,
        resolved.authorized.email,
        resolved.authorized.role
      );
      const record = getAuthorizedAdminRecord(resolved.authorized.email, resolved.authorized.uid);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        token: adminToken,
        admin: {
          ...resolved.authorized,
          username: record?.username || 'AdminAgent',
          hasPassword: record?.hasPassword ?? false,
        },
      });
    } catch {
      res.status(401).json({ ok: false, error: 'Invalid or expired authentication token.' });
    }
  });

  app.post('/api/admin/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const verified = verifyAdminSessionToken(token);
    if (verified) {
      revokedAdminTokenIds.set(verified.jti, verified.exp);
      if (revokedAdminTokenIds.size > 5000) {
        const now = Date.now();
        for (const [k, exp] of revokedAdminTokenIds.entries()) {
          if (exp <= now) revokedAdminTokenIds.delete(k);
        }
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/auth/me', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const record = getAuthorizedAdminRecord(req.adminAuth?.email, req.adminAuth?.uid);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      admin: {
        ...req.adminAuth,
        username: record?.username || 'AdminAgent',
        hasPassword: record?.hasPassword ?? false,
      },
    });
  });

  app.get('/api/admin/admins', requireVerifiedAdmin, (_req: RawBodyRequest, res: Response) => {
    res.json({ ok: true, admins: listAdminAccounts() });
  });

  app.post('/api/admin/admins', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as { email?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const result = upsertAdminAccount({
      email,
      addedBy: req.adminAuth?.email || ADMIN_EMAIL,
      role: 'admin',
    });
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({ ok: true, admin: result.admin, admins: listAdminAccounts() });
  });

  app.delete('/api/admin/admins/:email', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    const result = removeAdminAccount(email);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, admins: listAdminAccounts() });
  });

  app.post('/api/admin/backend/catalog-sync', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as {
      providerId?: unknown;
      providerEnabled?: unknown;
      gameId?: unknown;
      gameCode?: unknown;
      active?: unknown;
    };
    if (typeof body.providerId === 'string' && typeof body.providerEnabled === 'boolean') {
      setCatalogOverride(`provider:${body.providerId.trim()}`, body.providerEnabled);
    }
    if (typeof body.active === 'boolean') {
      if (typeof body.gameCode === 'string' && body.gameCode.trim()) {
        setCatalogOverride(`game:${body.gameCode.trim()}`, body.active);
      }
      if (typeof body.gameId === 'string' && body.gameId.trim()) {
        setCatalogOverride(`game:${body.gameId.trim()}`, body.active);
      }
    }
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Dynamic Payment Companies & Gateway Accounts (Live Shared Store)
  // -------------------------------------------------------------------------
  app.get('/api/payment-config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...getPublicPaymentConfig() });
  });

  app.post('/api/admin/payment-companies', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const source = body.source === 'firestore' ? 'firestore' : 'backend';
    const result = upsertBackendPaymentCompany(
      {
        id: typeof body.id === 'string' ? body.id : undefined,
        name: typeof body.name === 'string' ? body.name : '',
        code: typeof body.code === 'string' ? body.code : undefined,
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : undefined,
        accentColor: typeof body.accentColor === 'string' ? body.accentColor : undefined,
        categoryType:
          body.categoryType === 'Bank Transfer' || body.categoryType === 'Crypto / Other'
            ? body.categoryType
            : 'Mobile Wallet',
        supportsPersonal: body.supportsPersonal !== false,
        supportsAgent: body.supportsAgent !== false,
        sortOrder: typeof body.sortOrder === 'number' ? body.sortOrder : undefined,
        active: body.active !== false,
        instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      },
      source
    );
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, company: result.company, ...getPublicPaymentConfig() });
  });

  app.delete('/api/admin/payment-companies/:id', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const id = decodeURIComponent(String(req.params.id || '')).trim();
    const source = req.query.source === 'firestore' ? 'firestore' : 'backend';
    deleteBackendPaymentCompany(id, source);
    res.json({ ok: true, ...getPublicPaymentConfig() });
  });

  app.post('/api/admin/payment-banks', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const source = body.source === 'firestore' ? 'firestore' : 'backend';
    const result = upsertBackendPaymentBank(
      {
        id: typeof body.id === 'string' ? body.id : undefined,
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        bankName: typeof body.bankName === 'string' ? body.bankName : '',
        category: body.category === 'Withdrawal' ? 'Withdrawal' : 'Deposit',
        channelType: body.channelType === 'Agent' ? 'Agent' : 'Personal',
        accountName: typeof body.accountName === 'string' ? body.accountName : '',
        accountNumber: typeof body.accountNumber === 'string' ? body.accountNumber : '',
        logoUrl: typeof body.logoUrl === 'string' ? body.logoUrl : undefined,
        instructions: typeof body.instructions === 'string' ? body.instructions : undefined,
        active: body.active !== false,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      },
      source
    );
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, bank: result.bank, ...getPublicPaymentConfig() });
  });

  app.delete('/api/admin/payment-banks/:id', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const id = decodeURIComponent(String(req.params.id || '')).trim();
    const source = req.query.source === 'firestore' ? 'firestore' : 'backend';
    deleteBackendPaymentBank(id, source);
    res.json({ ok: true, ...getPublicPaymentConfig() });
  });

  app.post('/api/admin/payment-config/sync', requireVerifiedAdmin, (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as {
      mode?: unknown;
      companies?: Array<Record<string, unknown>>;
      banks?: Array<Record<string, unknown>>;
    };
    const mode = body.mode === 'mark_synced' ? 'mark_synced' : 'replace_from_firestore';
    const config = syncPaymentConfigFromFirestore({
      mode,
      companies: Array.isArray(body.companies) ? body.companies : undefined,
      banks: Array.isArray(body.banks) ? body.banks : undefined,
    });
    res.json({ ok: true, ...config });
  });

  // -------------------------------------------------------------------------
  // Admin Backend SQLite User & Transaction Management
  // -------------------------------------------------------------------------
  app.get('/api/admin/backend/overview', requireVerifiedAdmin, (_req: RawBodyRequest, res: Response) => {
    res.json({ ok: true, ...getAdminBackendOverview() });
  });

  app.post(
    '/api/admin/backend/transactions/:id/process',
    requireVerifiedAdmin,
    (req: RawBodyRequest, res: Response) => {
      const txId = String(req.params.id || '').trim();
      const body = req.body as { action?: unknown; remark?: unknown } | undefined;
      const action = body?.action === 'Completed' || body?.action === 'Rejected' ? body.action : null;
      if (!action) {
        res.status(400).json({ ok: false, error: 'Invalid transaction action.' });
        return;
      }
      const result = processBackendTransaction(
        txId,
        action,
        typeof body?.remark === 'string' ? body.remark : '',
        {
          uid: req.adminAuth?.uid || req.firebaseUser?.uid || 'admin',
          email: req.adminAuth?.email || req.firebaseUser?.email || ADMIN_EMAIL,
        }
      );
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, balanceAfter: result.balanceAfter });
    }
  );

  app.post(
    '/api/admin/backend/users/:uid/adjust',
    requireVerifiedAdmin,
    (req: RawBodyRequest, res: Response) => {
      const uid = String(req.params.uid || '').trim();
      const body = req.body as { action?: unknown; amount?: unknown; remark?: unknown } | undefined;
      const action = body?.action === 'Deposit' || body?.action === 'Withdraw' ? body.action : null;
      if (!action) {
        res.status(400).json({ ok: false, error: 'Invalid banking action.' });
        return;
      }
      const result = adjustBackendUserBalance(
        uid,
        action,
        Number(body?.amount || 0),
        typeof body?.remark === 'string' ? body.remark : '',
        {
          uid: req.adminAuth?.uid || req.firebaseUser?.uid || 'admin',
          email: req.adminAuth?.email || req.firebaseUser?.email || ADMIN_EMAIL,
        }
      );
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, beforeBalance: result.beforeBalance, afterBalance: result.afterBalance });
    }
  );

  app.patch(
    '/api/admin/backend/users/:uid/control',
    requireVerifiedAdmin,
    (req: RawBodyRequest, res: Response) => {
      const uid = String(req.params.uid || '').trim();
      const body = req.body as {
        status?: unknown;
        creditRef?: unknown;
        exposureLimit?: unknown;
        commission?: unknown;
      } | undefined;
      const status =
        body?.status === 'Active' || body?.status === 'Suspended' || body?.status === 'Locked'
          ? body.status
          : undefined;
      const result = updateBackendUserControl(uid, {
        status,
        creditRef: typeof body?.creditRef === 'number' ? body.creditRef : undefined,
        exposureLimit: typeof body?.exposureLimit === 'number' ? body.exposureLimit : undefined,
        commission: typeof body?.commission === 'number' ? body.commission : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, user: result.user });
    }
  );

  // -------------------------------------------------------------------------
  // AG Game Open Platform V5.0.0 — Outbound Integration & Status Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/ag/status', requireVerifiedAdmin, (_req: Request, res: Response) => {
    const status = getAgCredentialsStatus();
    res.json({
      ok: true,
      providerId: 'ag-open-platform',
      providerName: 'AG Open Platform',
      allSecretsConfigured: status.configured,
      requiredMissing: status.requiredMissing,
      envKeys: status.envKeys,
      currencyCode: status.currencyCode,
      walletMode: status.walletMode,
    });
  });

  app.post('/api/ag/test', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const status = getAgCredentialsStatus();
    if (!status.configured) {
      res.status(422).json({
        ok: false,
        status: 'Not Configured',
        errorCode: 'ENV_CREDENTIALS_MISSING',
        httpStatus: 422,
        endpoint: '/game/v5/merchant/info',
        latencyMs: 0,
        message: `Not Configured: missing AG environment variables (${status.requiredMissing.join(', ')}).`,
      });
      return;
    }

    const result = await callAgPlatformApi('/game/v5/merchant/info', {}, req.adminAuth?.uid || req.firebaseUser?.uid || '');
    if (!result.ok) {
      res.status(result.httpStatus >= 400 ? result.httpStatus : 502).json({
        ok: false,
        status: result.code === 'CREDENTIALS_MISSING' ? 'Not Configured' : 'Disconnected',
        errorCode: result.code,
        httpStatus: result.httpStatus,
        endpoint: result.endpoint,
        latencyMs: result.latencyMs,
        message: `AG Platform V5 probe failed [${result.code}]: ${result.msg}`,
      });
      return;
    }

    res.json({
      ok: true,
      status: 'Connected',
      httpStatus: result.httpStatus,
      endpoint: result.endpoint,
      latencyMs: result.latencyMs,
      data: result.data,
      message: `Connected: AG Open Platform V5 /game/v5/merchant/info verified (${result.latencyMs}ms).`,
    });
  });

  app.post('/api/ag/launch', requirePlayerAuth, async (req: RawBodyRequest, res: Response) => {
    const player = req.playerAuth!;
    const body = req.body as {
      gameId?: unknown;
      gameCode?: unknown;
      gameTitle?: unknown;
      category?: unknown;
      language?: unknown;
      enabled?: unknown;
      active?: unknown;
      playerBalance?: unknown;
      providerId?: unknown;
    } | undefined;

    const gameId = typeof body?.gameId === 'string' ? body.gameId.trim() : '';
    const gameCode = typeof body?.gameCode === 'string' ? body.gameCode.trim() : '';
    const gameTitle = typeof body?.gameTitle === 'string' ? body.gameTitle.trim() : gameCode;
    const category = typeof body?.category === 'string' ? body.category.trim() : 'Slot Games';
    const providerId = typeof body?.providerId === 'string' ? body.providerId.trim() : 'ag-open-platform';

    if (providerId !== 'ag-open-platform') {
      res.status(400).json({
        ok: false,
        launchBlocked: true,
        errorCode: 'UNKNOWN_PROVIDER',
        reason: 'Only official AG Open Platform games are supported.',
      });
      return;
    }

    const serverProviderEnabled = isCatalogItemActive(`provider:${providerId}`);
    if (body?.enabled === false || !serverProviderEnabled) {
      res.status(403).json({
        ok: false,
        launchBlocked: true,
        errorCode: 'PROVIDER_DISABLED',
        reason: 'AG Open Platform is currently disabled by Admin.',
      });
      return;
    }

    const serverGameActive =
      isCatalogItemActive(`game:${gameCode}`) &&
      (!gameId || isCatalogItemActive(`game:${gameId}`));
    if (body?.active === false || !serverGameActive) {
      res.status(403).json({
        ok: false,
        launchBlocked: true,
        errorCode: 'GAME_DELISTED',
        reason: `${gameTitle || gameCode} is currently disabled or marked as Delisted (下架) by Admin.`,
      });
      return;
    }

    if (!gameCode) {
      res.status(400).json({
        ok: false,
        launchBlocked: true,
        errorCode: 'MISSING_GAME_CODE',
        reason: 'Missing official AG Game ID (gameCode).',
      });
      return;
    }

    // Ensure player exists in SQLite Single Wallet ledger (handles both backend and Firebase players)
    if (player.source === 'firebase') {
      ensureSqliteShadowUser({
        uid: player.uid,
        username: player.username,
        email: req.firebaseUser?.email || '',
        balance: typeof body?.playerBalance === 'number' ? body.playerBalance : 0,
      });
    }

    const agStatus = getAgCredentialsStatus();
    if (!agStatus.configured) {
      const reason = `Missing AG backend credentials (${agStatus.requiredMissing.join(', ')}). Configure them in server environment variables to launch real-money games.`;
      recordAgGameSession({
        uid: player.uid,
        username: player.username,
        gameId: gameId || gameCode,
        gameTitle: gameTitle || gameCode,
        gameCode,
        providerId: 'ag-open-platform',
        providerName: 'AG Open Platform',
        category,
        launchStatus: 'Blocked - Missing API/License',
        reason,
      });
      res.status(422).json({
        ok: false,
        launchBlocked: true,
        errorCode: 'CREDENTIALS_MISSING',
        missingKeys: agStatus.requiredMissing,
        reason,
      });
      return;
    }

    const cfg = getAgEnvConfig();
    const rawLang = typeof body?.language === 'string' ? body.language.toLowerCase() : 'en';
    const agLang = rawLang.startsWith('bn') || rawLang.includes('bangla') ? 'bn' : rawLang.startsWith('zh') ? 'zh' : 'en';
    const ua = String(req.headers['user-agent'] || '');
    const terminalType = /mobile|android|iphone|ipad/i.test(ua) ? 'PHONE' : 'PC';
    const appOrigin = (process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`).replace(/\/+$/, '');
    const returnUrl = `${appOrigin}/exitGame`;
    const ipAddress = getClientIp(req);

    const launchRes = await callAgPlatformApi<{ gameUrl?: string; url?: string; expireTime?: number }>(
      '/game/v5/game/url',
      {
        gameCode,
        playerId: player.uid,
        currencyCode: cfg.currencyCode,
        language: agLang,
        terminalType,
        returnUrl,
        ipAddress,
        nickName: player.username,
      },
      player.uid
    );

    const gameUrl = launchRes.data?.gameUrl || launchRes.data?.url || '';
    if (!launchRes.ok || !gameUrl) {
      const reason = `AG Launch failed [${launchRes.code}]: ${launchRes.msg}`;
      recordAgGameSession({
        uid: player.uid,
        username: player.username,
        gameId: gameId || gameCode,
        gameTitle: gameTitle || gameCode,
        gameCode,
        providerId: 'ag-open-platform',
        providerName: 'AG Open Platform',
        category,
        launchStatus: 'Error',
        reason,
      });
      res.status(launchRes.httpStatus >= 400 ? launchRes.httpStatus : 502).json({
        ok: false,
        launchBlocked: true,
        errorCode: launchRes.code,
        reason,
      });
      return;
    }

    recordAgGameSession({
      uid: player.uid,
      username: player.username,
      gameId: gameId || gameCode,
      gameTitle: gameTitle || gameCode,
      gameCode,
      providerId: 'ag-open-platform',
      providerName: 'AG Open Platform',
      category,
      launchStatus: 'Authorized',
      reason: `Official AG V5 launch URL issued (${terminalType}, ${cfg.currencyCode}).`,
      gameUrl,
    });

    res.json({
      ok: true,
      launchBlocked: false,
      gameUrl,
      expireTime: launchRes.data?.expireTime,
      reqTraceId: launchRes.reqTraceId,
      currencyCode: cfg.currencyCode,
      terminalType,
      message: `Official AG V5 game session ready for ${gameTitle}.`,
    });
  });

  // Admin AG V5 Platform & Management Endpoints (3.1 - 3.7)
  app.post('/api/ag/providers', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const result = await callAgPlatformApi('/game/v5/providers', {}, req.adminAuth?.uid || req.firebaseUser?.uid || '');
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/categories', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const cfg = getAgEnvConfig();
    const body = (req.body || {}) as { currencyCode?: string; lang?: string };
    const result = await callAgPlatformApi(
      '/game/v5/categories',
      { currencyCode: body.currencyCode || cfg.currencyCode, lang: body.lang || 'en' },
      req.adminAuth?.uid || req.firebaseUser?.uid || ''
    );
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/games', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const cfg = getAgEnvConfig();
    const body = (req.body || {}) as { categoryCode?: string; currencyCode?: string; lang?: string; pageIndex?: number };
    const result = await callAgPlatformApi(
      '/game/v5/games',
      {
        categoryCode: body.categoryCode || 'AG_HOT_PG',
        currencyCode: body.currencyCode || cfg.currencyCode,
        lang: body.lang || 'en',
        pageIndex: Number(body.pageIndex || 1),
      },
      req.adminAuth?.uid || req.firebaseUser?.uid || ''
    );
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/player/force-logout', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as { playerId?: string };
    const result = await callAgPlatformApi(
      '/game/v5/player/force/logout',
      { playerId: String(body.playerId || '').trim() },
      req.adminAuth?.uid || req.firebaseUser?.uid || ''
    );
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/merchant/info', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const result = await callAgPlatformApi('/game/v5/merchant/info', {}, req.adminAuth?.uid || req.firebaseUser?.uid || '');
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/records', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const body = (req.body || {}) as {
      pageNum?: number;
      pageSize?: number;
      startTime?: number;
      endTime?: number;
      sort?: 'ASC' | 'DESC';
    };
    const endTime = Number(body.endTime || Date.now());
    const startTime = Number(body.startTime || endTime - 3600_000);
    const result = await callAgPlatformApi(
      '/game/v5/game/record',
      {
        pageNum: Number(body.pageNum || 1),
        pageSize: Number(body.pageSize || 50),
        reqData: {
          startTime,
          endTime,
          sort: body.sort === 'ASC' ? 'ASC' : 'DESC',
        },
      },
      req.adminAuth?.uid || req.firebaseUser?.uid || ''
    );
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/cash/:op', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const opMap: Record<string, string> = {
      deposit: '/game/v5/cash/deposit',
      withdraw: '/game/v5/cash/withdraw',
      balance: '/game/v5/cash/balance',
      transaction: '/game/v5/cash/transaction',
      'force-withdraw-all': '/game/v5/cash/force/withdraw/all',
    };
    const endpoint = opMap[String(req.params.op || '').trim()];
    if (!endpoint) {
      res.status(404).json({ ok: false, error: 'Unsupported AG Transfer Wallet operation.' });
      return;
    }
    const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = await callAgPlatformApi(endpoint, payload, req.adminAuth?.uid || req.firebaseUser?.uid || '');
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  app.post('/api/ag/rtp/:op', requireVerifiedAdmin, async (req: RawBodyRequest, res: Response) => {
    const opMap: Record<string, string> = {
      'set-sub-merchant': '/game/v5/set/sub/merchant/rtp',
      'set-player': '/game/v5/set/player/rtp',
      effective: '/game/v5/rtp/effective',
      history: '/game/v5/rtp/change/history',
      'batch-set-player': '/game/v5/batch/set/player/rtp',
    };
    const endpoint = opMap[String(req.params.op || '').trim()];
    if (!endpoint) {
      res.status(404).json({ ok: false, error: 'Unsupported AG RTP operation.' });
      return;
    }
    const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const result = await callAgPlatformApi(endpoint, payload, req.adminAuth?.uid || req.firebaseUser?.uid || '');
    res.status(result.ok ? 200 : result.httpStatus).json(result);
  });

  // -------------------------------------------------------------------------
  // AG Game Open Platform V5.0.0 — Inbound Merchant Single Wallet Callbacks
  // -------------------------------------------------------------------------
  const handleAgWalletBalance = (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody ?? '';
    const auth = verifyInboundAgHeaders(req.headers, rawBody);
    if (!auth.ok) {
      recordAgApiLog({
        direction: 'INBOUND',
        endpoint: req.path,
        httpStatus: auth.httpStatus,
        code: auth.code,
        message: auth.msg,
      });
      res.status(auth.httpStatus).json({ success: false, code: auth.code, msg: auth.msg, data: null });
      return;
    }

    const body = (req.body || {}) as { reqTraceId?: unknown; playerId?: unknown; currencyCode?: unknown };
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    if (!playerId) {
      res.status(400).json({ success: false, code: 'G20001', msg: 'playerId cannot be empty', data: null });
      return;
    }

    const result = agGetBalance(playerId);
    recordAgApiLog({
      direction: 'INBOUND',
      endpoint: req.path,
      reqTraceId: typeof body.reqTraceId === 'string' ? body.reqTraceId : '',
      httpStatus: result.ok ? 200 : 404,
      code: result.code,
      message: result.msg,
      actorUid: playerId,
    });
    res.status(result.ok ? 200 : 404).json({
      success: result.ok,
      code: result.code,
      msg: result.msg,
      data: result.ok ? result.data : null,
    });
  };

  const handleAgPlayerInfo = (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody ?? '';
    const auth = verifyInboundAgHeaders(req.headers, rawBody);
    if (!auth.ok) {
      res.status(auth.httpStatus).json({ success: false, code: auth.code, msg: auth.msg, data: null });
      return;
    }
    const body = (req.body || {}) as { reqTraceId?: unknown; playerId?: unknown };
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    if (!playerId) {
      res.status(400).json({ success: false, code: 'G20001', msg: 'playerId cannot be empty', data: null });
      return;
    }
    const result = agGetPlayerInfo(playerId);
    recordAgApiLog({
      direction: 'INBOUND',
      endpoint: req.path,
      reqTraceId: typeof body.reqTraceId === 'string' ? body.reqTraceId : '',
      httpStatus: result.ok ? 200 : 404,
      code: result.code,
      message: result.msg,
      actorUid: playerId,
    });
    res.status(result.ok ? 200 : 404).json({
      success: result.ok,
      code: result.code,
      msg: result.msg,
      data: result.ok ? result.data : null,
    });
  };

  const handleAgWalletBet = (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody ?? '';
    const auth = verifyInboundAgHeaders(req.headers, rawBody);
    if (!auth.ok) {
      res.status(auth.httpStatus).json({ success: false, code: auth.code, msg: auth.msg, data: null });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const currencyCode = typeof body.currencyCode === 'string' ? body.currencyCode.trim() : 'BD_BDT';
    const gameCode = typeof body.gameCode === 'string' ? body.gameCode.trim() : '';
    const roundId = typeof body.roundId === 'string' ? body.roundId.trim() : '';
    const betId = typeof body.betId === 'string' ? body.betId.trim() : '';
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const betAmount = Number(body.betAmount);

    if (!playerId || !transactionId || !betId || !Number.isFinite(betAmount)) {
      res.status(400).json({ success: false, code: 'C10002', msg: 'Invalid Request Parameters', data: null });
      return;
    }

    const result = agProcessBet({
      playerId,
      currencyCode,
      gameCode,
      roundId,
      betId,
      betAmount,
      transactionId,
      rawPayload: rawBody || '{}',
    });

    recordAgApiLog({
      direction: 'INBOUND',
      endpoint: req.path,
      reqTraceId: typeof body.reqTraceId === 'string' ? body.reqTraceId : '',
      httpStatus: result.ok ? 200 : 400,
      code: result.code,
      message: result.msg,
      actorUid: playerId,
    });
    res.status(200).json({
      success: result.ok,
      code: result.code,
      msg: result.msg,
      data: result.ok ? result.data : null,
    });
  };

  const handleAgWalletWin = (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody ?? '';
    const auth = verifyInboundAgHeaders(req.headers, rawBody);
    if (!auth.ok) {
      res.status(auth.httpStatus).json({ success: false, code: auth.code, msg: auth.msg, data: null });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const currencyCode = typeof body.currencyCode === 'string' ? body.currencyCode.trim() : 'BD_BDT';
    const gameCode = typeof body.gameCode === 'string' ? body.gameCode.trim() : '';
    const roundId = typeof body.roundId === 'string' ? body.roundId.trim() : '';
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const betId = typeof body.betId === 'string' ? body.betId.trim() : '';
    const betAmount = Number(body.betAmount || 0);
    const winAmount = Number(body.winAmount);
    const type = body.type === 'bet_win' ? 'bet_win' : 'win';

    if (!playerId || !transactionId || !Number.isFinite(winAmount)) {
      res.status(400).json({ success: false, code: 'C10002', msg: 'Invalid Request Parameters', data: null });
      return;
    }

    const result = agProcessWin({
      playerId,
      currencyCode,
      gameCode,
      roundId,
      transactionId,
      betId,
      betAmount,
      winAmount,
      type,
      rawPayload: rawBody || '{}',
    });

    recordAgApiLog({
      direction: 'INBOUND',
      endpoint: req.path,
      reqTraceId: typeof body.reqTraceId === 'string' ? body.reqTraceId : '',
      httpStatus: 200,
      code: result.code,
      message: result.msg,
      actorUid: playerId,
    });
    res.status(200).json({
      success: result.ok,
      code: result.code,
      msg: result.msg,
      data: result.ok ? result.data : null,
    });
  };

  const handleAgWalletCancel = (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody ?? '';
    const auth = verifyInboundAgHeaders(req.headers, rawBody);
    if (!auth.ok) {
      res.status(auth.httpStatus).json({ success: false, code: auth.code, msg: auth.msg, data: null });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const currencyCode = typeof body.currencyCode === 'string' ? body.currencyCode.trim() : 'BD_BDT';
    const gameCode = typeof body.gameCode === 'string' ? body.gameCode.trim() : '';
    const betId = typeof body.betId === 'string' ? body.betId.trim() : '';
    const merchantBetId = typeof body.merchantBetId === 'string' ? body.merchantBetId.trim() : '';
    const betAmount = Number(body.betAmount || 0);
    const cancelType = body.cancelType === 'WIN' ? 'WIN' : body.cancelType === 'BET' ? 'BET' : null;
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';

    if (!playerId || !transactionId || !cancelType) {
      res.status(400).json({ success: false, code: 'C10002', msg: 'Invalid Request Parameters', data: null });
      return;
    }

    const result = agProcessCancel({
      playerId,
      currencyCode,
      gameCode,
      betId,
      merchantBetId,
      betAmount,
      cancelType,
      transactionId,
      rawPayload: rawBody || '{}',
    });

    recordAgApiLog({
      direction: 'INBOUND',
      endpoint: req.path,
      reqTraceId: typeof body.reqTraceId === 'string' ? body.reqTraceId : '',
      httpStatus: 200,
      code: result.code,
      message: result.msg,
      actorUid: playerId,
    });
    res.status(200).json({
      success: result.ok,
      code: result.code,
      msg: result.msg,
      data: result.ok ? result.data : null,
    });
  };

  app.post('/wallet/balance', handleAgWalletBalance);
  app.post('/api/ag/callback/wallet/balance', handleAgWalletBalance);
  app.post('/player/info', handleAgPlayerInfo);
  app.post('/api/ag/callback/player/info', handleAgPlayerInfo);
  app.post('/wallet/bet', handleAgWalletBet);
  app.post('/api/ag/callback/wallet/bet', handleAgWalletBet);
  app.post('/wallet/win', handleAgWalletWin);
  app.post('/api/ag/callback/wallet/win', handleAgWalletWin);
  app.post('/wallet/cancel', handleAgWalletCancel);
  app.post('/api/ag/callback/wallet/cancel', handleAgWalletCancel);

  // AG Return URL Exit Page (Section 3.5.3 / 3.5.4)
  app.get('/exitGame', (_req: Request, res: Response) => {
    res
      .status(200)
      .set('Content-Type', 'text/html; charset=utf-8')
      .end(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Returning to AMK40</title></head>
<body style="background:#041517;color:#14e2b8;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0">
  <p>Returning to AMK40 lobby...</p>
  <script>
    try {
      if (window.parent && typeof window.parent.exitGame === 'function') {
        window.parent.exitGame();
      } else if (window.top && typeof window.top.exitGame === 'function') {
        window.top.exitGame();
      } else {
        window.location.href = '/';
      }
    } catch (e) {
      window.location.href = '/';
    }
  </script>
</body>
</html>`);
  });

  const isAdminRoutePath = (reqPath: string) =>
    reqPath === '/admin' || reqPath.startsWith('/admin/') || reqPath === '/admin.html';

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'custom',
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (isAdminRoutePath(req.path)) {
        try {
          const adminHtmlPath = path.resolve(__dirname, 'admin.html');
          let html = fs.readFileSync(adminHtmlPath, 'utf8');
          html = await vite.transformIndexHtml(req.originalUrl, html);
          res
            .status(200)
            .set({
              'Content-Type': 'text/html',
              'Cache-Control': 'no-store',
              'X-Robots-Tag': 'noindex, nofollow',
            })
            .end(html);
        } catch (err) {
          vite.ssrFixStacktrace(err as Error);
          next(err);
        }
        return;
      }
      next();
    });

    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'API endpoint not found' });
        return;
      }
      try {
        const htmlFile = isAdminRoutePath(req.path) ? 'admin.html' : 'index.html';
        const entryPath = path.resolve(__dirname, htmlFile);
        let html = fs.readFileSync(entryPath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'Not found' });
        return;
      }
      if (isAdminRoutePath(req.path)) {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.sendFile(path.join(distDir, 'admin.html'));
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.AMK40_SKIP_AUTOSTART !== '1') {
  void startServer();
}
