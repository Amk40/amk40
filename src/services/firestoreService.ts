import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  INITIAL_GAME_CATEGORIES,
  INITIAL_GAME_PROVIDERS,
} from '../data/gamingIntegrationData';
import {
  INITIAL_AUTO_DEPOSIT,
  INITIAL_BANKS,
  INITIAL_INVESTMENT_PLANS,
  INITIAL_NOTICES,
  INITIAL_PAYMENT_COMPANIES,
  INITIAL_PRODUCTS,
  INITIAL_UNIFIED_SITE_CONFIG,
  PROMO_BANNERS,
} from '../data/siteData';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  type AdminAccountInfo,
  adminDeleteBackendPaymentBank,
  adminDeleteBackendPaymentCompany,
  adminUpsertBackendPaymentBank,
  adminUpsertBackendPaymentCompany,
  exchangeFirebaseForAdminSession,
  getAdminSessionToken,
  getBackendToken,
  loginAdminWithPasswordBackend,
  syncBackendCatalogState,
  syncPaymentCatalogToBackend,
} from './backendAuthService';
import {
  AdminBankAccount,
  AgentProfile,
  ApiErrorLogEntry,
  AuditAction,
  AuditLogEntry,
  AutoDepositSettings,
  BackendProviderEnvStatus,
  BankMethod,
  BetHistoryEntry,
  DepositRecord,
  EWallet,
  GameCategoryConfig,
  GameItem,
  GameProviderConfig,
  GameSessionRecord,
  InvestmentPlan,
  NoticeItem,
  PaymentChannelType,
  PaymentCompanyConfig,
  PromoBanner,
  RecentlyPlayedEntry,
  StatementEntry,
  TurnoverRecord,
  UnifiedSiteConfig,
  UserInvestment,
  UserProfile,
} from '../types';

export function isSafeHttpUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // Reject invalid or relative/script URLs
  }
  return '';
}

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `${fallbackPrefix}-${Date.now()}`;
}

