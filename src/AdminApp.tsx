import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel';
import {
  INITIAL_GAME_CATEGORIES,
  INITIAL_GAME_PROVIDERS,
} from './data/gamingIntegrationData';
import {
  INITIAL_AUTO_DEPOSIT,
  INITIAL_INVESTMENT_PLANS,
  INITIAL_NOTICES,
  INITIAL_PAYMENT_COMPANIES,
  INITIAL_PRODUCTS,
  INITIAL_UNIFIED_SITE_CONFIG,
  PROMO_BANNERS,
} from './data/siteData';
import { auth, testConnection } from './firebase';
import {
  type AdminAccountInfo,
  AdminBackendOverview,
  adminAdjustBackendUserBalance,
  adminProcessBackendTransaction,
  adminUpdateBackendUserControl,
  type BackendPaymentConfigResponse,
  fetchAdminBackendOverview,
  fetchBackendPaymentConfig,
  fetchCurrentAdminSession,
  getAdminSessionToken,
  logoutAdminSession,
  mapAgLogsToApiErrorEntries,
  setupAdminPasswordBackend,
  syncPaymentCatalogToBackend,
} from './services/backendAuthService';
import {
  ensureAdminAndSeed,
  loginAdminWithCredentials,
  loginAdminWithGooglePopup,
  reconcileBackendPaymentConfigToFirestore,
  refreshAdminVerificationStatus,
  requestAdminPasswordReset,
  resendAdminVerificationEmail,
  subscribeAdminAllData,
  subscribePublicBanks,
  subscribePublicCatalog,
  subscribePublicPaymentCompanies,
  verifyAdminAccess,
} from './services/firestoreService';
import {
  AdminBankAccount,
  AgentProfile,
  ApiErrorLogEntry,
  AuditLogEntry,
  AutoDepositSettings,
  BetHistoryEntry,
  DepositRecord,
  GameCategoryConfig,
  GameItem,
  GameProviderConfig,
  GameSessionRecord,
  InvestmentPlan,
  NoticeItem,
  PaymentCompanyConfig,
  PromoBanner,
  StatementEntry,
  UnifiedSiteConfig,
  UserInvestment,
  UserProfile,
} from './types';

const EMPTY_AGENT: AgentProfile = {
  uid: '',
  email: '',
  username: 'AdminAgent',
  firstName: 'Asad',
  lastName: 'Admin',
  primaryNumber: '01776338279',
  timeZone: 'Asia/Dhaka',
  mainBalance: 0,
  referralCode: 'XKAD8',
};

