import {
  AdminBankAccount,
  ApiErrorLogEntry,
  BankMethod,
  BetHistoryEntry,
  DepositRecord,
  EWallet,
  GameSessionRecord,
  PaymentChannelType,
  PaymentCompanyConfig,
  StatementEntry,
  UserProfile,
} from '../types';

const API_BASE_URL = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

function apiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
}

let inMemoryBackendToken: string | null = null;
let inMemoryAdminToken: string | null = null;

export function setBackendToken(token: string | null): void {
  inMemoryBackendToken = token && token.trim() ? token.trim() : null;
}

export function getBackendToken(): string | null {
  return inMemoryBackendToken;
}

export function setAdminSessionToken(token: string | null): void {
  inMemoryAdminToken = token && token.trim() ? token.trim() : null;
}

export function getAdminSessionToken(): string | null {
  return inMemoryAdminToken;
}

export interface AdminAccountInfo {
  email: string;
  uid?: string;
  username?: string;
  role: 'super_admin' | 'admin';
  active: boolean;
  hasPassword?: boolean;
  addedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PlayerBundleResponse {
  user: UserProfile;
  transactions: DepositRecord[];
  statements: StatementEntry[];
  eWallets: EWallet[];
  bets: BetHistoryEntry[];
}

export type PlayerBundleFetchResult =
  | { status: 'ok'; bundle: PlayerBundleResponse }
  | { status: 'blocked'; error: string }
  | { status: 'unauthorized' }
  | { status: 'error' };

export async function registerBackendAccount(params: {
  username: string;
  password: string;
  mobile?: string;
  countryCode?: string;
  referCode?: string;
}): Promise<{ ok: true; token: string; user: UserProfile } | { ok: false; error: string }> {
  try {
    const res = await fetch(apiUrl('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      user?: UserProfile;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token || !data.user) {
      return { ok: false, error: data.error || 'Unable to create account.' };
    }
    setBackendToken(data.token);
    return { ok: true, token: data.token, user: data.user };
  } catch {
    return { ok: false, error: 'Network error connecting to registration server.' };
  }
}

export async function loginBackendAccount(
  identifier: string,
  password: string
): Promise<
  | ({ ok: true; token: string } & PlayerBundleResponse)
  | { ok: false; code?: string; error: string }
> {
  try {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      code?: string;
      token?: string;
      user?: UserProfile;
      transactions?: DepositRecord[];
      statements?: StatementEntry[];
      eWallets?: EWallet[];
      bets?: BetHistoryEntry[];
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token || !data.user) {
      return { ok: false, code: data.code, error: data.error || 'Login failed.' };
    }
    setBackendToken(data.token);
    return {
      ok: true,
      token: data.token,
      user: data.user,
      transactions: data.transactions || [],
      statements: data.statements || [],
      eWallets: data.eWallets || [],
      bets: data.bets || [],
    };
  } catch {
    return { ok: false, error: 'Network error connecting to authentication server.' };
  }
}

export async function fetchBackendPlayerBundleDetailed(): Promise<PlayerBundleFetchResult> {
  const token = getBackendToken();
  if (!token) return { status: 'unauthorized' };
  try {
    const res = await fetch(apiUrl('/api/auth/me'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      user?: UserProfile;
      transactions?: DepositRecord[];
      statements?: StatementEntry[];
      eWallets?: EWallet[];
      bets?: BetHistoryEntry[];
    };
    if (res.status === 403) {
      return {
        status: 'blocked',
        error: data.error || 'Your account has been suspended or blocked by Admin.',
      };
    }
    if (res.status === 401 || res.status === 404) {
      return { status: 'unauthorized' };
    }
    if (!res.ok || !data.ok || !data.user) return { status: 'error' };
    return {
      status: 'ok',
      bundle: {
        user: data.user,
        transactions: data.transactions || [],
        statements: data.statements || [],
        eWallets: data.eWallets || [],
        bets: data.bets || [],
      },
    };
  } catch {
    return { status: 'error' };
  }
}

export async function fetchBackendPlayerBundle(): Promise<PlayerBundleResponse | null> {
  const res = await fetchBackendPlayerBundleDetailed();
  return res.status === 'ok' ? res.bundle : null;
}

export async function syncFirebaseUserToBackend(
  firebaseIdToken: string,
  profile: Pick<UserProfile, 'username' | 'mobile' | 'ownReferCode' | 'balance'>
): Promise<void> {
  if (!firebaseIdToken) return;
  try {
    await fetch(apiUrl('/api/auth/firebase-sync'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${firebaseIdToken}`,
      },
      body: JSON.stringify({
        username: profile.username,
        mobile: profile.mobile,
        ownReferCode: profile.ownReferCode,
        balance: profile.balance,
      }),
    });
  } catch {
    // Non-fatal sync
  }
}

export async function logoutBackendAccount(): Promise<void> {
  const token = getBackendToken();
  setBackendToken(null);
  if (!token) return;
  try {
    await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Ignore network error on logout
  }
}

export async function fetchAdminAuthStatus(): Promise<{
  ok: boolean;
  setupRequired: boolean;
  defaultUsername: string;
  emailHint: string;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/status'), { cache: 'no-store' });
    const data = (await res.json()) as {
      ok?: boolean;
      setupRequired?: boolean;
      defaultUsername?: string;
      emailHint?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, setupRequired: false, defaultUsername: 'AdminAgent', emailHint: '' };
    }
    return {
      ok: true,
      setupRequired: Boolean(data.setupRequired),
      defaultUsername: data.defaultUsername || 'AdminAgent',
      emailHint: data.emailHint || '',
    };
  } catch {
    return { ok: false, setupRequired: false, defaultUsername: 'AdminAgent', emailHint: '' };
  }
}

export async function setupAdminPasswordBackend(params: {
  username: string;
  password: string;
  captchaChallengeId: string;
  captchaCode: string;
}): Promise<{
  ok: boolean;
  token?: string;
  admin?: AdminAccountInfo;
  refreshCaptcha?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/setup-password'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      admin?: AdminAccountInfo;
      refreshCaptcha?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      return {
        ok: false,
        refreshCaptcha: Boolean(data.refreshCaptcha),
        error: data.error || 'Could not save Admin password.',
      };
    }
    setAdminSessionToken(data.token);
    return { ok: true, token: data.token, admin: data.admin };
  } catch {
    return { ok: false, error: 'Unable to reach admin setup server.' };
  }
}

export async function loginAdminWithPasswordBackend(params: {
  identifier: string;
  password: string;
  captchaChallengeId: string;
  captchaCode: string;
}): Promise<{
  ok: boolean;
  token?: string;
  admin?: AdminAccountInfo;
  code?: string;
  setupRequired?: boolean;
  refreshCaptcha?: boolean;
  error?: string;
}> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      admin?: AdminAccountInfo;
      code?: string;
      setupRequired?: boolean;
      refreshCaptcha?: boolean;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      return {
        ok: false,
        code: data.code,
        setupRequired: Boolean(data.setupRequired),
        refreshCaptcha: Boolean(data.refreshCaptcha),
        error: data.error || 'Invalid Admin credentials.',
      };
    }
    setAdminSessionToken(data.token);
    return { ok: true, token: data.token, admin: data.admin };
  } catch {
    return { ok: false, error: 'Unable to reach admin authentication server.' };
  }
}

export async function fetchCurrentAdminSession(): Promise<AdminAccountInfo | null> {
  const token = getAdminSessionToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/admin/auth/me'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = (await res.json()) as { ok?: boolean; admin?: AdminAccountInfo };
    if (!res.ok || !data.ok || !data.admin) return null;
    return data.admin;
  } catch {
    return null;
  }
}

export async function changeAdminPasswordBackend(params: {
  currentPassword: string;
  newPassword?: string;
  username?: string;
  tokenOverride?: string;
}): Promise<{ ok: boolean; admin?: AdminAccountInfo; error?: string }> {
  const token = params.tokenOverride || getAdminSessionToken();
  if (!token) return { ok: false, error: 'Verified Admin session required.' };
  try {
    const res = await fetch(apiUrl('/api/admin/auth/change-password'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        currentPassword: params.currentPassword,
        newPassword: params.newPassword || '',
        username: params.username,
      }),
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      admin?: AdminAccountInfo;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to update Admin credentials.' };
    }
    if (data.token) {
      setAdminSessionToken(data.token);
    }
    return { ok: true, admin: data.admin };
  } catch {
    return { ok: false, error: 'Network error updating Admin credentials.' };
  }
}

export async function exchangeFirebaseForAdminSession(
  firebaseIdToken: string
): Promise<{ ok: boolean; token?: string; admin?: AdminAccountInfo; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/admin/auth/session'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${firebaseIdToken}`,
      },
      body: JSON.stringify({}),
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      token?: string;
      admin?: AdminAccountInfo;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.token) {
      setAdminSessionToken(null);
      return {
        ok: false,
        error: data.error || 'Access Denied: Not an authorized administrator.',
      };
    }
    setAdminSessionToken(data.token);
    return { ok: true, token: data.token, admin: data.admin };
  } catch {
    return { ok: false, error: 'Unable to reach admin verification server.' };
  }
}

export async function logoutAdminSession(): Promise<void> {
  const token = getAdminSessionToken();
  setAdminSessionToken(null);
  if (!token) return;
  try {
    await fetch(apiUrl('/api/admin/auth/logout'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Ignore network error on admin logout
  }
}

export async function fetchAdminAccountsList(
  token: string
): Promise<{ ok: boolean; admins?: AdminAccountInfo[]; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/admin/admins'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      admins?: AdminAccountInfo[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to load authorized admins.' };
    }
    return { ok: true, admins: data.admins || [] };
  } catch {
    return { ok: false, error: 'Network error fetching admin registry.' };
  }
}

export async function addAuthorizedAdminAccount(
  token: string,
  email: string
): Promise<{ ok: boolean; admins?: AdminAccountInfo[]; error?: string }> {
  try {
    const res = await fetch(apiUrl('/api/admin/admins'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      admins?: AdminAccountInfo[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to authorize admin email.' };
    }
    return { ok: true, admins: data.admins || [] };
  } catch {
    return { ok: false, error: 'Network error authorizing admin email.' };
  }
}

export async function removeAuthorizedAdminAccount(
  token: string,
  email: string
): Promise<{ ok: boolean; admins?: AdminAccountInfo[]; error?: string }> {
  try {
    const res = await fetch(apiUrl(`/api/admin/admins/${encodeURIComponent(email)}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = (await res.json()) as {
      ok?: boolean;
      admins?: AdminAccountInfo[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to remove admin access.' };
    }
    return { ok: true, admins: data.admins || [] };
  } catch {
    return { ok: false, error: 'Network error removing admin access.' };
  }
}

export async function syncBackendCatalogState(
  token: string,
  payload: {
    providerId?: string;
    providerEnabled?: boolean;
    gameId?: string;
    gameCode?: string;
    active?: boolean;
  }
): Promise<void> {
  if (!token) return;
  try {
    await fetch(apiUrl('/api/admin/backend/catalog-sync'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-fatal catalog sync
  }
}

export async function updateBackendPlayerProfile(updates: {
  mobile?: string;
  dateOfBirth?: string;
  referCode?: string;
}): Promise<{ ok: true; user: UserProfile } | { ok: false; error: string }> {
  const token = getBackendToken();
  if (!token) return { ok: false, error: 'Not signed in.' };
  const res = await fetch(apiUrl('/api/player/profile'), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(updates),
  });
  const data = (await res.json()) as { ok?: boolean; user?: UserProfile; error?: string };
  if (!res.ok || !data.ok || !data.user) {
    return { ok: false, error: data.error || 'Failed to update profile.' };
  }
  return { ok: true, user: data.user };
}

export async function changeBackendPlayerPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  const token = getBackendToken();
  if (!token) return { ok: false, error: 'Not signed in.' };
  const res = await fetch(apiUrl('/api/auth/change-password'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return { ok: Boolean(res.ok && data.ok), error: data.error };
}

export async function submitBackendDepositRequest(payload: {
  bank: BankMethod;
  channelType?: PaymentChannelType;
  accountType?: string;
  accountNumber: string;
  senderNumber: string;
  trxId: string;
  amount: number;
  promo?: string;
}): Promise<{ ok: boolean; error?: string; bundle?: PlayerBundleResponse }> {
  const token = getBackendToken();
  if (!token) return { ok: false, error: 'Not signed in.' };
  const res = await fetch(apiUrl('/api/player/deposit'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    bundle?: PlayerBundleResponse;
  };
  return { ok: Boolean(res.ok && data.ok), error: data.error, bundle: data.bundle };
}

export async function submitBackendWithdrawRequest(payload: {
  bank: BankMethod;
  accountNumber: string;
  amount: number;
}): Promise<{ ok: boolean; error?: string; bundle?: PlayerBundleResponse }> {
  const token = getBackendToken();
  if (!token) return { ok: false, error: 'Not signed in.' };
  const res = await fetch(apiUrl('/api/player/withdraw'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    bundle?: PlayerBundleResponse;
  };
  return { ok: Boolean(res.ok && data.ok), error: data.error, bundle: data.bundle };
}

export async function bindBackendPlayerEWallet(payload: {
  bank: BankMethod;
  accountNumber: string;
  accountName?: string;
}): Promise<{ ok: boolean; error?: string; bundle?: PlayerBundleResponse }> {
  const token = getBackendToken();
  if (!token) return { ok: false, error: 'Not signed in.' };
  const res = await fetch(apiUrl('/api/player/ewallets'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    bundle?: PlayerBundleResponse;
  };
  return { ok: Boolean(res.ok && data.ok), error: data.error, bundle: data.bundle };
}

export async function deleteBackendPlayerEWallet(
  walletId: string
): Promise<{ ok: boolean; bundle?: PlayerBundleResponse }> {
  const token = getBackendToken();
  if (!token) return { ok: false };
  const res = await fetch(apiUrl(`/api/player/ewallets/${encodeURIComponent(walletId)}`), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as { ok?: boolean; bundle?: PlayerBundleResponse };
  return { ok: Boolean(res.ok && data.ok), bundle: data.bundle };
}

export interface BackendPaymentConfigResponse {
  companies: PaymentCompanyConfig[];
  banks: AdminBankAccount[];
  backendUpdatedAt: string;
  firestoreSyncedAt: string;
}

export async function fetchBackendPaymentConfig(): Promise<BackendPaymentConfigResponse | null> {
  try {
    const res = await fetch(apiUrl('/api/payment-config'), { cache: 'no-store' });
    const data = (await res.json()) as { ok?: boolean } & Partial<BackendPaymentConfigResponse>;
    if (!res.ok || !data.ok) return null;
    return {
      companies: data.companies || [],
      banks: data.banks || [],
      backendUpdatedAt: data.backendUpdatedAt || '1970-01-01T00:00:00.000Z',
      firestoreSyncedAt: data.firestoreSyncedAt || '1970-01-01T00:00:00.000Z',
    };
  } catch {
    return null;
  }
}

export async function adminUpsertBackendPaymentCompany(
  company: PaymentCompanyConfig,
  source: 'firestore' | 'backend',
  tokenOverride?: string
): Promise<{ ok: boolean; config?: BackendPaymentConfigResponse; error?: string }> {
  const token = tokenOverride || getAdminSessionToken();
  if (!token) return { ok: false, error: 'Admin authentication required.' };
  try {
    const res = await fetch(apiUrl('/api/admin/payment-companies'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...company, source }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
    } & Partial<BackendPaymentConfigResponse>;
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to save payment company.' };
    }
    return {
      ok: true,
      config: {
        companies: data.companies || [],
        banks: data.banks || [],
        backendUpdatedAt: data.backendUpdatedAt || '',
        firestoreSyncedAt: data.firestoreSyncedAt || '',
      },
    };
  } catch {
    return { ok: false, error: 'Network error saving payment company.' };
  }
}

export async function adminDeleteBackendPaymentCompany(
  id: string,
  source: 'firestore' | 'backend',
  tokenOverride?: string
): Promise<{ ok: boolean; error?: string }> {
  const token = tokenOverride || getAdminSessionToken();
  if (!token) return { ok: false, error: 'Admin authentication required.' };
  try {
    const res = await fetch(
      apiUrl(`/api/admin/payment-companies/${encodeURIComponent(id)}?source=${source}`),
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return { ok: false, error: 'Network error deleting payment company.' };
  }
}

export async function adminUpsertBackendPaymentBank(
  bank: AdminBankAccount,
  source: 'firestore' | 'backend',
  tokenOverride?: string
): Promise<{ ok: boolean; config?: BackendPaymentConfigResponse; error?: string }> {
  const token = tokenOverride || getAdminSessionToken();
  if (!token) return { ok: false, error: 'Admin authentication required.' };
  try {
    const res = await fetch(apiUrl('/api/admin/payment-banks'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...bank, source }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
    } & Partial<BackendPaymentConfigResponse>;
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to save payment bank.' };
    }
    return {
      ok: true,
      config: {
        companies: data.companies || [],
        banks: data.banks || [],
        backendUpdatedAt: data.backendUpdatedAt || '',
        firestoreSyncedAt: data.firestoreSyncedAt || '',
      },
    };
  } catch {
    return { ok: false, error: 'Network error saving payment bank.' };
  }
}

export async function adminDeleteBackendPaymentBank(
  id: string,
  source: 'firestore' | 'backend',
  tokenOverride?: string
): Promise<{ ok: boolean; error?: string }> {
  const token = tokenOverride || getAdminSessionToken();
  if (!token) return { ok: false, error: 'Admin authentication required.' };
  try {
    const res = await fetch(
      apiUrl(`/api/admin/payment-banks/${encodeURIComponent(id)}?source=${source}`),
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = (await res.json()) as { ok?: boolean; error?: string };
    return { ok: Boolean(res.ok && data.ok), error: data.error };
  } catch {
    return { ok: false, error: 'Network error deleting payment bank.' };
  }
}

export async function syncPaymentCatalogToBackend(
  payload: {
    mode: 'replace_from_firestore' | 'mark_synced';
    companies?: PaymentCompanyConfig[];
    banks?: AdminBankAccount[];
  },
  tokenOverride?: string
): Promise<BackendPaymentConfigResponse | null> {
  const token = tokenOverride || getAdminSessionToken();
  if (!token) return null;
  try {
    const res = await fetch(apiUrl('/api/admin/payment-config/sync'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean } & Partial<BackendPaymentConfigResponse>;
    if (!res.ok || !data.ok) return null;
    return {
      companies: data.companies || [],
      banks: data.banks || [],
      backendUpdatedAt: data.backendUpdatedAt || '',
      firestoreSyncedAt: data.firestoreSyncedAt || '',
    };
  } catch {
    return null;
  }
}

export interface AdminBackendOverview {
  users: UserProfile[];
  transactions: DepositRecord[];
  statements: StatementEntry[];
  bets: BetHistoryEntry[];
  gameSessions: GameSessionRecord[];
  agLogs: Array<{
    id: string;
    direction: string;
    endpoint: string;
    reqTraceId: string;
    httpStatus: number;
    code: string;
    message: string;
    latencyMs: number;
    actorUid: string;
    createdAt: string;
  }>;
}

export async function fetchAdminBackendOverview(
  firebaseIdToken: string
): Promise<AdminBackendOverview | null> {
  try {
    const res = await fetch(apiUrl('/api/admin/backend/overview'), {
      headers: { Authorization: `Bearer ${firebaseIdToken}` },
      cache: 'no-store',
    });
    const data = (await res.json()) as { ok?: boolean } & Partial<AdminBackendOverview>;
    if (!res.ok || !data.ok) return null;
    return {
      users: data.users || [],
      transactions: data.transactions || [],
      statements: data.statements || [],
      bets: data.bets || [],
      gameSessions: data.gameSessions || [],
      agLogs: data.agLogs || [],
    };
  } catch {
    return null;
  }
}

export async function adminProcessBackendTransaction(
  firebaseIdToken: string,
  txId: string,
  action: 'Completed' | 'Rejected',
  remark: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(
    apiUrl(`/api/admin/backend/transactions/${encodeURIComponent(txId)}/process`),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${firebaseIdToken}`,
      },
      body: JSON.stringify({ action, remark }),
    }
  );
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return { ok: Boolean(res.ok && data.ok), error: data.error };
}

export async function adminAdjustBackendUserBalance(
  firebaseIdToken: string,
  uid: string,
  action: 'Deposit' | 'Withdraw',
  amount: number,
  remark: string
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(apiUrl(`/api/admin/backend/users/${encodeURIComponent(uid)}/adjust`), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${firebaseIdToken}`,
    },
    body: JSON.stringify({ action, amount, remark }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return { ok: Boolean(res.ok && data.ok), error: data.error };
}

export async function adminUpdateBackendUserControl(
  firebaseIdToken: string,
  uid: string,
  updates: {
    status?: 'Active' | 'Suspended' | 'Locked';
    creditRef?: number;
    exposureLimit?: number;
    commission?: number;
  }
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(apiUrl(`/api/admin/backend/users/${encodeURIComponent(uid)}/control`), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${firebaseIdToken}`,
    },
    body: JSON.stringify(updates),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  return { ok: Boolean(res.ok && data.ok), error: data.error };
}

export function mapAgLogsToApiErrorEntries(
  agLogs: AdminBackendOverview['agLogs']
): ApiErrorLogEntry[] {
  return agLogs
    .filter((l) => l.code !== 'C10000' && l.httpStatus >= 400)
    .map((l) => ({
      id: l.id,
      providerId: 'ag-open-platform',
      providerName: `AG Open Platform (${l.direction})`,
      endpoint: l.endpoint,
      errorCode: l.code,
      message: l.message,
      httpStatus: l.httpStatus,
      latencyMs: l.latencyMs,
      actorUid: l.actorUid,
      createdAt: l.createdAt,
    }));
}