function clip(val: string | undefined | null, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function verifyAdminAccess(firebaseUser: FirebaseUser | null): Promise<boolean> {
  if (!firebaseUser) return false;
  try {
    const idToken = await firebaseUser.getIdToken();
    const sessionRes = await exchangeFirebaseForAdminSession(idToken);
    if (!sessionRes.ok) {
      return false;
    }
  } catch {
    return false;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    if (snap.exists()) return true;
  } catch {
    // Non-admins receive permission-denied on admins/{uid}; fall through to verified bootstrap email check
  }
  return Boolean(
    firebaseUser.emailVerified &&
      (firebaseUser.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

let adminSeedPromise: Promise<void> | null = null;

export async function ensureAdminAndSeed(firebaseUser: FirebaseUser): Promise<void> {
  if (adminSeedPromise) {
    return adminSeedPromise;
  }
  adminSeedPromise = (async () => {
    const adminRef = doc(db, 'admins', firebaseUser.uid);
    const adminSnap = await getDoc(adminRef);
    let adminUsername = clip(firebaseUser.displayName || 'AdminAgent', 60);

  if (!adminSnap.exists()) {
    try {
      await setDoc(adminRef, {
        uid: firebaseUser.uid,
        email: clip(firebaseUser.email, 120),
        username: adminUsername,
        firstName: clip(firebaseUser.displayName?.split(' ')[0] || 'Asad', 60),
        lastName: clip(firebaseUser.displayName?.split(' ').slice(1).join(' ') || 'Admin', 60),
        primaryNumber: '01776338279',
        timeZone: 'Asia/Dhaka',
        mainBalance: 50000,
        referralCode: 'XKAD8',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${firebaseUser.uid}`);
    }
  } else {
    adminUsername = clip(String(adminSnap.data()?.username || adminUsername), 60);
  }

  // Register Admin aliases in accountLookup so Admin can log in via Username + Password
  if (firebaseUser.email) {
    const emailLower = firebaseUser.email.toLowerCase();
    const emailLocal = emailLower.split('@')[0] || '';
    const aliases = Array.from(
      new Set([adminUsername, 'AdminAgent', 'admin', emailLocal].filter((v) => v && v.length >= 2))
    );
    for (const alias of aliases) {
      try {
        const unameLookupId = await getUsernameLookupId(alias);
        const lookupRef = doc(db, 'accountLookup', unameLookupId);
        const lookupSnap = await getDoc(lookupRef);
        if (!lookupSnap.exists()) {
          await setDoc(lookupRef, {
            id: unameLookupId,
            uid: firebaseUser.uid,
            authEmail: clip(emailLower, 120),
            hasRealEmail: true,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal if alias already claimed
      }
    }
    try {
      const emailLookupId = await getEmailLookupId(emailLower);
      const emailRef = doc(db, 'accountLookup', emailLookupId);
      const emailSnap = await getDoc(emailRef);
      if (!emailSnap.exists()) {
        await setDoc(emailRef, {
          id: emailLookupId,
          uid: firebaseUser.uid,
          authEmail: clip(emailLower, 120),
          hasRealEmail: true,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal
    }
  }

  const siteRef = doc(db, 'config', 'site');
  const siteSnap = await getDoc(siteRef);
  if (!siteSnap.exists()) {
    const batch = writeBatch(db);
    batch.set(siteRef, {
      ...INITIAL_UNIFIED_SITE_CONFIG,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'config', 'autoDeposit'), {
      ...INITIAL_AUTO_DEPOSIT,
      updatedAt: serverTimestamp(),
    });
    PROMO_BANNERS.forEach((b) => {
      const id = sanitizeId(b.id, 'bnr');
      batch.set(doc(db, 'banners', id), {
        id,
        kicker: clip(b.kicker, 80),
        headline: clip(b.headline, 120),
        subline: clip(b.subline, 200),
        badge: clip(b.badge, 40),
        theme: b.theme,
        imageUrl: isSafeHttpUrl(b.imageUrl),
        category: clip(b.category || 'Promotional', 50),
        active: Boolean(b.active),
        updatedAt: serverTimestamp(),
      });
    });
    INITIAL_NOTICES.forEach((n) => {
      const id = sanitizeId(n.id, 'ntc');
      batch.set(doc(db, 'notices', id), {
        id,
        title: clip(n.title, 120),
        message: clip(n.message, 500),
        messageBn: clip(n.messageBn, 500),
        level: n.level,
        active: Boolean(n.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    INITIAL_INVESTMENT_PLANS.forEach((plan) => {
      const id = sanitizeId(plan.id, 'pln');
      batch.set(doc(db, 'investmentPlans', id), {
        id,
        name: clip(plan.name, 100),
        description: clip(plan.description || '', 500),
        minAmount: Number(plan.minAmount),
        maxAmount: Number(plan.maxAmount),
        dailyReturnPct: Number(plan.dailyReturnPct),
        durationDays: Number(plan.durationDays),
        imageUrl: isSafeHttpUrl(plan.imageUrl),
        active: plan.active !== false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    INITIAL_BANKS.forEach((bk) => {
      const id = sanitizeId(bk.id, 'bk');
      batch.set(doc(db, 'banks', id), {
        id,
        companyId: clip(bk.companyId || '', 60),
        bankName: clip(bk.bankName, 60),
        category: bk.category,
        channelType: bk.channelType === 'Agent' ? 'Agent' : 'Personal',
        accountName: clip(bk.accountName, 80),
        accountNumber: clip(bk.accountNumber, 30),
        logoUrl: isSafeHttpUrl(bk.logoUrl),
        instructions: clip(bk.instructions || '', 500),
        active: Boolean(bk.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'initial-seed');
    }
  }

  // Synchronize official AG Open Platform 140-game catalog & remove legacy fake/non-AG items
  try {
    const existingProdSnap = await getDocs(collection(db, 'products'));
    const existingMap = new Map(existingProdSnap.docs.map((d) => [d.id, d.data()]));
    const officialIds = new Set(INITIAL_PRODUCTS.map((p) => sanitizeId(p.id, 'prd')));

    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    existingProdSnap.docs.forEach((d) => {
      const data = d.data();
      if (data.providerId !== 'ag-open-platform' || !officialIds.has(d.id)) {
        ops.push((b) => b.delete(doc(db, 'products', d.id)));
      }
    });

    INITIAL_PRODUCTS.forEach((p) => {
      const id = sanitizeId(p.id, 'prd');
      const existing = existingMap.get(id);
      if (!existing || existing.agGameId !== p.agGameId || existing.active !== (p.active !== false)) {
        ops.push((b) =>
          b.set(doc(db, 'products', id), {
            id,
            title: clip(p.title, 100),
            zhTitle: clip(p.zhTitle || '', 100),
            provider: clip(p.provider, 60),
            providerId: clip(p.providerId || 'ag-open-platform', 60),
            gameCode: clip(p.gameCode || '', 100),
            agGameId: clip(p.agGameId || p.gameCode || '', 100),
            officialGameId: clip(p.officialGameId || '', 60),
            agCategoryCode: clip(p.agCategoryCode || 'AG_HOT_PG', 60),
            agType: clip(p.agType || 'SLOT', 30),
            category: p.category,
            description: clip(p.description || '', 500),
            price: Number(p.price || 50),
            imageUrl: isSafeHttpUrl(p.imageUrl),
            badge: clip(p.badge || '', 20),
            accentFrom: clip(p.accentFrom || '#0f766e', 20),
            accentTo: clip(p.accentTo || '#042f2e', 20),
            artType: clip(p.artType || 'money', 30),
            rtp: clip(p.rtp || '96.8%', 20),
            featured: Boolean(p.featured),
            isLive: Boolean(p.isLive),
            launchMode: 'Official API',
            active: p.active !== false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    });

    for (let i = 0; i < ops.length; i += 350) {
      const chunk = ops.slice(i, i + 350);
      const b = writeBatch(db);
      chunk.forEach((fn) => fn(b));
      await b.commit();
    }
  } catch {
    // Non-fatal catalog sync
  }

  // Purge legacy non-AG providers and ensure AG Open Platform exists
  try {
    const provSnap = await getDocs(collection(db, 'gameProviders'));
    const pBatch = writeBatch(db);
    let hasWrites = false;
    provSnap.docs.forEach((d) => {
      if (d.id !== 'ag-open-platform') {
        pBatch.delete(doc(db, 'gameProviders', d.id));
        hasWrites = true;
      }
    });
    if (!provSnap.docs.some((d) => d.id === 'ag-open-platform')) {
      const prov = INITIAL_GAME_PROVIDERS[0];
      pBatch.set(doc(db, 'gameProviders', 'ag-open-platform'), {
        id: 'ag-open-platform',
        name: clip(prov.name, 80),
        code: clip(prov.code, 20),
        enabled: Boolean(prov.enabled),
        environment: prov.environment,
        walletMode: prov.walletMode,
        apiBaseUrl: clip(prov.apiBaseUrl, 300),
        operatorId: clip(prov.operatorId, 80),
        currency: clip(prov.currency, 10),
        supportedCategories: prov.supportedCategories,
        commercialLicenseVerified: Boolean(prov.commercialLicenseVerified),
        jurisdictionApproved: Boolean(prov.jurisdictionApproved),
        officialApiApproved: Boolean(prov.officialApiApproved),
        licenseAuthority: clip(prov.licenseAuthority, 120),
        restrictedCountries: clip(prov.restrictedCountries, 250),
        connectionStatus: prov.connectionStatus,
        lastStatusMessage: clip(prov.lastStatusMessage || '', 300),
        accentColor: clip(prov.accentColor, 20),
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    }
    if (hasWrites) await pBatch.commit();
  } catch {
    // Non-fatal
  }

  try {
    const catSnap = await getDocs(collection(db, 'gameCategories'));
    if (catSnap.empty) {
      const cBatch = writeBatch(db);
      INITIAL_GAME_CATEGORIES.forEach((cat) => {
        const id = sanitizeId(cat.id, 'cat');
        cBatch.set(doc(db, 'gameCategories', id), {
          id,
          name: clip(cat.name, 60),
          slug: clip(cat.slug, 60),
          enabled: Boolean(cat.enabled),
          sortOrder: Number(cat.sortOrder),
          description: clip(cat.description, 300),
          iconKey: clip(cat.iconKey, 40),
          updatedAt: serverTimestamp(),
        });
      });
      await cBatch.commit();
    }
  } catch {
    // Non-fatal
  }

  try {
    const pmSnap = await getDocs(collection(db, 'paymentMethods'));
    if (pmSnap.empty) {
      const pmBatch = writeBatch(db);
      INITIAL_PAYMENT_COMPANIES.forEach((pm) => {
        const id = sanitizeId(pm.id, 'pm');
        pmBatch.set(doc(db, 'paymentMethods', id), {
          id,
          name: clip(pm.name, 60),
          code: clip(pm.code, 30),
          logoUrl: isSafeHttpUrl(pm.logoUrl),
          accentColor: clip(pm.accentColor || '#0F766E', 20),
          categoryType: pm.categoryType || 'Mobile Wallet',
          supportsPersonal: Boolean(pm.supportsPersonal),
          supportsAgent: Boolean(pm.supportsAgent),
          sortOrder: Number(pm.sortOrder || 10),
          active: Boolean(pm.active),
          instructions: clip(pm.instructions || '', 500),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await pmBatch.commit();
    }
  } catch {
    // Non-fatal
  }
  })();
  try {
    await adminSeedPromise;
  } finally {
    adminSeedPromise = null;
  }
}

let registrationInProgress = false;

export function isRegistrationInProgress(): boolean {
  return registrationInProgress;
}

export function parseBangladeshMobile(
  raw: string
): { valid: true; phoneLocal: string; phoneE164: string } | { valid: false; error: string } {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) {
    return { valid: false, error: 'Please enter your Bangladesh mobile number (+880).' };
  }
  let local = digits;
  if (digits.startsWith('88001') && digits.length === 14) {
    local = digits.slice(3);
  } else if (digits.startsWith('880') && digits.length === 13) {
    local = `0${digits.slice(3)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    local = `0${digits}`;
  }
  if (!/^01[3-9]\d{8}$/.test(local)) {
    return {
      valid: false,
      error:
        'Please enter a valid 11-digit Bangladesh mobile number (e.g. +880 17XXXXXXXX or 017XXXXXXXX).',
    };
  }
  return {
    valid: true,
    phoneLocal: local,
    phoneE164: `+880${local.slice(1)}`,
  };
}

export function parsePhoneWithCountry(
  raw: string,
  countryCode = '+880'
): { valid: true; phoneLocal: string; phoneE164: string } | { valid: false; error: string } {
  const ccDigits = (countryCode || '+880').replace(/\D/g, '') || '880';
  const cleaned = (raw || '').replace(/[^\d+]/g, '');
  const rawDigits = cleaned.replace(/\D/g, '');

  if (ccDigits === '880' && (!cleaned.startsWith('+') || cleaned.startsWith('+880'))) {
    return parseBangladeshMobile(raw);
  }
  if (!rawDigits || rawDigits.length < 7 || rawDigits.length > 15) {
    return { valid: false, error: 'Please enter a valid mobile number.' };
  }
  if (cleaned.startsWith('+')) {
    return { valid: true, phoneLocal: rawDigits, phoneE164: `+${rawDigits}` };
  }
  const localDigits = rawDigits.startsWith(ccDigits)
    ? rawDigits.slice(ccDigits.length)
    : rawDigits.replace(/^0+/, '');
  if (!localDigits || localDigits.length < 7 || localDigits.length > 13) {
    return { valid: false, error: 'Please enter a valid mobile number.' };
  }
  return {
    valid: true,
    phoneLocal: `${ccDigits}${localDigits}`,
    phoneE164: `+${ccDigits}${localDigits}`,
  };
}

export function normalizeMobileNumber(raw: string): string {
  const bd = parseBangladeshMobile(raw);
  if (bd.valid) return bd.phoneLocal;
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length >= 13) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('88') && digits.length >= 12) {
    return digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('1')) {
    return `0${digits}`;
  }
  return digits;
}

let activeRecaptchaVerifier: RecaptchaVerifier | null = null;
let activeRecaptchaHost: HTMLElement | null = null;
let activeRecaptchaMountNode: HTMLElement | null = null;
let recaptchaMountSeq = 0;
let recaptchaOpLock: Promise<void> = Promise.resolve();

export function clearPhoneRecaptcha(hostEl?: HTMLElement | null): void {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup error if widget was already removed or not yet rendered
    }
    activeRecaptchaVerifier = null;
  }

  if (activeRecaptchaMountNode) {
    try {
      activeRecaptchaMountNode.remove();
    } catch {
      // Ignore DOM detach errors
    }
    activeRecaptchaMountNode = null;
  }

  if (activeRecaptchaHost) {
    try {
      activeRecaptchaHost.replaceChildren();
    } catch {
      // Ignore DOM clear errors
    }
    activeRecaptchaHost = null;
  }

  if (hostEl) {
    try {
      hostEl.replaceChildren();
    } catch {
      // Ignore DOM clear errors
    }
  }
}

async function createFreshRecaptchaVerifier(hostEl: HTMLElement): Promise<RecaptchaVerifier> {
  const previousLock = recaptchaOpLock;
  let releaseLock!: () => void;
  recaptchaOpLock = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });

  await previousLock;

  try {
    clearPhoneRecaptcha(hostEl);

    if (!hostEl.isConnected) {
      throw new Error('Security reCAPTCHA container is not mounted. Please try again.');
    }

    // Create a brand-new unique child element for every RecaptchaVerifier instance
    // so grecaptcha.render() never encounters a previously rendered DOM element.
    const mountNode = document.createElement('div');
    recaptchaMountSeq += 1;
    mountNode.id = `amk40-recaptcha-slot-${recaptchaMountSeq}-${Date.now()}`;
    mountNode.setAttribute('data-recaptcha-slot', String(recaptchaMountSeq));
    hostEl.replaceChildren(mountNode);

    const verifier = new RecaptchaVerifier(auth, mountNode, {
      size: 'invisible',
      callback: () => {
        // Resolved automatically by Firebase Phone Auth
      },
      'expired-callback': () => {
        clearPhoneRecaptcha(hostEl);
      },
      'error-callback': () => {
        clearPhoneRecaptcha(hostEl);
      },
    });

    activeRecaptchaVerifier = verifier;
    activeRecaptchaHost = hostEl;
    activeRecaptchaMountNode = mountNode;

    try {
      await verifier.render();
    } catch (renderErr) {
      clearPhoneRecaptcha(hostEl);
      throw renderErr;
    }

    return verifier;
  } finally {
    releaseLock();
  }
}

async function sha256Prefix(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 48);
}

async function getUsernameLookupId(username: string): Promise<string> {
  return `uname_${await sha256Prefix(username.trim().toLowerCase())}`;
}

function getMobileLookupId(mobile: string): string {
  const normalized = normalizeMobileNumber(mobile);
  return `phone_${normalized}`;
}

async function getEmailLookupId(email: string): Promise<string> {
  return `email_${await sha256Prefix(email.trim().toLowerCase())}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function mapAuthErrorMessage(
  err: unknown,
  fallback: string,
  context?: { resolvedFromUsername?: boolean }
): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  switch (code) {
    case 'auth/email-already-in-use':
    case 'auth/credential-already-in-use':
      return 'This mobile number or email address is already linked to another account.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/user-not-found':
      return 'No account found with those details. Please Sign Up first.';
    case 'auth/wrong-password':
      return 'Incorrect password. Please try again or click Forgot password?';
    case 'auth/invalid-credential':
      return context?.resolvedFromUsername
        ? 'Incorrect password (or this account uses Google Sign-In). Try again, click Forgot password?, or use Continue with Google.'
        : 'Incorrect mobile number/email or password. Please check your details or click Forgot password?';
    case 'auth/invalid-phone-number':
      return 'Invalid Bangladesh mobile number format. Please use +880 1XXXXXXXXX (e.g. 017XXXXXXXX).';
    case 'auth/missing-phone-number':
      return 'Please enter a valid Bangladesh mobile number (+880).';
    case 'auth/invalid-verification-code':
      return 'Invalid 6-digit SMS OTP code. Please check your message and try again.';
    case 'auth/code-expired':
      return 'SMS OTP code has expired. Please request a new OTP.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-client-identifier':
      return 'Security reCAPTCHA verification failed. Please ensure this domain is authorized in Firebase Console and try again.';
    case 'auth/billing-not-enabled':
      return 'Firebase Phone Auth requires enabling SMS billing (free tier 10 SMS/day) or adding Test Phone Numbers in Firebase Console -> Authentication -> Sign-in method -> Phone.';
    case 'auth/quota-exceeded':
      return 'Daily SMS OTP quota exceeded. Please try again later or use a Firebase Test Phone Number.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact support.';
    case 'auth/operation-not-allowed':
      return 'Phone SMS OTP or Email/Password sign-in is currently disabled in Firebase Console. Enable Phone and Email/Password under Authentication -> Sign-in method, or use Continue with Google below to create an account immediately.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was cancelled. Please try again.';
    case 'auth/unauthorized-domain':
      return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current domain'}) is not authorized in Firebase Console (Authentication -> Settings -> Authorized domains).`;
    case 'auth/requires-recent-login':
      return 'Security session expired. Please verify your phone OTP again.';
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export async function initiatePhoneRegistrationOtp(payload: {
  username: string;
  mobile: string;
  countryCode?: string;
  email?: string;
  password: string;
  confirmPassword?: string;
  recaptchaContainer: HTMLElement;
}): Promise<{
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  phoneLocal?: string;
  phoneE164?: string;
  countryCode?: string;
  errorCode?: string;
  error?: string;
}> {
  const cleanUsername = payload.username.trim();
  const cleanEmail = (payload.email || '').trim().toLowerCase();
  const countryCode = (payload.countryCode || '+880').trim() || '+880';
  const effectiveConfirm = payload.confirmPassword ?? payload.password;

  if (!/^[a-zA-Z0-9]{4,15}$/.test(cleanUsername)) {
    return {
      ok: false,
      error: 'Username must be 4-15 characters (letters and numbers allowed, no space).',
    };
  }

  const parsedPhone = parsePhoneWithCountry(payload.mobile, countryCode);
  if (!parsedPhone.valid) {
    return { ok: false, error: parsedPhone.error };
  }

  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (!payload.password || payload.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (payload.password !== effectiveConfirm) {
    return { ok: false, error: 'Password and Confirm Password do not match.' };
  }

  // 1. Server-side validation & anti-abuse rate check (never transmits plaintext password)
  try {
    const preRes = await fetch('/api/auth/register/precheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: cleanUsername,
        mobile: parsedPhone.phoneLocal,
        countryCode,
        email: cleanEmail || undefined,
        passwordLength: payload.password.length,
        passwordsMatch: payload.password === effectiveConfirm,
      }),
    });
    const preData = (await preRes.json()) as { ok?: boolean; error?: string };
    if (!preRes.ok || !preData.ok) {
      return {
        ok: false,
        error: preData.error || 'Registration validation failed on server.',
      };
    }
  } catch {
    return {
      ok: false,
      error: 'Unable to reach authentication server. Please try again.',
    };
  }

  // 2. Check Firestore uniqueness BEFORE triggering SMS OTP
  const unameLookupId = await getUsernameLookupId(cleanUsername);
  const mobileLookupId = getMobileLookupId(parsedPhone.phoneLocal);
  const emailLookupId = cleanEmail ? await getEmailLookupId(cleanEmail) : '';

  try {
    const unameSnap = await getDoc(doc(db, 'accountLookup', unameLookupId));
    if (unameSnap.exists()) {
      return { ok: false, error: 'This username is already taken. Please choose another.' };
    }
    const phoneSnap = await getDoc(doc(db, 'accountLookup', mobileLookupId));
    if (phoneSnap.exists()) {
      return {
        ok: false,
        error: 'This mobile number is already registered. Please login with Username/Phone & Password.',
      };
    }
    if (emailLookupId) {
      const emailSnap = await getDoc(doc(db, 'accountLookup', emailLookupId));
      if (emailSnap.exists()) {
        return { ok: false, error: 'This email address is already registered.' };
      }
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify account availability.',
    };
  }

  // 3. Send SMS OTP via Firebase Phone Authentication
  try {
    const verifier = await createFreshRecaptchaVerifier(payload.recaptchaContainer);
    const confirmationResult = await signInWithPhoneNumber(auth, parsedPhone.phoneE164, verifier);
    return {
      ok: true,
      confirmationResult,
      phoneLocal: parsedPhone.phoneLocal,
      phoneE164: parsedPhone.phoneE164,
      countryCode,
    };
  } catch (err) {
    clearPhoneRecaptcha(payload.recaptchaContainer);
    const errorCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    return {
      ok: false,
      errorCode,
      error: mapAuthErrorMessage(
        err,
        'Unable to send SMS OTP to this mobile number.'
      ),
    };
  }
}

export async function completePhoneRegistrationWithOtp(payload: {
  confirmationResult: ConfirmationResult;
  otpCode: string;
  username: string;
  phoneLocal: string;
  phoneE164: string;
  countryCode?: string;
  password: string;
  email?: string;
  referCode?: string;
}): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  const cleanOtp = (payload.otpCode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, error: 'Please enter the 6-digit SMS OTP code.' };
  }

  const cleanUsername = payload.username.trim();
  const cleanEmail = (payload.email || '').trim().toLowerCase();
  const cleanReferCode = clip(payload.referCode || '', 30);
  const hasRealEmail = Boolean(cleanEmail);
  const authEmail = hasRealEmail ? cleanEmail : `u_${payload.phoneLocal}@phone.amk40.local`;

  const unameLookupId = await getUsernameLookupId(cleanUsername);
  const mobileLookupId = getMobileLookupId(payload.phoneLocal);
  const emailLookupId = cleanEmail ? await getEmailLookupId(cleanEmail) : '';

  registrationInProgress = true;
  let signedInPhoneUser: FirebaseUser | null = null;
  let existingUserProfileFound = false;

  try {
    // 1. Confirm SMS OTP with Firebase Phone Auth
    const cred = await payload.confirmationResult.confirm(cleanOtp);
    signedInPhoneUser = cred.user;

    // Guard against re-registering an already completed Phone Auth account
    const existingProfileSnap = await getDoc(doc(db, 'users', cred.user.uid));
    if (existingProfileSnap.exists()) {
      existingUserProfileFound = true;
      await signOut(auth);
      return {
        ok: false,
        error:
          'This Bangladesh mobile number already has an account. Please go to Login and sign in with your Phone & Password.',
      };
    }

    // 2. Verify Firebase Phone OTP token on backend & obtain signed proof token
    const otpIdToken = await cred.user.getIdToken(true);
    const verifyRes = await fetch('/api/auth/verify-phone-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: otpIdToken,
        phoneNumber: payload.phoneE164,
        countryCode: payload.countryCode || '+880',
        purpose: 'register',
      }),
    });
    const verifyData = (await verifyRes.json()) as {
      ok?: boolean;
      phoneProofToken?: string;
      error?: string;
    };
    if (!verifyRes.ok || !verifyData.ok || !verifyData.phoneProofToken) {
      throw new Error(verifyData.error || 'Server phone OTP verification failed.');
    }

    // 3. Link Password Credential to this SAME Firebase Auth UID (Password never stored in Firestore)
    const hasPasswordProvider = cred.user.providerData.some(
      (p) => p.providerId === 'password'
    );
    if (hasPasswordProvider) {
      await updatePassword(cred.user, payload.password);
    } else {
      await linkWithCredential(
        cred.user,
        EmailAuthProvider.credential(authEmail, payload.password)
      );
    }

    try {
      await updateProfile(cred.user, { displayName: cleanUsername });
    } catch {
      // Non-fatal if displayName update fails
    }

    // 4. Finalize & verify linked providers on backend
    const finalIdToken = await cred.user.getIdToken(true);
    const finRes = await fetch('/api/auth/finalize-registration', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: finalIdToken,
        phoneProofToken: verifyData.phoneProofToken,
        phoneNumber: payload.phoneE164,
        countryCode: payload.countryCode || '+880',
      }),
    });
    const finData = (await finRes.json()) as { ok?: boolean; error?: string };
    if (!finRes.ok || !finData.ok) {
      throw new Error(finData.error || 'Unable to finalize registration with backend.');
    }

    // 5. Atomically create user profile (NO password stored) & lookup indices in Firestore
    const ownCode =
      cleanUsername.slice(0, 3).toLowerCase() + Math.floor(10 + Math.random() * 89);

    const storedMobile =
      payload.countryCode && payload.countryCode !== '+880'
        ? payload.phoneE164
        : payload.phoneLocal;

    const newUserDoc = {
      uid: cred.user.uid,
      username: clip(cleanUsername, 60),
      email: clip(cleanEmail, 120),
      mobile: clip(storedMobile, 20),
      phoneVerified: true,
      dateOfBirth: '',
      referCode: cleanReferCode,
      ownReferCode: clip(ownCode, 30),
      exp: 0,
      vipLevel: 1,
      balance: 0,
      creditRef: 0,
      exposure: 0,
      exposureLimit: 100000,
      commission: 0,
      status: 'Active' as const,
      role: 'user' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', cred.user.uid), newUserDoc);
    batch.set(doc(db, 'accountLookup', unameLookupId), {
      id: unameLookupId,
      uid: cred.user.uid,
      authEmail: clip(authEmail, 120),
      hasRealEmail,
      phoneVerified: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'accountLookup', mobileLookupId), {
      id: mobileLookupId,
      uid: cred.user.uid,
      authEmail: clip(authEmail, 120),
      hasRealEmail,
      phoneVerified: true,
      createdAt: serverTimestamp(),
    });
    if (emailLookupId) {
      batch.set(doc(db, 'accountLookup', emailLookupId), {
        id: emailLookupId,
        uid: cred.user.uid,
        authEmail: clip(authEmail, 120),
        hasRealEmail,
        phoneVerified: true,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    clearPhoneRecaptcha();

    return {
      ok: true,
      profile: {
        ...newUserDoc,
        id: cred.user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (signedInPhoneUser && !existingUserProfileFound) {
      try {
        await deleteUser(signedInPhoneUser);
      } catch {
        try {
          await signOut(auth);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
    return {
      ok: false,
      error: mapAuthErrorMessage(
        err,
        'OTP verification or account setup failed. Please try again.'
      ),
    };
  } finally {
    registrationInProgress = false;
  }
}

export async function registerUserWithCredentials(payload: {
  username: string;
  password: string;
  mobile?: string;
  email?: string;
  referCode?: string;
}): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  const cleanUsername = payload.username.trim();
  const cleanMobile = normalizeMobileNumber(payload.mobile || '');
  const cleanEmail = (payload.email || '').trim().toLowerCase();
  const cleanReferCode = clip(payload.referCode || '', 30);

  if (!/^[a-zA-Z0-9_]{4,20}$/.test(cleanUsername)) {
    return {
      ok: false,
      error: 'Username must be 4-20 characters (letters, numbers, or underscore, no spaces).',
    };
  }
  if (!payload.password || payload.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (!cleanMobile && !cleanEmail) {
    return { ok: false, error: 'Please enter a Mobile Number or an Email Address.' };
  }
  if (cleanMobile && (cleanMobile.length < 10 || cleanMobile.length > 15)) {
    return { ok: false, error: 'Please enter a valid mobile number (10-15 digits).' };
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const unameLookupId = await getUsernameLookupId(cleanUsername);
  const mobileLookupId = cleanMobile ? getMobileLookupId(cleanMobile) : '';
  const emailLookupId = cleanEmail ? await getEmailLookupId(cleanEmail) : '';

  try {
    const unameSnap = await getDoc(doc(db, 'accountLookup', unameLookupId));
    if (unameSnap.exists()) {
      return { ok: false, error: 'This username is already taken. Please choose another.' };
    }
    if (mobileLookupId) {
      const phoneSnap = await getDoc(doc(db, 'accountLookup', mobileLookupId));
      if (phoneSnap.exists()) {
        return { ok: false, error: 'This mobile number is already registered.' };
      }
    }
    if (emailLookupId) {
      const emailSnap = await getDoc(doc(db, 'accountLookup', emailLookupId));
      if (emailSnap.exists()) {
        return { ok: false, error: 'This email address is already registered.' };
      }
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify account availability.',
    };
  }

  const hasRealEmail = Boolean(cleanEmail);
  const authEmail = hasRealEmail ? cleanEmail : `u_${cleanMobile}@phone.amk40.local`;

  registrationInProgress = true;
  let createdCredUser: FirebaseUser | null = null;

  try {
    const cred = await createUserWithEmailAndPassword(auth, authEmail, payload.password);
    createdCredUser = cred.user;

    try {
      await updateProfile(cred.user, { displayName: cleanUsername });
    } catch {
      // Non-fatal if displayName update fails
    }

    const ownCode =
      cleanUsername.slice(0, 3).toLowerCase() + Math.floor(10 + Math.random() * 89);

    const newUserDoc = {
      uid: cred.user.uid,
      username: clip(cleanUsername, 60),
      email: clip(cleanEmail, 120),
      mobile: clip(cleanMobile, 20),
      phoneVerified: false,
      dateOfBirth: '',
      referCode: cleanReferCode,
      ownReferCode: clip(ownCode, 30),
      exp: 0,
      vipLevel: 1,
      balance: 0,
      creditRef: 0,
      exposure: 0,
      exposureLimit: 100000,
      commission: 0,
      status: 'Active' as const,
      role: 'user' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'users', cred.user.uid), newUserDoc);
    batch.set(doc(db, 'accountLookup', unameLookupId), {
      id: unameLookupId,
      uid: cred.user.uid,
      authEmail: clip(authEmail, 120),
      hasRealEmail,
      phoneVerified: false,
      createdAt: serverTimestamp(),
    });
    if (mobileLookupId) {
      batch.set(doc(db, 'accountLookup', mobileLookupId), {
        id: mobileLookupId,
        uid: cred.user.uid,
        authEmail: clip(authEmail, 120),
        hasRealEmail,
        phoneVerified: false,
        createdAt: serverTimestamp(),
      });
    }
    if (emailLookupId) {
      batch.set(doc(db, 'accountLookup', emailLookupId), {
        id: emailLookupId,
        uid: cred.user.uid,
        authEmail: clip(authEmail, 120),
        hasRealEmail,
        phoneVerified: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      ok: true,
      profile: {
        ...newUserDoc,
        id: cred.user.uid,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    if (createdCredUser) {
      try {
        await deleteUser(createdCredUser);
      } catch {
        try {
          await signOut(auth);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
    return {
      ok: false,
      error: mapAuthErrorMessage(
        err,
        'Registration failed (username, mobile, or email may already exist).'
      ),
    };
  } finally {
    registrationInProgress = false;
  }
}

type AuthLookupResult =
  | {
      found: true;
      uid?: string;
      authEmail: string;
      hasRealEmail: boolean;
      phoneVerified?: boolean;
      matchedBy: 'email' | 'username' | 'phone';
    }
  | { found: false; dbError?: string };

function formatLookupDbError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
    return 'Database permission error while looking up account (accountLookup). Please ensure Firestore rules are deployed.';
  }
  if (code === 'unavailable' || msg.toLowerCase().includes('offline')) {
    return 'Unable to reach Firestore database. Please check your internet connection.';
  }
  return `Database lookup error: ${msg || 'Unknown error'}`;
}

async function resolveAuthLookup(identifier: string): Promise<AuthLookupResult> {
  const trimmed = identifier.trim();
  if (!trimmed) return { found: false };

  if (trimmed.includes('@')) {
    const emailLower = trimmed.toLowerCase();
    const emailLookupId = await getEmailLookupId(emailLower);
    try {
      const snap = await getDoc(doc(db, 'accountLookup', emailLookupId));
      if (snap.exists()) {
        const d = snap.data();
        return {
          found: true,
          uid: String(d.uid || ''),
          authEmail: String(d.authEmail || emailLower),
          hasRealEmail: Boolean(d.hasRealEmail),
          phoneVerified: Boolean(d.phoneVerified),
          matchedBy: 'email',
        };
      }
    } catch {
      // Fallback to direct Firebase Auth email
    }
    return { found: true, authEmail: emailLower, hasRealEmail: true, matchedBy: 'email' };
  }

  let dbError: string | undefined;

  // Try normalized mobile lookup first if it looks like a BD phone number
  const bdPhone = parseBangladeshMobile(trimmed);
  if (bdPhone.valid) {
    const phoneLookupId = getMobileLookupId(bdPhone.phoneLocal);
    try {
      const phoneSnap = await getDoc(doc(db, 'accountLookup', phoneLookupId));
      if (phoneSnap.exists()) {
        const d = phoneSnap.data();
        const authEmail = String(d.authEmail || '');
        if (authEmail) {
          return {
            found: true,
            uid: String(d.uid || ''),
            authEmail,
            hasRealEmail: Boolean(d.hasRealEmail),
            phoneVerified: Boolean(d.phoneVerified),
            matchedBy: 'phone',
          };
        }
      }
    } catch (err) {
      dbError = formatLookupDbError(err);
    }
  }

  // Try username lookup
  const unameLookupId = await getUsernameLookupId(trimmed);
  try {
    const unameSnap = await getDoc(doc(db, 'accountLookup', unameLookupId));
    if (unameSnap.exists()) {
      const d = unameSnap.data();
      const authEmail = String(d.authEmail || '');
      if (authEmail) {
        return {
          found: true,
          uid: String(d.uid || ''),
          authEmail,
          hasRealEmail: Boolean(d.hasRealEmail),
          phoneVerified: Boolean(d.phoneVerified),
          matchedBy: 'username',
        };
      }
    }
  } catch (err) {
    if (!dbError) dbError = formatLookupDbError(err);
  }

  // Fallback general 10-15 digit phone lookup
  const normalizedPhone = normalizeMobileNumber(trimmed);
  if (normalizedPhone.length >= 10 && normalizedPhone.length <= 15) {
    const phoneLookupId = getMobileLookupId(normalizedPhone);
    try {
      const phoneSnap = await getDoc(doc(db, 'accountLookup', phoneLookupId));
      if (phoneSnap.exists()) {
        const d = phoneSnap.data();
        const authEmail = String(d.authEmail || '');
        if (authEmail) {
          return {
            found: true,
            uid: String(d.uid || ''),
            authEmail,
            hasRealEmail: Boolean(d.hasRealEmail),
            phoneVerified: Boolean(d.phoneVerified),
            matchedBy: 'phone',
          };
        }
      }
    } catch (err) {
      if (!dbError) dbError = formatLookupDbError(err);
    }
  }

  return dbError ? { found: false, dbError } : { found: false };
}

export async function loginUserWithCredentials(
  identifier: string,
  password: string
): Promise<{ ok: boolean; profile?: UserProfile; error?: string }> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter your Mobile Number (+880), Username, or Email.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your password.' };
  }

  // Server-side brute-force & lockout check
  try {
    const preRes = await fetch('/api/auth/login/precheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: trimmed }),
    });
    const preData = (await preRes.json()) as { ok?: boolean; error?: string };
    if (!preRes.ok || !preData.ok) {
      return {
        ok: false,
        error: preData.error || 'Too many login attempts. Please wait a moment.',
      };
    }
  } catch {
    // Non-fatal if network blip; continue with Firebase Auth check
  }

  const lookup = await resolveAuthLookup(trimmed);
  if (!lookup.found) {
    void fetch('/api/auth/login/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: trimmed, success: false }),
    }).catch(() => undefined);
    return {
      ok: false,
      error:
        lookup.dbError ||
        'No account found with that Mobile Number (+880), Username, or Email. Please Sign Up first.',
    };
  }

  try {
    // Password-based Firebase Auth login (NO OTP needed after initial registration)
    const cred = await signInWithEmailAndPassword(auth, lookup.authEmail, password);
    try {
      const idToken = await cred.user.getIdToken();
      await fetch('/api/auth/login/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: trimmed, success: true, idToken }),
      });
    } catch {
      // Non-fatal telemetry sync
    }

    const profile = await ensureUserProfile(cred.user);
    if (profile.status !== 'Active') {
      await signOut(auth);
      return {
        ok: false,
        error: `Your account is ${profile.status}. Please contact support.`,
      };
    }
    return { ok: true, profile };
  } catch (err) {
    void fetch('/api/auth/login/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: trimmed, success: false }),
    }).catch(() => undefined);
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Invalid credentials. Please try again.', {
        resolvedFromUsername: lookup.matchedBy !== 'email',
      }),
    };
  }
}

export async function loginUserWithGooglePopup(extra?: {
  username?: string;
  mobile?: string;
  countryCode?: string;
  referCode?: string;
}): Promise<{
  ok: boolean;
  profile?: UserProfile;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  registrationInProgress = true;
  try {
    const cred = await signInWithPopup(auth, provider);
    let normalizedMobile = '';
    if (extra?.mobile?.trim()) {
      const parsed = parsePhoneWithCountry(extra.mobile.trim(), extra.countryCode || '+880');
      normalizedMobile = parsed.valid ? parsed.phoneLocal : normalizeMobileNumber(extra.mobile.trim());
    }
    const profile = await ensureUserProfile(cred.user, {
      username: extra?.username?.trim() || undefined,
      mobile: normalizedMobile || undefined,
      referCode: extra?.referCode?.trim() || undefined,
    });
    if (profile.status !== 'Active') {
      await signOut(auth);
      return {
        ok: false,
        error: `Your account is ${profile.status}. Please contact support.`,
      };
    }
    return { ok: true, profile };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Google sign-in failed. Please try again.'),
    };
  } finally {
    registrationInProgress = false;
  }
}

export async function initiatePhonePasswordResetOtp(
  mobileInput: string,
  recaptchaContainer: HTMLElement
): Promise<{
  ok: boolean;
  confirmationResult?: ConfirmationResult;
  expectedUid?: string;
  authEmail?: string;
  phoneLocal?: string;
  phoneE164?: string;
  error?: string;
}> {
  const bdPhone = parseBangladeshMobile(mobileInput);
  if (!bdPhone.valid) {
    return { ok: false, error: bdPhone.error };
  }

  // 1. Server-side rate limit check
  try {
    const preRes = await fetch('/api/auth/reset/precheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: bdPhone.phoneLocal }),
    });
    const preData = (await preRes.json()) as { ok?: boolean; error?: string };
    if (!preRes.ok || !preData.ok) {
      return { ok: false, error: preData.error || 'Unable to process reset request.' };
    }
  } catch {
    return { ok: false, error: 'Unable to reach authentication server. Please try again.' };
  }

  // 2. Verify mobile number is registered in accountLookup
  let expectedUid = '';
  let authEmail = '';
  try {
    const phoneSnap = await getDoc(doc(db, 'accountLookup', getMobileLookupId(bdPhone.phoneLocal)));
    if (!phoneSnap.exists()) {
      return {
        ok: false,
        error: 'No account found with this Bangladesh mobile number. Please Sign Up first.',
      };
    }
    const d = phoneSnap.data();
    expectedUid = String(d.uid || '');
    authEmail = String(d.authEmail || '');
    if (d.phoneVerified === false && d.hasRealEmail) {
      return {
        ok: false,
        error:
          'This account was created with Email only before SMS OTP was enabled. Enter your registered Email address to receive a password reset link.',
      };
    }
  } catch (err) {
    return { ok: false, error: formatLookupDbError(err) };
  }

  // 3. Send SMS OTP via Firebase Phone Authentication
  try {
    const verifier = await createFreshRecaptchaVerifier(recaptchaContainer);
    const confirmationResult = await signInWithPhoneNumber(auth, bdPhone.phoneE164, verifier);
    return {
      ok: true,
      confirmationResult,
      expectedUid,
      authEmail,
      phoneLocal: bdPhone.phoneLocal,
      phoneE164: bdPhone.phoneE164,
    };
  } catch (err) {
    clearPhoneRecaptcha(recaptchaContainer);
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Unable to send OTP to this mobile number.'),
    };
  }
}