export default function AdminApp() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseAdminVerified, setFirebaseAdminVerified] = useState(false);
  const [backendAdmin, setBackendAdmin] = useState<AdminAccountInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const isVerifiedAdmin = firebaseAdminVerified || Boolean(backendAdmin);

  const [siteConfig, setSiteConfig] = useState<UnifiedSiteConfig>(INITIAL_UNIFIED_SITE_CONFIG);
  const [banners, setBanners] = useState<PromoBanner[]>(PROMO_BANNERS);
  const [notices, setNotices] = useState<NoticeItem[]>(INITIAL_NOTICES);
  const [products, setProducts] = useState<GameItem[]>(INITIAL_PRODUCTS);
  const [gameProviders, setGameProviders] = useState<GameProviderConfig[]>(INITIAL_GAME_PROVIDERS);
  const [gameCategories, setGameCategories] = useState<GameCategoryConfig[]>(INITIAL_GAME_CATEGORIES);
  const [investmentPlans, setInvestmentPlans] = useState<InvestmentPlan[]>(INITIAL_INVESTMENT_PLANS);

  const [fsPaymentCompanies, setFsPaymentCompanies] = useState<PaymentCompanyConfig[]>(
    INITIAL_PAYMENT_COMPANIES
  );
  const [fsPaymentCompaniesFromDb, setFsPaymentCompaniesFromDb] = useState(false);
  const [publicBanks, setPublicBanks] = useState<AdminBankAccount[]>([]);
  const [publicBanksFromDb, setPublicBanksFromDb] = useState(false);
  const [backendPaymentConfig, setBackendPaymentConfig] =
    useState<BackendPaymentConfigResponse | null>(null);

  const [agentProfile, setAgentProfile] = useState<AgentProfile>(EMPTY_AGENT);
  const [autoDepositSettings, setAutoDepositSettings] =
    useState<AutoDepositSettings>(INITIAL_AUTO_DEPOSIT);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [adminBanks, setAdminBanks] = useState<AdminBankAccount[]>([]);
  const [adminTransactions, setAdminTransactions] = useState<DepositRecord[]>([]);
  const [adminStatements, setAdminStatements] = useState<StatementEntry[]>([]);
  const [adminBets, setAdminBets] = useState<BetHistoryEntry[]>([]);
  const [adminInvestments, setAdminInvestments] = useState<UserInvestment[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminApiErrorLogs, setAdminApiErrorLogs] = useState<ApiErrorLogEntry[]>([]);
  const [adminGameSessions, setAdminGameSessions] = useState<GameSessionRecord[]>([]);
  const [backendOverview, setBackendOverview] = useState<AdminBackendOverview | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    const name = siteConfig.siteName || 'AMK40';
    document.title = `${name} — Private Agent Admin Panel`;
  }, [siteConfig.siteName]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        if (user) {
          const isAdm = await verifyAdminAccess(user);
          setFirebaseAdminVerified(isAdm);
          if (isAdm) {
            await ensureAdminAndSeed(user);
          }
        } else {
          setFirebaseAdminVerified(false);
        }
      } catch (err) {
        console.error('Admin auth initialization error:', err);
        setFirebaseAdminVerified(false);
      } finally {
        setAuthLoading(false);
      }
    });
    return unsub;
  }, []);

  const refreshPaymentConfig = useCallback(async () => {
    const cfg = await fetchBackendPaymentConfig();
    if (cfg) setBackendPaymentConfig(cfg);
  }, []);

  useEffect(() => {
    const unsubCatalog = subscribePublicCatalog({
      onSiteConfig: (cfg) => setSiteConfig(cfg),
      onBanners: (b) => setBanners(b),
      onNotices: (n) => setNotices(n),
      onProducts: (p) => setProducts(p),
      onInvestmentPlans: (plans) => setInvestmentPlans(plans),
      onGameProviders: (provs) => setGameProviders(provs),
      onGameCategories: (cats) => setGameCategories(cats),
    });
    const unsubCompanies = subscribePublicPaymentCompanies((list, fromDb) => {
      setFsPaymentCompanies(list);
      setFsPaymentCompaniesFromDb(fromDb);
    });
    const unsubBanks = subscribePublicBanks((list, fromDb) => {
      setPublicBanks(list);
      setPublicBanksFromDb(Boolean(fromDb));
    });
    return () => {
      unsubCatalog();
      unsubCompanies();
      unsubBanks();
    };
  }, []);

  useEffect(() => {
    void refreshPaymentConfig();
    const timer = window.setInterval(() => {
      void refreshPaymentConfig();
    }, 6000);
    const onFocus = () => void refreshPaymentConfig();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refreshPaymentConfig]);

  useEffect(() => {
    if (!firebaseUser || !firebaseAdminVerified) {
      setAdminUsers([]);
      setAdminBanks([]);
      setAdminTransactions([]);
      setAdminStatements([]);
      setAdminBets([]);
      setAdminInvestments([]);
      setAdminAuditLogs([]);
      setAdminApiErrorLogs([]);
      setAdminGameSessions([]);
      return;
    }

    return subscribeAdminAllData(firebaseUser.uid, {
      onAdminProfile: (adm) => setAgentProfile(adm),
      onAutoDeposit: (cfg) => setAutoDepositSettings(cfg),
      onUsers: (us) => setAdminUsers(us),
      onBanks: (bs) => setAdminBanks(bs),
      onTransactions: (txs) => setAdminTransactions(txs),
      onStatements: (sts) => setAdminStatements(sts),
      onBets: (bs) => setAdminBets(bs),
      onInvestments: (invs) => setAdminInvestments(invs),
      onAuditLogs: (logs) => setAdminAuditLogs(logs),
      onApiErrorLogs: (errs) => setAdminApiErrorLogs(errs),
      onGameSessions: (sess) => setAdminGameSessions(sess),
    });
  }, [firebaseUser, firebaseAdminVerified]);

  const getActiveAdminBearer = useCallback(async (): Promise<string> => {
    const adminToken = getAdminSessionToken();
    if (adminToken) return adminToken;
    if (firebaseUser) return firebaseUser.getIdToken();
    return '';
  }, [firebaseUser]);

  const paymentReconcileRef = useRef(false);
  useEffect(() => {
    if (!firebaseUser || !firebaseAdminVerified || !backendPaymentConfig) return;
    if (paymentReconcileRef.current) return;

    const backendNewer =
      backendPaymentConfig.backendUpdatedAt > backendPaymentConfig.firestoreSyncedAt;
    if (backendNewer) {
      paymentReconcileRef.current = true;
      void reconcileBackendPaymentConfigToFirestore(
        backendPaymentConfig.companies,
        backendPaymentConfig.banks
      )
        .then((ok) => {
          if (ok) void refreshPaymentConfig();
        })
        .finally(() => {
          paymentReconcileRef.current = false;
        });
      return;
    }

    if (
      backendPaymentConfig.firestoreSyncedAt === '1970-01-01T00:00:00.000Z' &&
      fsPaymentCompaniesFromDb &&
      publicBanksFromDb
    ) {
      paymentReconcileRef.current = true;
      void getActiveAdminBearer()
        .then((token) => {
          if (!token) return null;
          return syncPaymentCatalogToBackend(
            {
              mode: 'replace_from_firestore',
              companies: fsPaymentCompanies,
              banks: adminBanks.length > 0 ? adminBanks : publicBanks,
            },
            token
          );
        })
        .then((updated) => {
          if (updated) setBackendPaymentConfig(updated);
        })
        .finally(() => {
          paymentReconcileRef.current = false;
        });
    }
  }, [
    firebaseUser,
    firebaseAdminVerified,
    backendPaymentConfig,
    fsPaymentCompaniesFromDb,
    publicBanksFromDb,
    fsPaymentCompanies,
    adminBanks,
    publicBanks,
    getActiveAdminBearer,
    refreshPaymentConfig,
  ]);

  const refreshBackendOverview = useCallback(async () => {
    if (!isVerifiedAdmin) {
      setBackendOverview(null);
      return;
    }
    try {
      const token = await getActiveAdminBearer();
      if (!token) return;
      const overview = await fetchAdminBackendOverview(token);
      if (overview) setBackendOverview(overview);
    } catch {
      // Non-fatal overview polling failure
    }
  }, [isVerifiedAdmin, getActiveAdminBearer]);

  useEffect(() => {
    if (!isVerifiedAdmin) {
      setBackendOverview(null);
      return;
    }
    void refreshBackendOverview();
    if (!backendAdmin) {
      void fetchCurrentAdminSession().then((adm) => {
        if (adm) setBackendAdmin(adm);
      });
    }
    const timer = window.setInterval(() => {
      void refreshBackendOverview();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [isVerifiedAdmin, backendAdmin, refreshBackendOverview]);

  const handleAdminSetupPassword = async (
    username: string,
    password: string,
    captchaChallengeId: string,
    captchaCode: string
  ) => {
    const res = await setupAdminPasswordBackend({
      username,
      password,
      captchaChallengeId,
      captchaCode,
    });
    if (res.ok && res.admin) {
      setBackendAdmin(res.admin);
      showToast(`Super Admin password configured & signed in as ${res.admin.username || res.admin.email}`);
    }
    return res;
  };

  const handleAdminLogin = async (
    identifier: string,
    password: string,
    captchaChallengeId: string,
    captchaCode: string
  ) => {
    const res = await loginAdminWithCredentials(
      identifier,
      password,
      captchaChallengeId,
      captchaCode
    );
    if (res.ok) {
      setBackendAdmin(
        res.admin || {
          email: res.email || 'asadbdcom50@gmail.com',
          role: 'super_admin',
          active: true,
          username: 'AdminAgent',
        }
      );
      showToast(`Admin verified: ${res.admin?.username || res.email || identifier}`);
    } else {
      setBackendAdmin(null);
    }
    return res;
  };

  const handleAdminGoogleLogin = async () => {
    const res = await loginAdminWithGooglePopup();
    if (res.ok) {
      setFirebaseAdminVerified(true);
      showToast(`Admin verified: ${res.email || 'Admin'}`);
    } else {
      setFirebaseAdminVerified(false);
    }
    return res;
  };

  const handleAdminForgotPassword = async (identifier: string) => {
    return requestAdminPasswordReset(identifier);
  };

  const handleAdminRefreshVerification = async () => {
    const res = await refreshAdminVerificationStatus();
    if (res.ok) {
      setFirebaseAdminVerified(true);
      showToast('Admin verification complete!');
    }
    return res;
  };

  const handleAdminResendVerification = async () => {
    return resendAdminVerificationEmail();
  };

  const handleAdminLogout = async () => {
    await logoutAdminSession();
    await signOut(auth);
    setBackendAdmin(null);
    setFirebaseAdminVerified(false);
    setBackendOverview(null);
    showToast('Admin signed out.');
  };

  const mergedUsers = (() => {
    const byUid = new Map<string, UserProfile>();
    for (const u of backendOverview?.users || []) byUid.set(u.uid, u);
    for (const u of adminUsers) byUid.set(u.uid, u);
    return Array.from(byUid.values());
  })();

  const mergedTransactions = (() => {
    const byId = new Map<string, DepositRecord>();
    for (const tx of backendOverview?.transactions || []) byId.set(tx.id, tx);
    for (const tx of adminTransactions) byId.set(tx.id, tx);
    return Array.from(byId.values());
  })();

  const mergedStatements = (() => {
    const byId = new Map<string, StatementEntry>();
    for (const st of backendOverview?.statements || []) byId.set(st.id, st);
    for (const st of adminStatements) byId.set(st.id, st);
    return Array.from(byId.values());
  })();

  const mergedBets = (() => {
    const byId = new Map<string, BetHistoryEntry>();
    for (const b of backendOverview?.bets || []) byId.set(b.id, b);
    for (const b of adminBets) byId.set(b.id, b);
    return Array.from(byId.values());
  })();

  const mergedGameSessions = (() => {
    const byId = new Map<string, GameSessionRecord>();
    for (const gs of backendOverview?.gameSessions || []) byId.set(gs.id, gs);
    for (const gs of adminGameSessions) byId.set(gs.id, gs);
    return Array.from(byId.values());
  })();

  const mergedApiErrorLogs = [
    ...adminApiErrorLogs,
    ...mapAgLogsToApiErrorEntries(backendOverview?.agLogs || []),
  ];

  const effectiveAgent: AgentProfile = firebaseUser
    ? {
        ...agentProfile,
        username: backendAdmin?.username || agentProfile.username,
      }
    : backendAdmin
      ? {
          ...EMPTY_AGENT,
          uid: backendAdmin.uid || 'super_admin',
          email: backendAdmin.email,
          username: backendAdmin.username || 'AdminAgent',
        }
      : agentProfile;

  const backendHasNewerPaymentConfig = Boolean(
    backendPaymentConfig &&
      backendPaymentConfig.backendUpdatedAt > backendPaymentConfig.firestoreSyncedAt
  );
  const fsBanksResolved =
    firebaseUser && firebaseAdminVerified && adminBanks.length > 0 ? adminBanks : publicBanks;
  const effectivePaymentCompanies: PaymentCompanyConfig[] = backendHasNewerPaymentConfig
    ? backendPaymentConfig!.companies
    : fsPaymentCompaniesFromDb
      ? fsPaymentCompanies
      : backendPaymentConfig?.companies.length
        ? backendPaymentConfig.companies
        : fsPaymentCompanies;
  const effectiveBanks: AdminBankAccount[] = backendHasNewerPaymentConfig
    ? backendPaymentConfig!.banks
    : publicBanksFromDb || adminBanks.length > 0
      ? fsBanksResolved
      : backendPaymentConfig?.banks.length
        ? backendPaymentConfig.banks
        : fsBanksResolved;

  return (
    <>
      <AdminPanel
        firebaseUser={firebaseUser}
        isVerifiedAdmin={isVerifiedAdmin}
        authLoading={authLoading}
        currentAdminRole={backendAdmin?.role}
        onAdminCredentialsUpdated={(updated) => {
          setBackendAdmin(updated);
          if (updated.username) {
            setAgentProfile((prev) => ({ ...prev, username: updated.username || prev.username }));
          }
        }}
        siteConfig={siteConfig}
        autoDepositSettings={autoDepositSettings}
        agent={effectiveAgent}
        banners={banners}
        notices={notices}
        products={products}
        gameProviders={gameProviders}
        gameCategories={gameCategories}
        apiErrorLogs={mergedApiErrorLogs}
        gameSessions={mergedGameSessions}
        investmentPlans={investmentPlans}
        userInvestments={adminInvestments}
        users={mergedUsers}
        paymentCompanies={effectivePaymentCompanies}
        banks={effectiveBanks}
        onRefreshPaymentConfig={refreshPaymentConfig}
        transactions={mergedTransactions}
        statements={mergedStatements}
        bets={mergedBets}
        auditLogs={adminAuditLogs}
        backendAgLogs={backendOverview?.agLogs || []}
        onProcessBackendTx={async (txId, decision, remark) => {
          const token = await getActiveAdminBearer();
          if (!token) return { ok: false, error: 'Admin sign-in required.' };
          const res = await adminProcessBackendTransaction(token, txId, decision, remark);
          if (res.ok) await refreshBackendOverview();
          return res;
        }}
        onAdjustBackendBalance={async (uid, action, amount, remark) => {
          const token = await getActiveAdminBearer();
          if (!token) return { ok: false, error: 'Admin sign-in required.' };
          const res = await adminAdjustBackendUserBalance(token, uid, action, amount, remark);
          if (res.ok) await refreshBackendOverview();
          return res;
        }}
        onUpdateBackendUserControl={async (uid, updates) => {
          const token = await getActiveAdminBearer();
          if (!token) return { ok: false, error: 'Admin sign-in required.' };
          const res = await adminUpdateBackendUserControl(token, uid, updates);
          if (res.ok) await refreshBackendOverview();
          return res;
        }}
        onAdminLogin={handleAdminLogin}
        onAdminSetupPassword={handleAdminSetupPassword}
        onAdminGoogleLogin={handleAdminGoogleLogin}
        onAdminForgotPassword={handleAdminForgotPassword}
        onAdminRefreshVerification={handleAdminRefreshVerification}
        onAdminResendVerification={handleAdminResendVerification}
        onAdminLogout={handleAdminLogout}
        onViewLiveSite={() => {
          window.location.assign('/');
        }}
      />

      {toast && (
        <div className="fixed top-4 right-4 z-[80] px-4 py-2 rounded-lg bg-[#013b30] text-white text-xs font-bold shadow-xl border border-emerald-400/30">
          {toast}
        </div>
      )}
    </>
  );
}