export async function verifyPhonePasswordResetOtp(payload: {
  confirmationResult: ConfirmationResult;
  otpCode: string;
  expectedUid: string;
  phoneE164: string;
}): Promise<{ ok: boolean; phoneProofToken?: string; error?: string }> {
  const cleanOtp = (payload.otpCode || '').replace(/\D/g, '');
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, error: 'Please enter the 6-digit SMS OTP code.' };
  }

  registrationInProgress = true;
  try {
    const cred = await payload.confirmationResult.confirm(cleanOtp);

    if (payload.expectedUid && cred.user.uid !== payload.expectedUid) {
      // Clean up accidental phone-only user created for a legacy unlinked account
      const snap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!snap.exists()) {
        try {
          await deleteUser(cred.user);
        } catch {
          await signOut(auth);
        }
      } else {
        await signOut(auth);
      }
      registrationInProgress = false;
      return {
        ok: false,
        error:
          'This mobile number was not verified via Firebase Phone OTP during registration. If you linked an email, please enter your email address to reset your password.',
      };
    }

    const idToken = await cred.user.getIdToken(true);
    const verifyRes = await fetch('/api/auth/verify-phone-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken,
        phoneNumber: payload.phoneE164,
        expectedUid: payload.expectedUid,
        purpose: 'reset',
      }),
    });
    const verifyData = (await verifyRes.json()) as {
      ok?: boolean;
      phoneProofToken?: string;
      error?: string;
    };
    if (!verifyRes.ok || !verifyData.ok || !verifyData.phoneProofToken) {
      await signOut(auth);
      registrationInProgress = false;
      return {
        ok: false,
        error: verifyData.error || 'Phone OTP verification failed on server.',
      };
    }

    clearPhoneRecaptcha();
    return { ok: true, phoneProofToken: verifyData.phoneProofToken };
  } catch (err) {
    registrationInProgress = false;
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Invalid or expired 6-digit OTP code.'),
    };
  }
}

export async function completePhonePasswordReset(payload: {
  newPassword: string;
  confirmPassword: string;
  phoneProofToken: string;
  phoneE164: string;
  authEmail: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!payload.newPassword || payload.newPassword.length < 6) {
    return { ok: false, error: 'New password must be at least 6 characters.' };
  }
  if (payload.newPassword !== payload.confirmPassword) {
    return { ok: false, error: 'New Password and Confirm Password do not match.' };
  }

  const user = auth.currentUser;
  if (!user) {
    registrationInProgress = false;
    return {
      ok: false,
      error: 'OTP verification session expired. Please verify your phone number again.',
    };
  }

  try {
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (hasPasswordProvider) {
      await updatePassword(user, payload.newPassword);
    } else if (payload.authEmail) {
      await linkWithCredential(
        user,
        EmailAuthProvider.credential(payload.authEmail, payload.newPassword)
      );
    } else {
      throw new Error('Password provider cannot be linked without account lookup.');
    }

    const idToken = await user.getIdToken(true);
    const completeRes = await fetch('/api/auth/complete-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken,
        phoneProofToken: payload.phoneProofToken,
        phoneNumber: payload.phoneE164,
      }),
    });
    const completeData = (await completeRes.json()) as { ok?: boolean; error?: string };
    if (!completeRes.ok || !completeData.ok) {
      throw new Error(completeData.error || 'Server password reset verification failed.');
    }

    // Sign out cleanly so the user signs in fresh with Phone + New Password
    await signOut(auth);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Unable to update password. Please try again.'),
    };
  } finally {
    registrationInProgress = false;
  }
}

export async function cancelPhonePasswordReset(): Promise<void> {
  registrationInProgress = false;
  clearPhoneRecaptcha();
  if (auth.currentUser) {
    try {
      await signOut(auth);
    } catch {
      // Ignore
    }
  }
}

export async function requestPasswordReset(
  identifier: string
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter your registered Email, Username, or Mobile Number.' };
  }

  if (trimmed.includes('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const lookup = await resolveAuthLookup(trimmed);
  if (!lookup.found) {
    return {
      ok: false,
      error:
        lookup.dbError || 'No account found with that Email, Username, or Mobile Number.',
    };
  }

  if (!lookup.hasRealEmail) {
    return {
      ok: false,
      error:
        'This account uses Mobile Number verification. Please enter your +880 Mobile Number to reset your password via SMS OTP.',
    };
  }

  try {
    await sendPasswordResetEmail(auth, lookup.authEmail);
    return {
      ok: true,
      message: `Password reset link sent to ${maskEmail(lookup.authEmail)}. Please check your inbox and spam folder.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Could not send password reset email.'),
    };
  }
}

const LOCAL_CAPTCHA_TTL_MS = 5 * 60 * 1000;
const localCaptchaStore = new Map<string, { code: string; expiresAt: number }>();

function getRandomIntInclusive(min: number, max: number): number {
  const span = max - min + 1;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return min + (arr[0] % span);
  }
  return min + Math.floor(Math.random() * span);
}

function buildLocalCaptchaSvgDataUrl(digits: string): string {
  const width = 112;
  const height = 40;
  const palette = ['#14e2b8', '#0ed3ac', '#1ee8bf', '#10d9b4'];
  const lines: string[] = [];
  for (let i = 0; i < 2; i += 1) {
    const x1 = getRandomIntInclusive(2, 16);
    const y1 = getRandomIntInclusive(8, height - 8);
    const cx = getRandomIntInclusive(34, width - 34);
    const cy = getRandomIntInclusive(4, height - 4);
    const x2 = getRandomIntInclusive(width - 16, width - 2);
    const y2 = getRandomIntInclusive(8, height - 8);
    lines.push(
      `<path d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}" fill="none" stroke="#14e2b8" stroke-width="1" stroke-opacity="0.16"/>`
    );
  }
  const dots: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const cx = getRandomIntInclusive(4, width - 4);
    const cy = getRandomIntInclusive(4, height - 4);
    dots.push(`<circle cx="${cx}" cy="${cy}" r="1" fill="#14e2b8" fill-opacity="0.2"/>`);
  }
  const chars = digits
    .split('')
    .map((ch, idx) => {
      const x = 14 + idx * 22 + getRandomIntInclusive(-1, 1);
      const y = 29 + getRandomIntInclusive(-1, 1);
      const angle = getRandomIntInclusive(-4, 4);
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

  const encoded =
    typeof window !== 'undefined' && typeof window.btoa === 'function'
      ? `data:image/svg+xml;base64,${window.btoa(svg)}`
      : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return encoded;
}

export function generateLocalAdminCaptcha(): {
  ok: true;
  challengeId: string;
  code: string;
  imageDataUrl: string;
} {
  const now = Date.now();
  for (const [id, entry] of localCaptchaStore.entries()) {
    if (entry.expiresAt <= now) localCaptchaStore.delete(id);
  }

  const code = getRandomIntInclusive(0, 9999).toString().padStart(4, '0');
  const randomSuffix =
    typeof window !== 'undefined' && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `${now.toString(36)}-${getRandomIntInclusive(100000, 999999)}`;
  const challengeId = `local-${randomSuffix}`;

  localCaptchaStore.set(challengeId, {
    code,
    expiresAt: now + LOCAL_CAPTCHA_TTL_MS,
  });

  return {
    ok: true,
    challengeId,
    code,
    imageDataUrl: buildLocalCaptchaSvgDataUrl(code),
  };
}

export async function fetchAdminCaptcha(): Promise<{
  ok: boolean;
  challengeId?: string;
  code?: string;
  imageDataUrl?: string;
  error?: string;
}> {
  return generateLocalAdminCaptcha();
}

export async function verifyAdminCaptcha(
  challengeId: string,
  code: string
): Promise<{
  ok: boolean;
  captchaToken?: string;
  expired?: boolean;
  error?: string;
}> {
  const cleanId = challengeId.trim();
  const cleanCode = code.trim();
  if (!cleanId) {
    return {
      ok: false,
      expired: true,
      error: 'CAPTCHA session is missing. Please refresh.',
    };
  }
  if (!/^\d{4}$/.test(cleanCode)) {
    return {
      ok: false,
      error: 'Please enter the 4-digit CAPTCHA code.',
    };
  }
  const entry = localCaptchaStore.get(cleanId);
  if (!entry || entry.expiresAt <= Date.now()) {
    localCaptchaStore.delete(cleanId);
    return {
      ok: false,
      expired: true,
      error: 'CAPTCHA expired. A new code has been generated.',
    };
  }
  if (entry.code !== cleanCode) {
    return {
      ok: false,
      error: 'Incorrect 4-digit CAPTCHA code.',
    };
  }
  localCaptchaStore.delete(cleanId);
  return { ok: true, captchaToken: cleanId };
}

export async function loginAdminWithCredentials(
  identifier: string,
  password: string,
  captchaChallengeId: string,
  captchaCode: string
): Promise<{
  ok: boolean;
  needsVerification?: boolean;
  setupRequired?: boolean;
  refreshCaptcha?: boolean;
  email?: string;
  admin?: AdminAccountInfo;
  error?: string;
}> {
  const trimmed = identifier.trim();
  const cleanCaptcha = captchaCode.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter your Admin Username or Email.' };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your Admin Password.' };
  }
  if (!/^\d{4}$/.test(cleanCaptcha)) {
    return { ok: false, error: 'Please enter the 4-digit CAPTCHA code.' };
  }
  if (!captchaChallengeId) {
    return {
      ok: false,
      refreshCaptcha: true,
      error: 'CAPTCHA session not ready. Refreshing security code, please try again.',
    };
  }

  const localEntry = localCaptchaStore.get(captchaChallengeId);
  if (localEntry) {
    if (localEntry.expiresAt <= Date.now()) {
      localCaptchaStore.delete(captchaChallengeId);
      return {
        ok: false,
        refreshCaptcha: true,
        error: 'CAPTCHA expired. A new code has been generated.',
      };
    }
    if (localEntry.code !== cleanCaptcha) {
      return {
        ok: false,
        refreshCaptcha: true,
        error: 'Incorrect 4-digit CAPTCHA code. Please try again.',
      };
    }
    localCaptchaStore.delete(captchaChallengeId);
  }

  const backendRes = await loginAdminWithPasswordBackend({
    identifier: trimmed,
    password,
    captchaChallengeId,
    captchaCode: cleanCaptcha,
  });

  if (backendRes.ok && backendRes.admin) {
    return {
      ok: true,
      email: backendRes.admin.email,
      admin: backendRes.admin,
    };
  }

  return {
    ok: false,
    setupRequired: Boolean(backendRes.setupRequired),
    refreshCaptcha: backendRes.refreshCaptcha ?? true,
    error: backendRes.error || 'Invalid Admin username or password.',
  };
}

export async function loginAdminWithGooglePopup(): Promise<{
  ok: boolean;
  email?: string;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    const isAdm = await verifyAdminAccess(cred.user);
    if (!isAdm) {
      const usedEmail = cred.user.email || 'This Google account';
      await signOut(auth);
      return {
        ok: false,
        error: `Access Denied: ${usedEmail} does not have Admin privileges. Please sign in with ${ADMIN_EMAIL}.`,
      };
    }
    await ensureAdminAndSeed(cred.user);
    return { ok: true, email: cred.user.email || ADMIN_EMAIL };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Google Admin sign-in failed.'),
    };
  }
}

export async function refreshAdminVerificationStatus(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'No active login session. Please sign in again.' };
  }
  try {
    await user.reload();
    const refreshed = auth.currentUser;
    const isAdm = await verifyAdminAccess(refreshed);
    if (!isAdm || !refreshed) {
      return {
        ok: false,
        error:
          'Email is not verified yet. Please click the verification link in your email inbox and try again.',
      };
    }
    await ensureAdminAndSeed(refreshed);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify Admin session.',
    };
  }
}

export async function resendAdminVerificationEmail(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    return { ok: false, error: 'Please sign in with your Admin Email first.' };
  }
  try {
    await sendEmailVerification(user);
    return {
      ok: true,
      message: `Verification email re-sent to ${user.email}. Check your inbox and spam folder.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Could not resend verification email.'),
    };
  }
}

export async function requestAdminPasswordReset(
  identifier: string
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter your Admin Email or Username.' };
  }

  let targetEmail = '';
  if (trimmed.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      return { ok: false, error: 'Please enter a valid Admin Email address.' };
    }
    targetEmail = trimmed.toLowerCase();
  } else {
    const lookup = await resolveAuthLookup(trimmed);
    if (!lookup.found) {
      return {
        ok: false,
        error:
          lookup.dbError || 'Admin username not found. Enter your authorized Admin Email.',
      };
    }
    if (!lookup.hasRealEmail) {
      return {
        ok: false,
        error: 'Admin account does not have a real email linked.',
      };
    }
    targetEmail = lookup.authEmail;
  }

  try {
    await sendPasswordResetEmail(auth, targetEmail);
    return {
      ok: true,
      message: `Password reset link sent to ${maskEmail(targetEmail)}. Check your inbox to set or reset your Admin password.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: mapAuthErrorMessage(err, 'Unable to send Admin password reset email.'),
    };
  }
}

const inFlightEnsureProfilePromises = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfile(
  firebaseUser: FirebaseUser,
  extra?: { username?: string; mobile?: string; referCode?: string }
): Promise<UserProfile> {
  const existingPromise = inFlightEnsureProfilePromises.get(firebaseUser.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<UserProfile> => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
    }

    if (snap.exists()) {
      const data = snap.data();
      const existingUsername = String(data.username || '');
      const authEmail = String(firebaseUser.email || data.email || '').toLowerCase();
      const hasRealEmail = Boolean(authEmail && !authEmail.endsWith('@phone.amk40.local'));
      if (existingUsername && authEmail) {
        void syncUserAccountLookup(
          firebaseUser.uid,
          existingUsername,
          authEmail,
          hasRealEmail,
          String(data.mobile || '')
        );
      }
      return {
        ...data,
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      } as UserProfile;
    }

    const cleanedExtraName = (extra?.username || '')
      .trim()
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 20);
    const cleanedProviderName = (
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      ''
    )
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 15);

    let baseName =
      cleanedExtraName.length >= 2
        ? cleanedExtraName
        : cleanedProviderName.length >= 2
          ? cleanedProviderName
          : `user${firebaseUser.uid.slice(0, 6)}`;

    // Ensure chosen username does not collide with another user's accountLookup entry
    try {
      const candidateLookupId = await getUsernameLookupId(baseName);
      const candidateSnap = await getDoc(doc(db, 'accountLookup', candidateLookupId));
      if (candidateSnap.exists() && candidateSnap.data()?.uid !== firebaseUser.uid) {
        baseName = `${baseName.slice(0, 11)}${firebaseUser.uid.slice(0, 4)}`;
      }
    } catch {
      // Non-fatal; fallback suffix not required unless claimed
    }

    const ownCode =
      baseName.slice(0, 3).toLowerCase() + Math.floor(10 + Math.random() * 89);

    const rawEmail = firebaseUser.email || '';
    const isSyntheticPhoneEmail = rawEmail.endsWith('@phone.amk40.local');
    const verifiedMobile = firebaseUser.phoneNumber
      ? normalizeMobileNumber(firebaseUser.phoneNumber)
      : '';
    const cleanExtraMobile = extra?.mobile ? normalizeMobileNumber(extra.mobile) : '';
    const resolvedMobile = clip(verifiedMobile || cleanExtraMobile || '', 20);

    const newDoc = {
      uid: firebaseUser.uid,
      username: clip(baseName, 60),
      email: isSyntheticPhoneEmail ? '' : clip(rawEmail, 120),
      mobile: resolvedMobile,
      phoneVerified: Boolean(firebaseUser.phoneNumber),
      dateOfBirth: '',
      referCode: clip(extra?.referCode || '', 30),
      ownReferCode: clip(ownCode, 30),
      exp: 0,
      vipLevel: 1,
      balance: 0,
      creditRef: 0,
      exposure: 0,
      exposureLimit: 100000,
      commission: 0,
      status: 'Active' as const,
      role: 'user' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userRef, newDoc);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
    }

    if (rawEmail) {
      await syncUserAccountLookup(
        firebaseUser.uid,
        newDoc.username,
        rawEmail.toLowerCase(),
        !isSyntheticPhoneEmail,
        resolvedMobile
      );
    }

    return {
      ...newDoc,
      id: firebaseUser.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  })();

  inFlightEnsureProfilePromises.set(firebaseUser.uid, run);
  try {
    return await run;
  } finally {
    inFlightEnsureProfilePromises.delete(firebaseUser.uid);
  }
}

async function syncUserAccountLookup(
  uid: string,
  username: string,
  authEmail: string,
  hasRealEmail: boolean,
  mobile?: string
): Promise<void> {
  if (!authEmail) return;
  try {
    if (username) {
      const unameId = await getUsernameLookupId(username);
      const unameRef = doc(db, 'accountLookup', unameId);
      const unameSnap = await getDoc(unameRef);
      if (!unameSnap.exists()) {
        await setDoc(unameRef, {
          id: unameId,
          uid,
          authEmail: clip(authEmail, 120),
          hasRealEmail,
          phoneVerified: false,
          createdAt: serverTimestamp(),
        });
      }
    }
    if (hasRealEmail) {
      const emailId = await getEmailLookupId(authEmail);
      const emailRef = doc(db, 'accountLookup', emailId);
      const emailSnap = await getDoc(emailRef);
      if (!emailSnap.exists()) {
        await setDoc(emailRef, {
          id: emailId,
          uid,
          authEmail: clip(authEmail, 120),
          hasRealEmail: true,
          phoneVerified: false,
          createdAt: serverTimestamp(),
        });
      }
    }
    if (mobile) {
      const cleanMobile = normalizeMobileNumber(mobile);
      if (cleanMobile.length >= 10 && cleanMobile.length <= 15) {
        const phoneId = getMobileLookupId(cleanMobile);
        const phoneRef = doc(db, 'accountLookup', phoneId);
        const phoneSnap = await getDoc(phoneRef);
        if (!phoneSnap.exists()) {
          await setDoc(phoneRef, {
            id: phoneId,
            uid,
            authEmail: clip(authEmail, 120),
            hasRealEmail,
            phoneVerified: false,
            createdAt: serverTimestamp(),
          });
        }
      }
    }
  } catch {
    // Non-fatal if already claimed by another account
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { mobile?: string; dateOfBirth?: string; referCode?: string }
): Promise<{ ok: boolean; error?: string }> {
  const userRef = doc(db, 'users', uid);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (updates.dateOfBirth !== undefined) payload.dateOfBirth = clip(updates.dateOfBirth, 20);
  if (updates.referCode !== undefined) payload.referCode = clip(updates.referCode, 30);

  if (updates.mobile !== undefined) {
    const cleanNewMobile = normalizeMobileNumber(updates.mobile);
    if (cleanNewMobile && (cleanNewMobile.length < 10 || cleanNewMobile.length > 15)) {
      return { ok: false, error: 'Please enter a valid mobile number (10-15 digits).' };
    }

    try {
      const userSnap = await getDoc(userRef);
      const currentMobile = normalizeMobileNumber(userSnap.data()?.mobile || '');
      const currentEmail = String(userSnap.data()?.email || '');

      if (cleanNewMobile !== currentMobile) {
        if (cleanNewMobile) {
          const newLookupId = getMobileLookupId(cleanNewMobile);
          const existingSnap = await getDoc(doc(db, 'accountLookup', newLookupId));
          if (existingSnap.exists() && existingSnap.data()?.uid !== uid) {
            return { ok: false, error: 'This mobile number is already linked to another account.' };
          }
          if (!existingSnap.exists()) {
            const authEmail =
              currentEmail || `u_${cleanNewMobile}@phone.amk40.local`;
            await setDoc(doc(db, 'accountLookup', newLookupId), {
              id: newLookupId,
              uid,
              authEmail: clip(authEmail, 120),
              hasRealEmail: Boolean(currentEmail),
              createdAt: serverTimestamp(),
            });
          }
        }
        if (currentMobile) {
          const oldLookupId = getMobileLookupId(currentMobile);
          try {
            const oldSnap = await getDoc(doc(db, 'accountLookup', oldLookupId));
            if (oldSnap.exists() && oldSnap.data()?.uid === uid) {
              await deleteDoc(doc(db, 'accountLookup', oldLookupId));
            }
          } catch {
            // Ignore cleanup failure
          }
        }
      }
      payload.mobile = clip(cleanNewMobile, 20);
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to update mobile number.',
      };
    }
  }

  try {
    await updateDoc(userRef, payload);
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitDepositRequest(
  user: UserProfile,
  payload: {
    bank: BankMethod;
    channelType?: PaymentChannelType;
    accountType: string;
    accountNumber: string;
    amount: number;
    trxId: string;
    senderNumber: string;
    promo: string;
  }
): Promise<void> {
  const id = `tx-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  let bonus = 0;
  if (payload.promo.includes('6%')) bonus = Number((payload.amount * 0.06).toFixed(2));
  if (payload.promo.includes('100%')) bonus = payload.amount;

  const channelType: PaymentChannelType | undefined =
    payload.channelType === 'Agent'
      ? 'Agent'
      : payload.channelType === 'Personal'
      ? 'Personal'
      : undefined;

  const docData: Record<string, unknown> = {
    id,
    uid: user.uid,
    trxId: clip(payload.trxId.toUpperCase(), 60),
    date: new Date().toLocaleString('en-US'),
    createdAt: serverTimestamp(),
    type: 'deposit',
    playerId: user.uid,
    username: clip(user.username, 60),
    bank: clip(payload.bank, 60),
    accountType: clip(payload.accountType, 60),
    accountNumber: clip(payload.accountNumber, 40),
    senderNumber: clip(payload.senderNumber, 40),
    amount: Number(payload.amount),
    bonusAmount: bonus,
    promo: clip(payload.promo, 80),
    status: 'Pending',
    remark: clip(
      `Pending Admin Approval${channelType ? ` (${channelType})` : ''} (${payload.senderNumber})`,
      200
    ),
  };
  if (channelType) {
    docData.channelType = channelType;
  }

  try {
    await setDoc(doc(db, 'transactions', id), docData);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
  }
}

export async function submitWithdrawRequest(
  user: UserProfile,
  payload: {
    bank: BankMethod;
    accountNumber: string;
    amount: number;
  }
): Promise<{ ok: boolean; error?: string }> {
  if (payload.amount > user.balance) {
    return { ok: false, error: 'Insufficient wallet balance.' };
  }
  const id = `tx-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const trxId = 'WD' + Math.random().toString(36).substring(2, 10).toUpperCase();
  try {
    await setDoc(doc(db, 'transactions', id), {
      id,
      uid: user.uid,
      trxId,
      date: new Date().toLocaleString('en-US'),
      createdAt: serverTimestamp(),
      type: 'withdrawal',
      playerId: user.uid,
      username: clip(user.username, 60),
      bank: payload.bank,
      accountType: 'Personal',
      accountNumber: clip(payload.accountNumber, 40),
      senderNumber: clip(payload.accountNumber, 40),
      amount: Number(payload.amount),
      status: 'Pending',
      remark: clip(`Withdraw to ${payload.bank} ${payload.accountNumber}`, 200),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
  }
}

export async function bindUserEWallet(
  user: UserProfile,
  bank: BankMethod,
  accountNumber: string
): Promise<void> {
  const id = `ew-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`;
  try {
    await setDoc(doc(db, 'eWallets', id), {
      id,
      uid: user.uid,
      username: clip(user.username, 60),
      bank,
      accountNumber: clip(accountNumber, 20),
      accountName: clip(`${bank} ***${accountNumber.slice(-3)}`, 60),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `eWallets/${id}`);
  }
}

export async function removeUserEWallet(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'eWallets', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `eWallets/${id}`);
  }
}

export async function placeProductBet(
  user: UserProfile,
  product: GameItem,
  stake: number
): Promise<{ ok: boolean; error?: string }> {
  if (!product.active) {
    return { ok: false, error: 'This product is currently disabled by Admin.' };
  }
  if (user.status !== 'Active') {
    return { ok: false, error: `Account is ${user.status}.` };
  }
  if (user.balance < stake) {
    return { ok: false, error: 'Insufficient balance. Please deposit first.' };
  }

  const id = `bt-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const isSports = product.category === 'Cricket';
  const odds = isSports ? 1.85 : 2.0;
  const potentialProfit = Number((stake * (odds - 1)).toFixed(2));

  try {
    await setDoc(doc(db, 'bets', id), {
      id,
      uid: user.uid,
      betId: `MB-${Math.floor(100000 + Math.random() * 899999)}`,
      playerId: user.uid,
      username: clip(user.username, 60),
      productId: product.id,
      date: new Date().toLocaleString('en-US'),
      placedAt: serverTimestamp(),
      sport: isSports ? 'Cricket' : 'Casino',
      eventName: clip(product.title, 120),
      market: clip(product.category, 80),
      selection: isSports ? 'Match Winner' : 'Active Round',
      betType: isSports ? 'Back' : 'Casino',
      odds,
      gameTitle: clip(product.title, 100),
      provider: clip(product.provider, 60),
      stake: Number(stake),
      liability: Number(stake),
      potentialProfit,
      payout: 0,
      net: 0,
      status: 'Active',
      ipAddress: 'Verified Client',
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `bets/${id}`);
  }
}

export async function subscribeToInvestmentPlan(
  user: UserProfile,
  plan: InvestmentPlan,
  amount: number
): Promise<{ ok: boolean; error?: string }> {
  if (!plan.active) {
    return { ok: false, error: 'This investment plan is disabled.' };
  }
  if (amount < plan.minAmount || amount > plan.maxAmount) {
    return {
      ok: false,
      error: `Amount must be between ৳${plan.minAmount} and ৳${plan.maxAmount}.`,
    };
  }
  if (user.balance < amount) {
    return { ok: false, error: 'Insufficient wallet balance.' };
  }

  const id = `inv-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  try {
    await setDoc(doc(db, 'investments', id), {
      id,
      uid: user.uid,
      username: clip(user.username, 60),
      planId: plan.id,
      planName: clip(plan.name, 100),
      amount: Number(amount),
      dailyReturnPct: Number(plan.dailyReturnPct),
      durationDays: Number(plan.durationDays),
      totalReturnPaid: 0,
      status: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `investments/${id}`);
  }
}

// =========================================================
// Admin Write Operations + Atomic Audit Logs
// =========================================================

async function writeAuditLog(
  actor: { uid: string; email: string },
  entry: {
    action: AuditAction;
    targetUid?: string;
    targetUsername?: string;
    amount?: number;
    beforeBalance?: number;
    afterBalance?: number;
    remark: string;
  }
) {
  const id = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const payload: Record<string, unknown> = {
    id,
    action: entry.action,
    actorUid: actor.uid,
    actorEmail: clip(actor.email, 120),
    remark: clip(entry.remark, 300),
    createdAt: serverTimestamp(),
  };
  if (entry.targetUid !== undefined) payload.targetUid = entry.targetUid;
  if (entry.targetUsername !== undefined) payload.targetUsername = clip(entry.targetUsername, 60);
  if (entry.amount !== undefined) payload.amount = Number(entry.amount);
  if (entry.beforeBalance !== undefined) payload.beforeBalance = Number(entry.beforeBalance);
  if (entry.afterBalance !== undefined) payload.afterBalance = Number(entry.afterBalance);

  if (!auth.currentUser) return;
  await setDoc(doc(db, 'auditLogs', id), payload);
}

export async function adminSaveSiteConfig(
  actor: { uid: string; email: string },
  config: UnifiedSiteConfig
): Promise<void> {
  try {
    await setDoc(doc(db, 'config', 'site'), {
      siteName: clip(config.siteName || 'AMK40', 60),
      logoUrl: isSafeHttpUrl(config.logoUrl),
      domain: clip(config.domain, 120),
      copyrightYear: clip(config.copyrightYear, 10),
      marqueeMessage: clip(config.marqueeMessage, 500),
      marqueeMessageBn: clip(config.marqueeMessageBn, 500),
      promoBannerTitle: clip(config.promoBannerTitle, 150),
      maintenanceMode: Boolean(config.maintenanceMode),
      whatsappNumber: clip(config.whatsappNumber, 30),
      telegramLink: isSafeHttpUrl(config.telegramLink),
      supportEmail: clip(config.supportEmail, 120),
      facebookLink: isSafeHttpUrl(config.facebookLink),
      minDeposit: Number(config.minDeposit ?? 100),
      maxDeposit: Number(config.maxDeposit ?? 30000),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Updated site config (${config.siteName}, Maintenance=${config.maintenanceMode})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/site');
  }
}

export async function adminSaveAutoDepositConfig(
  config: AutoDepositSettings
): Promise<void> {
  try {
    await setDoc(doc(db, 'config', 'autoDeposit'), {
      appConnected: Boolean(config.appConnected),
      deviceName: clip(config.deviceName, 120),
      simSlot: clip(config.simSlot, 120),
      minAmount: Number(config.minAmount),
      maxAmount: Number(config.maxAmount),
      autoApproveLimit: Number(config.autoApproveLimit),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/autoDeposit');
  }
}

export async function adminUpsertBanner(
  actor: { uid: string; email: string },
  banner: PromoBanner
): Promise<void> {
  const id = sanitizeId(banner.id || `bnr-${Date.now()}`, 'bnr');
  try {
    await setDoc(doc(db, 'banners', id), {
      id,
      kicker: clip(banner.kicker, 80),
      headline: clip(banner.headline, 120),
      subline: clip(banner.subline, 200),
      badge: clip(banner.badge, 40),
      theme: banner.theme || 'emerald',
      imageUrl: isSafeHttpUrl(banner.imageUrl),
      category: clip(banner.category || 'Promotional', 50),
      active: Boolean(banner.active),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Saved banner: ${banner.headline} (active=${banner.active})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `banners/${id}`);
  }
}

export async function adminDeleteBanner(
  actor: { uid: string; email: string },
  id: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'banners', id));
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Deleted banner ${id}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banners/${id}`);
  }
}

export async function adminUpsertNotice(
  actor: { uid: string; email: string },
  notice: NoticeItem,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(notice.id || `ntc-${Date.now()}`, 'ntc');
  try {
    const ref = doc(db, 'notices', id);
    if (isNew) {
      await setDoc(ref, {
        id,
        title: clip(notice.title, 120),
        message: clip(notice.message, 500),
        messageBn: clip(notice.messageBn, 500),
        level: notice.level || 'info',
        active: Boolean(notice.active),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clip(notice.title, 120),
        message: clip(notice.message, 500),
        messageBn: clip(notice.messageBn, 500),
        level: notice.level || 'info',
        active: Boolean(notice.active),
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `${isNew ? 'Created' : 'Updated'} notice: ${notice.title}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `notices/${id}`);
  }
}

export async function adminDeleteNotice(
  actor: { uid: string; email: string },
  id: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', id));
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Deleted notice ${id}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `notices/${id}`);
  }
}

export async function adminUpsertProduct(
  actor: { uid: string; email: string },
  product: GameItem,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(product.id || `prd-${Date.now()}`, 'prd');
  const base = {
    id,
    title: clip(product.title, 100),
    zhTitle: clip(product.zhTitle || '', 100),
    provider: clip(product.provider, 60),
    providerId: clip(product.providerId || 'ag-open-platform', 60),
    gameCode: clip(product.gameCode || '', 100),
    agGameId: clip(product.agGameId || product.gameCode || '', 100),
    officialGameId: clip(product.officialGameId || '', 60),
    agCategoryCode: clip(product.agCategoryCode || 'AG_HOT_PG', 60),
    agType: clip(product.agType || 'SLOT', 30),
    category: product.category,
    description: clip(product.description || '', 500),
    price: Math.max(0, Number(product.price || 0)),
    imageUrl: isSafeHttpUrl(product.imageUrl),
    badge: clip(product.badge || '', 20),
    accentFrom: clip(product.accentFrom || '#0f766e', 20),
    accentTo: clip(product.accentTo || '#042f2e', 20),
    artType: clip(product.artType || 'money', 30),
    rtp: clip(product.rtp || '96.8%', 20),
    featured: Boolean(product.featured),
    isLive: Boolean(product.isLive),
    launchMode: product.launchMode || 'Official API',
    active: Boolean(product.active),
    updatedAt: serverTimestamp(),
  };
  const adminToken = getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';
  if (adminToken) {
    void syncBackendCatalogState(adminToken, {
      gameId: id,
      gameCode: base.agGameId || base.gameCode || id,
      active: base.active,
    });
  }
  if (!auth.currentUser) return;
  try {
    const ref = doc(db, 'products', id);
    const existingSnap = isNew ? null : await getDoc(ref);
    if (isNew || !existingSnap?.exists()) {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `${isNew ? 'Added' : 'Updated'} product ${product.title} (price=৳${base.price}, active=${base.active})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
  }
}

export async function adminDeleteProduct(
  actor: { uid: string; email: string },
  id: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'products', id));
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Deleted product ${id}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
  }
}

export async function adminUpsertInvestmentPlan(
  actor: { uid: string; email: string },
  plan: InvestmentPlan,
  isNew: boolean
): Promise<void> {
  const id = sanitizeId(plan.id || `pln-${Date.now()}`, 'pln');
  try {
    const ref = doc(db, 'investmentPlans', id);
    const minAmount = Math.max(1, Number(plan.minAmount || 100));
    const maxAmount = Math.max(minAmount, Number(plan.maxAmount || minAmount));
    const base = {
      id,
      name: clip(plan.name, 100),
      description: clip(plan.description || '', 500),
      minAmount,
      maxAmount,
      dailyReturnPct: Math.min(100, Math.max(0.1, Number(plan.dailyReturnPct || 1))),
      durationDays: Math.max(1, Math.round(Number(plan.durationDays || 1))),
      imageUrl: isSafeHttpUrl(plan.imageUrl),
      active: Boolean(plan.active),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `${isNew ? 'Created' : 'Updated'} investment plan ${plan.name} (active=${base.active})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `investmentPlans/${id}`);
  }
}

export async function adminDeleteInvestmentPlan(
  actor: { uid: string; email: string },
  id: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'investmentPlans', id));
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Deleted investment plan ${id}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `investmentPlans/${id}`);
  }
}

export async function adminUpsertPaymentCompany(
  actor: { uid: string; email: string },
  company: PaymentCompanyConfig,
  isNew: boolean
): Promise<{ ok: boolean; error?: string }> {
  const id = sanitizeId(
    company.id || `pm-${company.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    'pm'
  );
  const cleanCompany: PaymentCompanyConfig = {
    id,
    name: clip(company.name, 60),
    code: clip(company.code || company.name.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 12), 30),
    logoUrl: isSafeHttpUrl(company.logoUrl),
    accentColor: clip(company.accentColor || '#0F766E', 20),
    categoryType: company.categoryType || 'Mobile Wallet',
    supportsPersonal: Boolean(company.supportsPersonal),
    supportsAgent: Boolean(company.supportsAgent),
    sortOrder: Math.max(0, Math.min(1000, Number(company.sortOrder ?? 10))),
    active: Boolean(company.active),
    instructions: clip(company.instructions || '', 500),
    createdAt: company.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (!cleanCompany.name) {
    return { ok: false, error: 'Payment company name is required.' };
  }

  const hasFirebaseAdmin = Boolean(auth.currentUser);
  const adminToken =
    getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  if (adminToken) {
    const syncRes = await adminUpsertBackendPaymentCompany(
      cleanCompany,
      hasFirebaseAdmin ? 'firestore' : 'backend',
      adminToken
    );
    if (!hasFirebaseAdmin) {
      return syncRes.ok
        ? { ok: true }
        : { ok: false, error: syncRes.error || 'Failed to save payment company.' };
    }
  }

  if (!hasFirebaseAdmin) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    const ref = doc(db, 'paymentMethods', id);
    const existingSnap = isNew ? null : await getDoc(ref);
    const baseFields = {
      id,
      name: cleanCompany.name,
      code: cleanCompany.code || 'CUSTOM',
      logoUrl: cleanCompany.logoUrl || '',
      accentColor: cleanCompany.accentColor || '#0F766E',
      categoryType: cleanCompany.categoryType || 'Mobile Wallet',
      supportsPersonal: cleanCompany.supportsPersonal,
      supportsAgent: cleanCompany.supportsAgent,
      sortOrder: cleanCompany.sortOrder,
      active: cleanCompany.active,
      instructions: cleanCompany.instructions || '',
      updatedAt: serverTimestamp(),
    };

    if (isNew || !existingSnap?.exists()) {
      await setDoc(ref, {
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, baseFields);
    }

    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `${isNew ? 'Added' : 'Updated'} payment company ${cleanCompany.name} (active=${cleanCompany.active}, personal=${cleanCompany.supportsPersonal}, agent=${cleanCompany.supportsAgent})`,
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentMethods/${id}`);
  }
}

export async function adminDeletePaymentCompany(
  actor: { uid: string; email: string },
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanId = sanitizeId(id, 'pm');
  const hasFirebaseAdmin = Boolean(auth.currentUser);
  const adminToken =
    getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  if (adminToken) {
    const syncRes = await adminDeleteBackendPaymentCompany(
      cleanId,
      hasFirebaseAdmin ? 'firestore' : 'backend',
      adminToken
    );
    if (!hasFirebaseAdmin) {
      return syncRes.ok
        ? { ok: true }
        : { ok: false, error: syncRes.error || 'Failed to delete payment company.' };
    }
  }

  if (!hasFirebaseAdmin) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    await deleteDoc(doc(db, 'paymentMethods', cleanId));
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Deleted payment company ${cleanId}`,
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `paymentMethods/${cleanId}`);
  }
}

export async function adminUpsertBank(
  actor: { uid: string; email: string },
  bank: AdminBankAccount
): Promise<{ ok: boolean; error?: string }> {
  const id = sanitizeId(bank.id || `bk-${Date.now()}`, 'bk');
  const channelType: PaymentChannelType =
    bank.channelType === 'Agent' || bank.accountName.toLowerCase().includes('agent')
      ? 'Agent'
      : 'Personal';
  const cleanBank: AdminBankAccount = {
    id,
    companyId: clip(bank.companyId || '', 60),
    bankName: clip(bank.bankName, 60),
    category: bank.category === 'Withdrawal' ? 'Withdrawal' : 'Deposit',
    channelType,
    accountName: clip(bank.accountName, 80),
    accountNumber: clip(bank.accountNumber, 30),
    logoUrl: isSafeHttpUrl(bank.logoUrl),
    instructions: clip(bank.instructions || '', 500),
    active: Boolean(bank.active),
    createdAt: bank.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (!cleanBank.bankName || !cleanBank.accountName || !cleanBank.accountNumber) {
    return { ok: false, error: 'Company name, account name, and account number are required.' };
  }

  const hasFirebaseAdmin = Boolean(auth.currentUser);
  const adminToken =
    getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  if (adminToken) {
    const syncRes = await adminUpsertBackendPaymentBank(
      cleanBank,
      hasFirebaseAdmin ? 'firestore' : 'backend',
      adminToken
    );
    if (!hasFirebaseAdmin) {
      return syncRes.ok
        ? { ok: true }
        : { ok: false, error: syncRes.error || 'Failed to save payment account.' };
    }
  }

  if (!hasFirebaseAdmin) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    const ref = doc(db, 'banks', id);
    const existingSnap = await getDoc(ref);
    const createdAtValue = existingSnap.exists()
      ? existingSnap.data()?.createdAt || serverTimestamp()
      : serverTimestamp();

    await setDoc(ref, {
      id,
      companyId: cleanBank.companyId || '',
      bankName: cleanBank.bankName,
      category: cleanBank.category,
      channelType: cleanBank.channelType,
      accountName: cleanBank.accountName,
      accountNumber: cleanBank.accountNumber,
      logoUrl: cleanBank.logoUrl || '',
      instructions: cleanBank.instructions || '',
      active: cleanBank.active,
      createdAt: createdAtValue,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, {
      action: 'CONFIG_UPDATE',
      remark: `Saved payment account ${cleanBank.bankName} [${cleanBank.channelType}] (${cleanBank.category}) — ${cleanBank.accountNumber}`,
    });
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `banks/${id}`);
  }
}

export async function adminDeleteBank(
  id: string,
  actor?: { uid: string; email: string }
): Promise<{ ok: boolean; error?: string }> {
  const cleanId = sanitizeId(id, 'bk');
  const hasFirebaseAdmin = Boolean(auth.currentUser);
  const adminToken =
    getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';

  if (adminToken) {
    const syncRes = await adminDeleteBackendPaymentBank(
      cleanId,
      hasFirebaseAdmin ? 'firestore' : 'backend',
      adminToken
    );
    if (!hasFirebaseAdmin) {
      return syncRes.ok
        ? { ok: true }
        : { ok: false, error: syncRes.error || 'Failed to delete payment account.' };
    }
  }

  if (!hasFirebaseAdmin) {
    return { ok: false, error: 'Admin authentication required.' };
  }

  try {
    await deleteDoc(doc(db, 'banks', cleanId));
    if (actor) {
      await writeAuditLog(actor, {
        action: 'CONFIG_UPDATE',
        remark: `Deleted payment account ${cleanId}`,
      });
    }
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `banks/${cleanId}`);
  }
}

export async function reconcileBackendPaymentConfigToFirestore(
  companies: PaymentCompanyConfig[],
  banks: AdminBankAccount[]
): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    const adminToken =
      getAdminSessionToken() || (await auth.currentUser.getIdToken().catch(() => '')) || '';

    const [pmSnap, bkSnap] = await Promise.all([
      getDocs(collection(db, 'paymentMethods')),
      getDocs(collection(db, 'banks')),
    ]);

    const companyIds = new Set(companies.map((c) => sanitizeId(c.id, 'pm')));
    const bankIds = new Set(banks.map((b) => sanitizeId(b.id, 'bk')));
    const batch = writeBatch(db);

    pmSnap.docs.forEach((d) => {
      if (!companyIds.has(d.id)) {
        batch.delete(doc(db, 'paymentMethods', d.id));
      }
    });
    bkSnap.docs.forEach((d) => {
      if (!bankIds.has(d.id)) {
        batch.delete(doc(db, 'banks', d.id));
      }
    });

    const existingPm = new Map(pmSnap.docs.map((d) => [d.id, d.data()]));
    companies.forEach((c) => {
      const id = sanitizeId(c.id, 'pm');
      const prev = existingPm.get(id);
      batch.set(doc(db, 'paymentMethods', id), {
        id,
        name: clip(c.name, 60),
        code: clip(c.code || c.name.toUpperCase(), 30),
        logoUrl: isSafeHttpUrl(c.logoUrl),
        accentColor: clip(c.accentColor || '#0F766E', 20),
        categoryType: c.categoryType || 'Mobile Wallet',
        supportsPersonal: Boolean(c.supportsPersonal),
        supportsAgent: Boolean(c.supportsAgent),
        sortOrder: Number(c.sortOrder ?? 10),
        active: Boolean(c.active),
        instructions: clip(c.instructions || '', 500),
        createdAt: prev?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    const existingBk = new Map(bkSnap.docs.map((d) => [d.id, d.data()]));
    banks.forEach((b) => {
      const id = sanitizeId(b.id, 'bk');
      const prev = existingBk.get(id);
      batch.set(doc(db, 'banks', id), {
        id,
        companyId: clip(b.companyId || '', 60),
        bankName: clip(b.bankName, 60),
        category: b.category === 'Withdrawal' ? 'Withdrawal' : 'Deposit',
        channelType: b.channelType === 'Agent' ? 'Agent' : 'Personal',
        accountName: clip(b.accountName, 80),
        accountNumber: clip(b.accountNumber, 30),
        logoUrl: isSafeHttpUrl(b.logoUrl),
        instructions: clip(b.instructions || '', 500),
        active: Boolean(b.active),
        createdAt: prev?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    if (adminToken) {
      await syncPaymentCatalogToBackend({ mode: 'mark_synced' }, adminToken);
    }
    return true;
  } catch {
    return false;
  }
}

export async function adminProcessTransaction(
  actor: { uid: string; email: string },
  txId: string,
  decision: 'Completed' | 'Rejected',
  customRemark?: string
): Promise<{ ok: boolean; error?: string }> {
  const txRef = doc(db, 'transactions', txId);
  const stId = `st-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const audId = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;

  try {
    await runTransaction(db, async (tx) => {
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) throw new Error('Transaction not found.');
      const txData = txSnap.data();
      if (txData.status !== 'Pending') throw new Error('Transaction already processed.');

      const userRef = doc(db, 'users', txData.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Player account not found.');
      const userData = userSnap.data();

      const beforeBalance = Number(userData.balance || 0);
      let afterBalance = beforeBalance;
      const isDep = txData.type === 'deposit';
      const totalCredit = Number(txData.amount || 0) + Number(txData.bonusAmount || 0);

      if (decision === 'Completed') {
        if (isDep) {
          afterBalance = Number((beforeBalance + totalCredit).toFixed(2));
        } else {
          if (beforeBalance < Number(txData.amount)) {
            throw new Error('Insufficient player balance for withdrawal approval.');
          }
          afterBalance = Number((beforeBalance - Number(txData.amount)).toFixed(2));
        }

        tx.update(userRef, {
          balance: afterBalance,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'statements', stId), {
          id: stId,
          uid: txData.uid,
          username: clip(txData.username, 60),
          date: new Date().toLocaleString('en-US'),
          kind: isDep ? 'Credits' : 'Debits',
          amount: isDep ? totalCredit : -Number(txData.amount),
          balanceAfter: afterBalance,
          remark: clip(
            `${isDep ? 'Deposit Approved' : 'Withdrawal Approved'} · TrxID ${txData.trxId}`,
            250
          ),
          createdAt: serverTimestamp(),
        });
      }

      tx.update(txRef, {
        status: decision,
        remark: clip(
          customRemark || (decision === 'Completed' ? 'Approved by Admin' : 'Rejected by Admin'),
          200
        ),
        processedBy: actor.uid,
        processedAt: serverTimestamp(),
      });

      const action: AuditAction = isDep
        ? decision === 'Completed'
          ? 'DEPOSIT_APPROVE'
          : 'DEPOSIT_REJECT'
        : decision === 'Completed'
        ? 'WITHDRAW_APPROVE'
        : 'WITHDRAW_REJECT';

      tx.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action,
        actorUid: actor.uid,
        actorEmail: clip(actor.email, 120),
        targetUid: txData.uid,
        targetUsername: clip(txData.username, 60),
        amount: Number(isDep && decision === 'Completed' ? totalCredit : txData.amount),
        beforeBalance,
        afterBalance,
        remark: clip(`${action} TrxID ${txData.trxId}`, 300),
        createdAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      return { ok: false, error: err.message };
    }
    handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
  }
}

export async function adminAdjustUserBalance(
  actor: { uid: string; email: string },
  targetUid: string,
  action: 'Deposit' | 'Withdraw',
  amount: number,
  remark: string
): Promise<{ ok: boolean; error?: string }> {
  if (amount <= 0) return { ok: false, error: 'Amount must be greater than 0.' };
  const userRef = doc(db, 'users', targetUid);
  const stId = `st-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const audId = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data();
      const beforeBalance = Number(u.balance || 0);
      if (action === 'Withdraw' && beforeBalance < amount) {
        throw new Error(`Insufficient balance for ${u.username}.`);
      }
      const afterBalance =
        action === 'Deposit'
          ? Number((beforeBalance + amount).toFixed(2))
          : Number((beforeBalance - amount).toFixed(2));

      tx.update(userRef, {
        balance: afterBalance,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'statements', stId), {
        id: stId,
        uid: targetUid,
        username: clip(u.username, 60),
        date: new Date().toLocaleString('en-US'),
        kind: action === 'Deposit' ? 'Credits' : 'Debits',
        amount: action === 'Deposit' ? amount : -amount,
        balanceAfter: afterBalance,
        remark: clip(remark || `Agent ${action}`, 250),
        createdAt: serverTimestamp(),
      });

      tx.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'BANKING_ADJUST',
        actorUid: actor.uid,
        actorEmail: clip(actor.email, 120),
        targetUid,
        targetUsername: clip(u.username, 60),
        amount: Number(amount),
        beforeBalance,
        afterBalance,
        remark: clip(`${action} BDT ${amount} — ${remark || 'Admin Transfer'}`, 300),
        createdAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      return { ok: false, error: err.message };
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function adminUpdateUserControl(
  actor: { uid: string; email: string },
  targetUid: string,
  updates: Partial<Pick<UserProfile, 'status' | 'creditRef' | 'exposureLimit' | 'vipLevel'>>
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.creditRef !== undefined) payload.creditRef = Math.max(0, Number(updates.creditRef));
  if (updates.exposureLimit !== undefined) payload.exposureLimit = Math.max(0, Number(updates.exposureLimit));
  if (updates.vipLevel !== undefined) payload.vipLevel = Math.min(10, Math.max(1, Number(updates.vipLevel)));

  try {
    await updateDoc(doc(db, 'users', targetUid), payload);
    await writeAuditLog(actor, {
      action: 'USER_STATUS',
      targetUid,
      remark: `Updated user control: ${JSON.stringify(updates)}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminTopUpBalance(
  actor: { uid: string; email: string },
  amount: number
): Promise<void> {
  if (amount <= 0) return;
  const adminRef = doc(db, 'admins', actor.uid);
  const audId = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(adminRef);
      if (!snap.exists()) throw new Error('Admin profile not found.');
      const beforeBalance = Number(snap.data().mainBalance || 0);
      const afterBalance = Number((beforeBalance + amount).toFixed(2));
      tx.update(adminRef, {
        mainBalance: afterBalance,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'BANKING_ADJUST',
        actorUid: actor.uid,
        actorEmail: clip(actor.email, 120),
        amount: Number(amount),
        beforeBalance,
        afterBalance,
        remark: `Agent Main Balance Top-Up +BDT ${amount}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${actor.uid}`);
  }
}

export async function adminSettleBet(
  actor: { uid: string; email: string },
  betId: string,
  outcome: 'Won' | 'Lost'
): Promise<{ ok: boolean; error?: string }> {
  const betRef = doc(db, 'bets', betId);
  const stId = `st-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const audId = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;

  try {
    await runTransaction(db, async (tx) => {
      const betSnap = await tx.get(betRef);
      if (!betSnap.exists()) throw new Error('Bet not found.');
      const b = betSnap.data();
      if (b.status !== 'Active') throw new Error('Bet already settled.');

      const userRef = doc(db, 'users', b.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data();

      const beforeBalance = Number(u.balance || 0);
      const stake = Number(b.stake || 0);
      const profit = Number(b.potentialProfit || stake);
      const payout = outcome === 'Won' ? Number((stake + profit).toFixed(2)) : 0;
      const net = outcome === 'Won' ? profit : -stake;
      const afterBalance =
        outcome === 'Won'
          ? Number((beforeBalance + profit).toFixed(2))
          : Number(Math.max(0, beforeBalance - stake).toFixed(2));

      tx.update(betRef, { status: outcome, payout, net });
      tx.update(userRef, {
        balance: afterBalance,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'statements', stId), {
        id: stId,
        uid: b.uid,
        username: clip(b.username, 60),
        date: new Date().toLocaleString('en-US'),
        kind: outcome === 'Won' ? 'Credits' : 'Debits',
        amount: net,
        balanceAfter: afterBalance,
        remark: clip(`Bet ${outcome}: ${b.gameTitle} (${b.betId})`, 250),
        createdAt: serverTimestamp(),
      });
      tx.set(doc(db, 'auditLogs', audId), {
        id: audId,
        action: 'BET_SETTLE',
        actorUid: actor.uid,
        actorEmail: clip(actor.email, 120),
        targetUid: b.uid,
        targetUsername: clip(b.username, 60),
        amount: Math.abs(net),
        beforeBalance,
        afterBalance,
        remark: clip(`Settled bet ${b.betId} as ${outcome}`, 300),
        createdAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      return { ok: false, error: err.message };
    }
    handleFirestoreError(err, OperationType.WRITE, `bets/${betId}`);
  }
}

export async function adminProcessInvestment(
  actor: { uid: string; email: string },
  invId: string,
  action: 'Approve' | 'Reject' | 'CreditROI' | 'Complete'
): Promise<{ ok: boolean; error?: string }> {
  const invRef = doc(db, 'investments', invId);
  const stId = `st-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const audId = `aud-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Investment record not found.');
      const inv = invSnap.data();

      const userRef = doc(db, 'users', inv.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data();
      const beforeBalance = Number(u.balance || 0);
      let afterBalance = beforeBalance;

      if (action === 'Approve') {
        if (inv.status !== 'Pending') throw new Error('Only pending investments can be approved.');
        if (beforeBalance < Number(inv.amount)) throw new Error('User has insufficient balance.');
        afterBalance = Number((beforeBalance - Number(inv.amount)).toFixed(2));
        tx.update(userRef, { balance: afterBalance, updatedAt: serverTimestamp() });
        tx.update(invRef, { status: 'Active', updatedAt: serverTimestamp() });
        tx.set(doc(db, 'statements', stId), {
          id: stId,
          uid: inv.uid,
          username: clip(inv.username, 60),
          date: new Date().toLocaleString('en-US'),
          kind: 'Debits',
          amount: -Number(inv.amount),
          balanceAfter: afterBalance,
          remark: clip(`Investment Activated: ${inv.planName}`, 250),
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'auditLogs', audId), {
          id: audId,
          action: 'INVESTMENT_APPROVE',
          actorUid: actor.uid,
          actorEmail: clip(actor.email, 120),
          targetUid: inv.uid,
          targetUsername: clip(inv.username, 60),
          amount: Number(inv.amount),
          beforeBalance,
          afterBalance,
          remark: clip(`Approved investment ${inv.planName} (৳${inv.amount})`, 300),
          createdAt: serverTimestamp(),
        });
      } else if (action === 'Reject') {
        if (inv.status !== 'Pending') throw new Error('Only pending investments can be rejected.');
        tx.update(invRef, { status: 'Rejected', updatedAt: serverTimestamp() });
        tx.set(doc(db, 'auditLogs', audId), {
          id: audId,
          action: 'INVESTMENT_APPROVE',
          actorUid: actor.uid,
          actorEmail: clip(actor.email, 120),
          targetUid: inv.uid,
          targetUsername: clip(inv.username, 60),
          amount: Number(inv.amount),
          beforeBalance,
          afterBalance,
          remark: clip(`Rejected investment ${inv.planName}`, 300),
          createdAt: serverTimestamp(),
        });
      } else if (action === 'CreditROI') {
        if (inv.status !== 'Active') throw new Error('Only active investments earn ROI.');
        const roi = Number(((Number(inv.amount) * Number(inv.dailyReturnPct)) / 100).toFixed(2));
        afterBalance = Number((beforeBalance + roi).toFixed(2));
        const nextPaid = Number((Number(inv.totalReturnPaid || 0) + roi).toFixed(2));
        tx.update(userRef, { balance: afterBalance, updatedAt: serverTimestamp() });
        tx.update(invRef, { totalReturnPaid: nextPaid, updatedAt: serverTimestamp() });
        tx.set(doc(db, 'statements', stId), {
          id: stId,
          uid: inv.uid,
          username: clip(inv.username, 60),
          date: new Date().toLocaleString('en-US'),
          kind: 'Credits',
          amount: roi,
          balanceAfter: afterBalance,
          remark: clip(`Daily ROI (${inv.dailyReturnPct}%): ${inv.planName}`, 250),
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'auditLogs', audId), {
          id: audId,
          action: 'INVESTMENT_ROI',
          actorUid: actor.uid,
          actorEmail: clip(actor.email, 120),
          targetUid: inv.uid,
          targetUsername: clip(inv.username, 60),
          amount: roi,
          beforeBalance,
          afterBalance,
          remark: clip(`Credited daily ROI ৳${roi} for ${inv.planName}`, 300),
          createdAt: serverTimestamp(),
        });
      } else if (action === 'Complete') {
        if (inv.status !== 'Active') throw new Error('Only active investments can be completed.');
        afterBalance = Number((beforeBalance + Number(inv.amount)).toFixed(2));
        tx.update(userRef, { balance: afterBalance, updatedAt: serverTimestamp() });
        tx.update(invRef, { status: 'Completed', updatedAt: serverTimestamp() });
        tx.set(doc(db, 'statements', stId), {
          id: stId,
          uid: inv.uid,
          username: clip(inv.username, 60),
          date: new Date().toLocaleString('en-US'),
          kind: 'Credits',
          amount: Number(inv.amount),
          balanceAfter: afterBalance,
          remark: clip(`Investment Matured Principal Return: ${inv.planName}`, 250),
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'auditLogs', audId), {
          id: audId,
          action: 'INVESTMENT_ROI',
          actorUid: actor.uid,
          actorEmail: clip(actor.email, 120),
          targetUid: inv.uid,
          targetUsername: clip(inv.username, 60),
          amount: Number(inv.amount),
          beforeBalance,
          afterBalance,
          remark: clip(`Completed investment & returned principal ৳${inv.amount}`, 300),
          createdAt: serverTimestamp(),
        });
      }
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission')) {
      return { ok: false, error: err.message };
    }
    handleFirestoreError(err, OperationType.WRITE, `investments/${invId}`);
  }
}

// =========================================================
// Gaming Integration Operations (Providers, Categories, API Tests, Launch)
// =========================================================

export function normalizeProviderStatus(
  raw: unknown,
  enabled: boolean
): GameProviderConfig['connectionStatus'] {
  if (!enabled) return 'Disconnected';
  if (raw === 'Connected') return 'Connected';
  if (raw === 'Disconnected' || raw === 'Disabled' || raw === 'Error') return 'Disconnected';
  return 'Not Configured';
}

export async function adminUpsertGameProvider(
  actor: { uid: string; email: string },
  provider: GameProviderConfig
): Promise<void> {
  const id = sanitizeId(provider.id, 'prv');
  const enabled = Boolean(provider.enabled);
  const connectionStatus = normalizeProviderStatus(provider.connectionStatus, enabled);
  const payload: Record<string, unknown> = {
    id,
    name: clip(provider.name, 80),
    code: clip(provider.code, 20),
    enabled,
    environment: provider.environment,
    walletMode: provider.walletMode,
    apiBaseUrl: clip(provider.apiBaseUrl, 300),
    operatorId: clip(provider.operatorId, 80),
    currency: clip(provider.currency || 'BDT', 10),
    supportedCategories:
      provider.supportedCategories && provider.supportedCategories.length > 0
        ? provider.supportedCategories.slice(0, 20)
        : ['Slot Games'],
    commercialLicenseVerified: Boolean(provider.commercialLicenseVerified),
    jurisdictionApproved: Boolean(provider.jurisdictionApproved),
    officialApiApproved: Boolean(provider.officialApiApproved),
    licenseAuthority: clip(provider.licenseAuthority || '', 120),
    restrictedCountries: clip(provider.restrictedCountries || '', 250),
    connectionStatus,
    lastStatusMessage: clip(provider.lastStatusMessage || '', 300),
    accentColor: clip(provider.accentColor || '#0f766e', 20),
    updatedAt: serverTimestamp(),
  };
  if (provider.lastTestedAt) payload.lastTestedAt = clip(provider.lastTestedAt, 60);
  if (provider.lastLatencyMs !== undefined) payload.lastLatencyMs = Number(provider.lastLatencyMs);

  const adminToken = getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';
  if (adminToken) {
    void syncBackendCatalogState(adminToken, {
      providerId: id,
      providerEnabled: enabled,
    });
  }
  if (!auth.currentUser) return;
  try {
    await setDoc(doc(db, 'gameProviders', id), payload);
    await writeAuditLog(actor, {
      action: 'PROVIDER_UPDATE',
      remark: `Updated provider ${provider.name} (enabled=${provider.enabled}, env=${provider.environment}, license=${provider.commercialLicenseVerified})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gameProviders/${id}`);
  }
}

export async function adminUpsertGameCategory(
  actor: { uid: string; email: string },
  category: GameCategoryConfig
): Promise<void> {
  const id = sanitizeId(category.id, 'cat');
  try {
    await setDoc(doc(db, 'gameCategories', id), {
      id,
      name: clip(category.name, 60),
      slug: clip(category.slug, 60),
      enabled: Boolean(category.enabled),
      sortOrder: Math.max(0, Math.min(1000, Number(category.sortOrder || 0))),
      description: clip(category.description, 300),
      iconKey: clip(category.iconKey, 40),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(actor, {
      action: 'CATEGORY_UPDATE',
      remark: `Updated category ${category.name} (enabled=${category.enabled}, order=${category.sortOrder})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gameCategories/${id}`);
  }
}

export async function adminCreateApiErrorLog(
  actorUid: string,
  entry: Omit<ApiErrorLogEntry, 'id' | 'createdAt' | 'actorUid'>
): Promise<void> {
  const id = `err-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
  const payload: Record<string, unknown> = {
    id,
    providerId: clip(entry.providerId, 80),
    providerName: clip(entry.providerName, 80),
    endpoint: clip(entry.endpoint, 300),
    errorCode: clip(entry.errorCode, 60),
    message: clip(entry.message, 400),
    httpStatus: Number(entry.httpStatus || 500),
    actorUid: clip(actorUid, 128),
    createdAt: serverTimestamp(),
  };
  if (entry.latencyMs !== undefined) payload.latencyMs = Number(entry.latencyMs);
  if (!auth.currentUser) return;
  try {
    await setDoc(doc(db, 'apiErrorLogs', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `apiErrorLogs/${id}`);
  }
}

export async function adminDeleteApiErrorLog(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'apiErrorLogs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `apiErrorLogs/${id}`);
  }
}

export async function fetchBackendProviderEnvStatus(): Promise<{
  ok: boolean;
  providers?: BackendProviderEnvStatus[];
  error?: string;
}> {
  try {
    const token =
      getAdminSessionToken() || (await auth.currentUser?.getIdToken().catch(() => '')) || '';
    if (!token) {
      return { ok: false, error: 'Admin authentication required.' };
    }
    const res = await fetch('/api/ag/status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      providerId?: string;
      providerName?: string;
      envKeys?: { name: string; configured: boolean }[];
      allSecretsConfigured?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to fetch AG Open Platform status.' };
    }
    return {
      ok: true,
      providers: [
        {
          providerId: data.providerId || 'ag-open-platform',
          providerName: data.providerName || 'AG Open Platform',
          envKeys: data.envKeys || [],
          allSecretsConfigured: Boolean(data.allSecretsConfigured),
        },
      ],
    };
  } catch {
    return { ok: false, error: 'Failed to reach backend AG status API.' };
  }
}

export async function testProviderApiConnection(
  actor: { uid: string; email: string },
  provider: GameProviderConfig
): Promise<{
  ok: boolean;
  status: GameProviderConfig['connectionStatus'];
  message: string;
  latencyMs?: number;
}> {
  const user = auth.currentUser;
  const adminToken = getAdminSessionToken();
  if (!user && !adminToken) {
    return { ok: false, status: 'Disconnected', message: 'Admin authentication required.' };
  }
  try {
    const token = adminToken || (user ? await user.getIdToken() : '');
    const res = await fetch('/api/ag/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      status?: GameProviderConfig['connectionStatus'];
      errorCode?: string;
      httpStatus?: number;
      endpoint?: string;
      latencyMs?: number;
      message?: string;
    };

    const nextStatus: GameProviderConfig['connectionStatus'] = normalizeProviderStatus(
      data.status || (res.ok && data.ok ? 'Connected' : 'Not Configured'),
      provider.enabled
    );
    const msg = data.message || 'AG V5 connection test completed.';
    const nowIso = new Date().toISOString();

    await adminUpsertGameProvider(actor, {
      ...provider,
      connectionStatus: nextStatus,
      lastTestedAt: nowIso,
      lastLatencyMs: data.latencyMs ?? 0,
      lastStatusMessage: msg,
    });

    await writeAuditLog(actor, {
      action: 'API_TEST',
      remark: `API Test ${provider.name}: ${nextStatus} — ${msg}`,
    });

    if (!res.ok || !data.ok) {
      await adminCreateApiErrorLog(actor.uid, {
        providerId: provider.id,
        providerName: provider.name,
        endpoint: data.endpoint || '/game/v5/merchant/info',
        errorCode: data.errorCode || `HTTP_${res.status}`,
        message: msg,
        httpStatus: data.httpStatus || res.status,
        latencyMs: data.latencyMs ?? 0,
      });
    }

    return {
      ok: Boolean(res.ok && data.ok),
      status: nextStatus,
      message: msg,
      latencyMs: data.latencyMs,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach backend AG API test endpoint.';
    await adminCreateApiErrorLog(actor.uid, {
      providerId: provider.id,
      providerName: provider.name,
      endpoint: '/game/v5/merchant/info',
      errorCode: 'CLIENT_NETWORK_ERROR',
      message: msg,
      httpStatus: 0,
    });
    return { ok: false, status: 'Disconnected', message: msg };
  }
}

export async function recordUserRecentlyPlayed(
  uid: string,
  game: GameItem
): Promise<void> {
  if (!auth.currentUser) return;
  const id = sanitizeId(`${uid}_${game.id}`, 'rp');
  try {
    await setDoc(doc(db, 'recentlyPlayed', id), {
      id,
      uid,
      gameId: clip(game.id, 128),
      gameTitle: clip(game.title, 100),
      provider: clip(game.provider, 60),
      providerId: clip(game.providerId || '', 60),
      category: clip(game.category, 60),
      artType: clip(game.artType || 'money', 30),
      accentFrom: clip(game.accentFrom || '#0f766e', 20),
      accentTo: clip(game.accentTo || '#042f2e', 20),
      playedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal history tracking
  }
}

export async function requestOfficialGameLaunch(
  user: UserProfile,
  game: GameItem,
  providerConfig?: GameProviderConfig
): Promise<{
  ok: boolean;
  launchBlocked?: boolean;
  errorCode?: string;
  reason: string;
  gameUrl?: string;
  expireTime?: number;
}> {
  const backendToken = getBackendToken();
  const fbUser = auth.currentUser;
  const token = backendToken || (fbUser ? await fbUser.getIdToken() : '');
  if (!token) {
    return { ok: false, launchBlocked: true, reason: 'Please sign in first.' };
  }

  const providerId = game.providerId || 'ag-open-platform';
  const providerName = providerConfig?.name || game.provider;
  const sessionId = `gs-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;

  try {
    const res = await fetch('/api/ag/launch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        providerId,
        gameId: game.id,
        gameCode: game.agGameId || game.gameCode || game.id,
        gameTitle: game.title,
        category: game.category,
        enabled: providerConfig?.enabled ?? true,
        active: game.active,
        playerBalance: user.balance,
      }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      launchBlocked?: boolean;
      errorCode?: string;
      reason?: string;
      message?: string;
      gameUrl?: string;
      expireTime?: number;
    };

    const launchOk = Boolean(res.ok && data.ok && !data.launchBlocked && data.gameUrl);
    const reason = data.reason || data.message || 'Official AG V5 launch check completed.';

    if (fbUser) {
      try {
        await setDoc(doc(db, 'gameSessions', sessionId), {
          id: sessionId,
          uid: user.uid,
          username: clip(user.username, 60),
          gameId: clip(game.id, 128),
          gameTitle: clip(game.title, 100),
          providerId: clip(providerId, 60),
          providerName: clip(providerName, 80),
          category: clip(game.category, 60),
          launchStatus: launchOk ? 'Authorized' : 'Blocked - Missing API/License',
          reason: clip(reason, 300),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal session audit write
      }
      await recordUserRecentlyPlayed(user.uid, game);
    }

    return {
      ok: launchOk,
      launchBlocked: !launchOk,
      errorCode: data.errorCode,
      reason,
      gameUrl: data.gameUrl,
      expireTime: data.expireTime,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AG launch service.';
    return { ok: false, launchBlocked: true, errorCode: 'NETWORK_ERROR', reason: msg };
  }
}

// =========================================================
// Real-Time Firestore Subscriptions (onSnapshot)
// =========================================================

export function subscribePublicCatalog(callbacks: {
  onSiteConfig: (cfg: UnifiedSiteConfig, fromDb: boolean) => void;
  onBanners: (banners: PromoBanner[]) => void;
  onNotices: (notices: NoticeItem[]) => void;
  onProducts: (products: GameItem[]) => void;
  onInvestmentPlans: (plans: InvestmentPlan[]) => void;
  onGameProviders?: (providers: GameProviderConfig[]) => void;
  onGameCategories?: (categories: GameCategoryConfig[]) => void;
}): () => void {
  const unsubSite = onSnapshot(
    doc(db, 'config', 'site'),
    (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        callbacks.onSiteConfig(
          {
            siteName: d.siteName || INITIAL_UNIFIED_SITE_CONFIG.siteName,
            logoUrl: d.logoUrl || '',
            domain: d.domain || INITIAL_UNIFIED_SITE_CONFIG.domain,
            copyrightYear: d.copyrightYear || '2026',
            marqueeMessage: d.marqueeMessage || '',
            marqueeMessageBn: d.marqueeMessageBn || '',
            promoBannerTitle: d.promoBannerTitle || '',
            maintenanceMode: Boolean(d.maintenanceMode),
            whatsappNumber: d.whatsappNumber || '',
            telegramLink: d.telegramLink || '',
            supportEmail: d.supportEmail || '',
            facebookLink: d.facebookLink || '',
            minDeposit: Number(d.minDeposit ?? 100),
            maxDeposit: Number(d.maxDeposit ?? 30000),
          },
          true
        );
      } else {
        callbacks.onSiteConfig(INITIAL_UNIFIED_SITE_CONFIG, false);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'config/site')
  );

  const unsubBanners = onSnapshot(
    collection(db, 'banners'),
    (snap) => {
      if (snap.empty) {
        callbacks.onBanners(PROMO_BANNERS);
      } else {
        callbacks.onBanners(
          snap.docs.map((d) => ({ ...(d.data() as PromoBanner), id: d.id }))
        );
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'banners')
  );

  const unsubNotices = onSnapshot(
    collection(db, 'notices'),
    (snap) => {
      if (snap.empty) {
        callbacks.onNotices(INITIAL_NOTICES);
      } else {
        callbacks.onNotices(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as NoticeItem),
              id: d.id,
              createdAt: toIsoString(data.createdAt),
              updatedAt: toIsoString(data.updatedAt),
            };
          })
        );
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notices')
  );

  const unsubProducts = onSnapshot(
    collection(db, 'products'),
    (snap) => {
      if (snap.empty) {
        callbacks.onProducts(INITIAL_PRODUCTS);
      } else {
        const dbItems = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              ...(data as GameItem),
              id: d.id,
              price: Number(data.price ?? 50),
              featured: Boolean(data.featured),
              isLive: Boolean(data.isLive),
              launchMode: (data.launchMode as GameItem['launchMode']) || 'Official API',
              active: data.active !== false,
              createdAt: toIsoString(data.createdAt),
              updatedAt: toIsoString(data.updatedAt),
            };
          })
          .filter((item) => item.providerId === 'ag-open-platform');
        const existingIds = new Set(dbItems.map((i) => i.id));
        const missingFromDb = INITIAL_PRODUCTS.filter((p) => !existingIds.has(p.id));
        callbacks.onProducts([...dbItems, ...missingFromDb]);
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'products')
  );

  const unsubPlans = onSnapshot(
    collection(db, 'investmentPlans'),
    (snap) => {
      if (snap.empty) {
        callbacks.onInvestmentPlans(INITIAL_INVESTMENT_PLANS);
      } else {
        callbacks.onInvestmentPlans(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              ...(data as InvestmentPlan),
              id: d.id,
              active: data.active !== false,
              createdAt: toIsoString(data.createdAt),
              updatedAt: toIsoString(data.updatedAt),
            };
          })
        );
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'investmentPlans')
  );

  const unsubProviders = onSnapshot(
    collection(db, 'gameProviders'),
    (snap) => {
      if (!callbacks.onGameProviders) return;
      if (snap.empty) {
        callbacks.onGameProviders(INITIAL_GAME_PROVIDERS);
      } else {
        const dbList = snap.docs
          .filter((d) => d.id === 'ag-open-platform')
          .map((d) => {
            const data = d.data();
            const enabled = data.enabled !== false;
            return {
              ...(data as GameProviderConfig),
              id: d.id,
              enabled,
              connectionStatus: normalizeProviderStatus(data.connectionStatus, enabled),
              updatedAt: toIsoString(data.updatedAt),
            };
          });
        callbacks.onGameProviders(dbList.length > 0 ? dbList : INITIAL_GAME_PROVIDERS);
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'gameProviders')
  );

  const unsubCategories = onSnapshot(
    collection(db, 'gameCategories'),
    (snap) => {
      if (!callbacks.onGameCategories) return;
      if (snap.empty) {
        callbacks.onGameCategories(INITIAL_GAME_CATEGORIES);
      } else {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            ...(data as GameCategoryConfig),
            id: d.id,
            sortOrder: Number(data.sortOrder ?? 99),
            updatedAt: toIsoString(data.updatedAt),
          };
        });
        const existingIds = new Set(list.map((c) => c.id));
        const missing = INITIAL_GAME_CATEGORIES.filter((c) => !existingIds.has(c.id));
        const combined = [...list, ...missing].sort((a, b) => a.sortOrder - b.sortOrder);
        callbacks.onGameCategories(combined);
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'gameCategories')
  );

  return () => {
    unsubSite();
    unsubBanners();
    unsubNotices();
    unsubProducts();
    unsubPlans();
    unsubProviders();
    unsubCategories();
  };
}

export function subscribePublicPaymentCompanies(
  onCompanies: (companies: PaymentCompanyConfig[], fromDb: boolean) => void
): () => void {
  return onSnapshot(
    collection(db, 'paymentMethods'),
    (snap) => {
      if (snap.empty) {
        onCompanies(INITIAL_PAYMENT_COMPANIES, false);
      } else {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              ...(data as PaymentCompanyConfig),
              id: d.id,
              supportsPersonal: data.supportsPersonal !== false,
              supportsAgent: data.supportsAgent !== false,
              sortOrder: Number(data.sortOrder ?? 10),
              active: data.active !== false,
              createdAt: toIsoString(data.createdAt),
              updatedAt: toIsoString(data.updatedAt),
            };
          })
          .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
        onCompanies(list, true);
      }
    },
    () => onCompanies(INITIAL_PAYMENT_COMPANIES, false)
  );
}

function mapBankDoc(id: string, data: Record<string, unknown>): AdminBankAccount {
  const rawChannel = data.channelType;
  const accountName = String(data.accountName || '');
  const channelType: PaymentChannelType =
    rawChannel === 'Agent'
      ? 'Agent'
      : rawChannel === 'Personal'
      ? 'Personal'
      : accountName.toLowerCase().includes('agent')
      ? 'Agent'
      : 'Personal';
  return {
    ...(data as unknown as AdminBankAccount),
    id,
    channelType,
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

export function subscribePublicBanks(
  onBanks: (banks: AdminBankAccount[], fromDb?: boolean) => void
): () => void {
  return onSnapshot(
    collection(db, 'banks'),
    (snap) => {
      if (snap.empty) {
        onBanks(INITIAL_BANKS, false);
      } else {
        onBanks(
          snap.docs.map((d) => mapBankDoc(d.id, d.data())),
          true
        );
      }
    },
    () => onBanks(INITIAL_BANKS, false)
  );
}

export function subscribeUserPrivateData(
  uid: string,
  callbacks: {
    onUser: (user: UserProfile | null) => void;
    onBanks: (banks: AdminBankAccount[]) => void;
    onTransactions: (txs: DepositRecord[]) => void;
    onStatements: (sts: StatementEntry[]) => void;
    onBets: (bets: BetHistoryEntry[]) => void;
    onEWallets: (wallets: EWallet[]) => void;
    onTurnovers: (turnovers: TurnoverRecord[]) => void;
    onInvestments: (invs: UserInvestment[]) => void;
    onRecentlyPlayed?: (items: RecentlyPlayedEntry[]) => void;
    onGameSessions?: (sessions: GameSessionRecord[]) => void;
  }
): () => void {
  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onUser(null);
      } else {
        const d = snap.data();
        callbacks.onUser({
          ...(d as UserProfile),
          id: snap.id,
          uid: snap.id,
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        });
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
  );

  const unsubBanks = onSnapshot(
    collection(db, 'banks'),
    (snap) => {
      callbacks.onBanks(snap.docs.map((d) => mapBankDoc(d.id, d.data())));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'banks')
  );

  const unsubTx = onSnapshot(
    query(collection(db, 'transactions'), where('uid', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as DepositRecord),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onTransactions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
  );

  const unsubSt = onSnapshot(
    query(collection(db, 'statements'), where('uid', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as StatementEntry),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      callbacks.onStatements(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'statements')
  );

  const unsubBets = onSnapshot(
    query(collection(db, 'bets'), where('uid', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as BetHistoryEntry),
        id: d.id,
        placedAt: toIsoString(d.data().placedAt),
      }));
      list.sort((a, b) => b.placedAt.localeCompare(a.placedAt));
      callbacks.onBets(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bets')
  );

  const unsubWallets = onSnapshot(
    query(collection(db, 'eWallets'), where('uid', '==', uid)),
    (snap) => {
      callbacks.onEWallets(
        snap.docs.map((d) => ({
          ...(d.data() as EWallet),
          id: d.id,
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'eWallets')
  );

  const unsubTurnovers = onSnapshot(
    query(collection(db, 'turnovers'), where('uid', '==', uid)),
    (snap) => {
      callbacks.onTurnovers(
        snap.docs.map((d) => ({
          ...(d.data() as TurnoverRecord),
          id: d.id,
        }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'turnovers')
  );

  const unsubInv = onSnapshot(
    query(collection(db, 'investments'), where('uid', '==', uid)),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as UserInvestment),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onInvestments(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'investments')
  );

  const unsubRecent = onSnapshot(
    query(collection(db, 'recentlyPlayed'), where('uid', '==', uid)),
    (snap) => {
      if (!callbacks.onRecentlyPlayed) return;
      const list = snap.docs.map((d) => ({
        ...(d.data() as RecentlyPlayedEntry),
        id: d.id,
        playedAt: toIsoString(d.data().playedAt),
      }));
      list.sort((a, b) => b.playedAt.localeCompare(a.playedAt));
      callbacks.onRecentlyPlayed(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'recentlyPlayed')
  );

  const unsubSessions = onSnapshot(
    query(collection(db, 'gameSessions'), where('uid', '==', uid)),
    (snap) => {
      if (!callbacks.onGameSessions) return;
      const list = snap.docs.map((d) => ({
        ...(d.data() as GameSessionRecord),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onGameSessions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'gameSessions')
  );

  return () => {
    unsubUser();
    unsubBanks();
    unsubTx();
    unsubSt();
    unsubBets();
    unsubWallets();
    unsubTurnovers();
    unsubInv();
    unsubRecent();
    unsubSessions();
  };
}

export function subscribeAdminAllData(
  adminUid: string,
  callbacks: {
    onAdminProfile: (admin: AgentProfile) => void;
    onAutoDeposit: (cfg: AutoDepositSettings) => void;
    onUsers: (users: UserProfile[]) => void;
    onBanks: (banks: AdminBankAccount[]) => void;
    onTransactions: (txs: DepositRecord[]) => void;
    onStatements: (sts: StatementEntry[]) => void;
    onBets: (bets: BetHistoryEntry[]) => void;
    onInvestments: (invs: UserInvestment[]) => void;
    onAuditLogs: (logs: AuditLogEntry[]) => void;
    onApiErrorLogs?: (logs: ApiErrorLogEntry[]) => void;
    onGameSessions?: (sessions: GameSessionRecord[]) => void;
  }
): () => void {
  const unsubAdmin = onSnapshot(
    doc(db, 'admins', adminUid),
    (snap) => {
      if (snap.exists()) {
        callbacks.onAdminProfile(snap.data() as AgentProfile);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, `admins/${adminUid}`)
  );

  const unsubAuto = onSnapshot(
    doc(db, 'config', 'autoDeposit'),
    (snap) => {
      if (snap.exists()) {
        callbacks.onAutoDeposit(snap.data() as AutoDepositSettings);
      } else {
        callbacks.onAutoDeposit(INITIAL_AUTO_DEPOSIT);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'config/autoDeposit')
  );

  const unsubUsers = onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as UserProfile),
        id: d.id,
        uid: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onUsers(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );

  const unsubBanks = onSnapshot(
    collection(db, 'banks'),
    (snap) => {
      callbacks.onBanks(snap.docs.map((d) => mapBankDoc(d.id, d.data())));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'banks')
  );

  const unsubTx = onSnapshot(
    collection(db, 'transactions'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as DepositRecord),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onTransactions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
  );

  const unsubSt = onSnapshot(
    collection(db, 'statements'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as StatementEntry),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      callbacks.onStatements(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'statements')
  );

  const unsubBets = onSnapshot(
    collection(db, 'bets'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as BetHistoryEntry),
        id: d.id,
        placedAt: toIsoString(d.data().placedAt),
      }));
      list.sort((a, b) => b.placedAt.localeCompare(a.placedAt));
      callbacks.onBets(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'bets')
  );

  const unsubInv = onSnapshot(
    collection(db, 'investments'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as UserInvestment),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onInvestments(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'investments')
  );

  const unsubAudit = onSnapshot(
    collection(db, 'auditLogs'),
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as AuditLogEntry),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onAuditLogs(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
  );

  const unsubApiErr = onSnapshot(
    collection(db, 'apiErrorLogs'),
    (snap) => {
      if (!callbacks.onApiErrorLogs) return;
      const list = snap.docs.map((d) => ({
        ...(d.data() as ApiErrorLogEntry),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onApiErrorLogs(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'apiErrorLogs')
  );

  const unsubAllSessions = onSnapshot(
    collection(db, 'gameSessions'),
    (snap) => {
      if (!callbacks.onGameSessions) return;
      const list = snap.docs.map((d) => ({
        ...(d.data() as GameSessionRecord),
        id: d.id,
        createdAt: toIsoString(d.data().createdAt),
      }));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      callbacks.onGameSessions(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'gameSessions')
  );

  return () => {
    unsubAdmin();
    unsubAuto();
    unsubUsers();
    unsubBanks();
    unsubTx();
    unsubSt();
    unsubBets();
    unsubInv();
    unsubAudit();
    unsubApiErr();
    unsubAllSessions();
  };
}
