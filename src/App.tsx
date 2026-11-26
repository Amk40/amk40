/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { AccountOverlay } from './components/AccountOverlay';
import { LoginModal, SignUpView } from './components/AuthModals';
import { BottomNav } from './components/BottomNav';
import { BrandLogo } from './components/BrandLogo';
import { GamePlayModal } from './components/GamePlayModal';
import { HomeView } from './components/HomeView';
import { SideDrawer } from './components/SideDrawer';
import {
  BonusCenterView,
  HistoryView,
  InvestmentPlansView,
  ProfileView,
  PromotionsView,
  ReferralView,
  TurnoverView,
  VipView,
} from './components/SubPages';
import { TopBar } from './components/TopBar';
import { WalletView } from './components/WalletView';
import {
  INITIAL_GAME_CATEGORIES,
  INITIAL_GAME_PROVIDERS,
} from './data/gamingIntegrationData';
import {
  INITIAL_INVESTMENT_PLANS,
  INITIAL_NOTICES,
  INITIAL_PAYMENT_COMPANIES,
  INITIAL_PRODUCTS,
  INITIAL_UNIFIED_SITE_CONFIG,
  PROMO_BANNERS,
} from './data/siteData';
import { auth, testConnection } from './firebase';
import {
  type BackendPaymentConfigResponse,
  bindBackendPlayerEWallet,
  deleteBackendPlayerEWallet,
  fetchBackendPaymentConfig,
  fetchBackendPlayerBundleDetailed,
  loginBackendAccount,
  logoutBackendAccount,
  PlayerBundleResponse,
  registerBackendAccount,
  setBackendToken,
  submitBackendDepositRequest,
  submitBackendWithdrawRequest,
  syncFirebaseUserToBackend,
  updateBackendPlayerProfile,
} from './services/backendAuthService';
import {
  bindUserEWallet,
  cancelPhonePasswordReset,
  clearPhoneRecaptcha,
  completePhonePasswordReset,
  ensureUserProfile,
  initiatePhonePasswordResetOtp,
  isRegistrationInProgress,
  loginUserWithCredentials,
  loginUserWithGooglePopup,
  placeProductBet,
  recordUserRecentlyPlayed,
  removeUserEWallet,
  requestOfficialGameLaunch,
  requestPasswordReset,
  submitDepositRequest,
  submitWithdrawRequest,
  subscribePublicBanks,
  subscribePublicCatalog,
  subscribePublicPaymentCompanies,
  subscribeToInvestmentPlan,
  subscribeUserPrivateData,
  updateUserProfile,
  verifyPhonePasswordResetOtp,
} from './services/firestoreService';
import {
  AdminBankAccount,
  BankMethod,
  BetHistoryEntry,
  DepositRecord,
  EWallet,
  GameCategory,
  GameCategoryConfig,
  GameItem,
  GameProviderConfig,
  InvestmentPlan,
  Language,
  NoticeItem,
  PageRoute,
  PaymentChannelType,
  PaymentCompanyConfig,
  PromoBanner,
  RecentlyPlayedEntry,
  StatementEntry,
  TurnoverRecord,
  UnifiedSiteConfig,
  UserInvestment,
  UserProfile,
} from './types';

const GUEST_USER_SHELL: UserProfile = {
  id: 'guest',
  uid: 'guest',
  username: 'Guest',
  email: '',
  mobile: '',
  dateOfBirth: '',
  referCode: '',
  ownReferCode: 'AMK40',
  exp: 0,
  vipLevel: 1,
  balance: 0,
  creditRef: 0,
  exposure: 0,
  exposureLimit: 0,
  commission: 0,
  status: 'Active',
  role: 'user',
  createdAt: '',
};

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [backendUser, setBackendUser] = useState<UserProfile | null>(null);

  // Public real-time Firestore state
  const [siteConfig, setSiteConfig] = useState<UnifiedSiteConfig>(INITIAL_UNIFIED_SITE_CONFIG);
  const [banners, setBanners] = useState<PromoBanner[]>(PROMO_BANNERS);
  const [notices, setNotices] = useState<NoticeItem[]>(INITIAL_NOTICES);
  const [products, setProducts] = useState<GameItem[]>(INITIAL_PRODUCTS);
  const [gameProviders, setGameProviders] = useState<GameProviderConfig[]>(INITIAL_GAME_PROVIDERS);
  const [gameCategories, setGameCategories] = useState<GameCategoryConfig[]>(INITIAL_GAME_CATEGORIES);
  const [investmentPlans, setInvestmentPlans] = useState<InvestmentPlan[]>(INITIAL_INVESTMENT_PLANS);

  // Public real-time payment & catalog state
  const [fsPaymentCompanies, setFsPaymentCompanies] = useState<PaymentCompanyConfig[]>(
    INITIAL_PAYMENT_COMPANIES
  );
  const [fsPaymentCompaniesFromDb, setFsPaymentCompaniesFromDb] = useState(false);
  const [fsBanks, setFsBanks] = useState<AdminBankAccount[]>([]);
  const [fsBanksFromDb, setFsBanksFromDb] = useState(false);
  const [backendPaymentConfig, setBackendPaymentConfig] =
    useState<BackendPaymentConfigResponse | null>(null);

  // User private real-time state
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userTransactions, setUserTransactions] = useState<DepositRecord[]>([]);
  const [userStatements, setUserStatements] = useState<StatementEntry[]>([]);
  const [userBets, setUserBets] = useState<BetHistoryEntry[]>([]);
  const [userEWallets, setUserEWallets] = useState<EWallet[]>([]);
  const [userTurnovers, setUserTurnovers] = useState<TurnoverRecord[]>([]);
  const [userInvestments, setUserInvestments] = useState<UserInvestment[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<RecentlyPlayedEntry[]>([]);

  // UI Navigation State
  const [route, setRoute] = useState<PageRoute>('home');
  const [language, setLanguage] = useState<Language>('English');
  const [activeCategory, setActiveCategory] = useState<GameCategory>('Slot Games');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [activeGame, setActiveGame] = useState<GameItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [urlRefCode, setUrlRefCode] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Verify Firestore network reachability on mount
  useEffect(() => {
    void testConnection();
  }, []);

  // Register global exitGame hook for AG /exitGame callback
  useEffect(() => {
    const win = window as Window & { exitGame?: () => void };
    win.exitGame = () => setActiveGame(null);
    return () => {
      if (win.exitGame) delete win.exitGame;
    };
  }, []);

  // Read optional referral code from URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref') || params.get('referral_code');
    if (ref) setUrlRefCode(ref);
  }, []);

  // Keep document.title synced with Admin Setting siteName
  useEffect(() => {
    const name = siteConfig.siteName || 'AMK40';
    document.title = `${name} - Best Cricket Betting and Casino Games`;
  }, [siteConfig.siteName]);

  // 1. Firebase Auth Listener (User Website only)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        if (user && !isRegistrationInProgress()) {
          await ensureUserProfile(user);
        }
      } catch (err) {
        console.error('Auth state initialization error:', err);
      }
    });
    return unsub;
  }, []);

  // 2. Public Real-Time Catalog & Payment Config Subscriptions (live from Admin Panel)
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
      setFsBanks(list);
      setFsBanksFromDb(Boolean(fromDb));
    });
    return () => {
      unsubCatalog();
      unsubCompanies();
      unsubBanks();
    };
  }, []);

  const refreshBackendPaymentConfig = useCallback(async () => {
    const cfg = await fetchBackendPaymentConfig();
    if (cfg) setBackendPaymentConfig(cfg);
  }, []);

  useEffect(() => {
    void refreshBackendPaymentConfig();
    const interval = window.setInterval(() => {
      void refreshBackendPaymentConfig();
    }, 6000);
    const onFocus = () => void refreshBackendPaymentConfig();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshBackendPaymentConfig();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshBackendPaymentConfig]);

  const applyBackendBundle = useCallback((bundle: PlayerBundleResponse) => {
    setBackendUser(bundle.user);
    setUserProfile(bundle.user);
    setUserTransactions(bundle.transactions);
    setUserStatements(bundle.statements);
    setUserEWallets(bundle.eWallets);
    setUserBets(bundle.bets);
  }, []);

  // 3. User Private Real-Time Subscription (Firebase or Backend SQLite session)
  useEffect(() => {
    if (firebaseUser) {
      return subscribeUserPrivateData(firebaseUser.uid, {
        onUser: (u) => setUserProfile(u),
        onBanks: (b) => {
          setFsBanks(b);
          setFsBanksFromDb(true);
        },
        onTransactions: (txs) => setUserTransactions(txs),
        onStatements: (sts) => setUserStatements(sts),
        onBets: (bs) => setUserBets(bs),
        onEWallets: (ws) => setUserEWallets(ws),
        onTurnovers: (ts) => setUserTurnovers(ts),
        onInvestments: (invs) => setUserInvestments(invs),
        onRecentlyPlayed: (rp) => setRecentlyPlayed(rp),
      });
    }

    if (backendUser) {
      setUserProfile(backendUser);
      return undefined;
    }

    setUserProfile(null);
    setUserTransactions([]);
    setUserStatements([]);
    setUserBets([]);
    setUserEWallets([]);
    setUserTurnovers([]);
    setUserInvestments([]);
    setRecentlyPlayed([]);
    return undefined;
  }, [firebaseUser, backendUser]);

  const lastFirebaseSyncKeyRef = useRef('');
  useEffect(() => {
    if (!firebaseUser || !userProfile || userProfile.uid !== firebaseUser.uid) {
      return;
    }
    const syncKey = `${userProfile.uid}:${userProfile.username}:${userProfile.mobile}:${userProfile.balance}`;
    if (lastFirebaseSyncKeyRef.current === syncKey) return;
    lastFirebaseSyncKeyRef.current = syncKey;
    void firebaseUser
      .getIdToken()
      .then((token) => syncFirebaseUserToBackend(token, userProfile))
      .catch(() => {});
  }, [firebaseUser, userProfile]);

  // 4. Live Sync for Backend SQLite Player Accounts (balance, deposits, withdrawals, block/suspend)
  const syncBackendPlayerState = useCallback(async (): Promise<number | null> => {
    if (!backendUser || firebaseUser) return null;
    const res = await fetchBackendPlayerBundleDetailed();
    if (res.status === 'ok') {
      applyBackendBundle(res.bundle);
      return res.bundle.user.balance;
    }
    if (res.status === 'blocked' || res.status === 'unauthorized') {
      setBackendToken(null);
      setBackendUser(null);
      setUserProfile(null);
      setActiveGame(null);
      setAccountOpen(false);
      setRoute('home');
      showToast(
        res.status === 'blocked'
          ? res.error
          : 'Your session ended. Please log in again.'
      );
    }
    return null;
  }, [backendUser, firebaseUser, applyBackendBundle, showToast]);

  useEffect(() => {
    if (!backendUser || firebaseUser) return undefined;
    const interval = window.setInterval(() => {
      void syncBackendPlayerState();
    }, 8000);
    const handleFocus = () => {
      void syncBackendPlayerState();
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [backendUser, firebaseUser, syncBackendPlayerState]);

  const syncBackendWallet = async () => {
    if (!backendUser || firebaseUser) return userProfile?.balance ?? 0;
    const latest = await syncBackendPlayerState();
    return latest ?? (userProfile?.balance ?? backendUser.balance);
  };

  const handleUserLogin = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const backendRes = await loginBackendAccount(identifier, password);
    if (backendRes.ok) {
      if (auth.currentUser) {
        await signOut(auth);
      }
      applyBackendBundle(backendRes);
      showToast(`Welcome back, ${backendRes.user.username}!`);
      return { ok: true };
    }
    if (
      backendRes.code &&
      backendRes.code !== 'NOT_FOUND' &&
      backendRes.code !== 'FIREBASE_ACCOUNT'
    ) {
      return { ok: false, error: backendRes.error };
    }

    const res = await loginUserWithCredentials(identifier, password);
    if (res.ok && res.profile) {
      await logoutBackendAccount();
      setBackendUser(null);
      setUserProfile(res.profile);
      showToast(`Welcome back, ${res.profile.username}!`);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleDirectRegister = async (payload: {
    username: string;
    password: string;
    mobile?: string;
    countryCode?: string;
    referCode?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await registerBackendAccount(payload);
    if (res.ok) {
      if (auth.currentUser) {
        await signOut(auth);
      }
      setUserTransactions([]);
      setUserStatements([]);
      setUserBets([]);
      setUserEWallets([]);
      setUserTurnovers([]);
      setUserInvestments([]);
      setRecentlyPlayed([]);
      setBackendUser(res.user);
      setUserProfile(res.user);
      setRoute('home');
      showToast(`Welcome, ${res.user.username}! Account created.`);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  };

  const handleUserGoogleLogin = async (extra?: {
    username?: string;
    mobile?: string;
    countryCode?: string;
    referCode?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await loginUserWithGooglePopup(extra);
    if (res.ok && res.profile) {
      await logoutBackendAccount();
      setBackendUser(null);
      setUserProfile(res.profile);
      setRoute('home');
      showToast(`Welcome, ${res.profile.username}!`);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleForgotPassword = async (
    identifier: string
  ): Promise<{ ok: boolean; message?: string; error?: string }> => {
    return requestPasswordReset(identifier);
  };

  const handleLogout = async () => {
    await logoutBackendAccount();
    await signOut(auth);
    setBackendUser(null);
    setUserProfile(null);
    setActiveGame(null);
    setAccountOpen(false);
    setRoute('home');
    showToast('Logged out successfully.');
  };

  const isLoggedIn = Boolean((firebaseUser || backendUser) && userProfile);
  const currentUser = userProfile || GUEST_USER_SHELL;

  const waDigits = siteConfig.whatsappNumber.replace(/[^0-9]/g, '');
  const waLink = waDigits
    ? `https://wa.me/${waDigits.startsWith('0') ? '88' + waDigits : waDigits}`
    : '#';

  // Enforce immediate account block/suspension lockout if Admin restricts the user
  if (isLoggedIn && userProfile && userProfile.status !== 'Active') {
    return (
      <div className="min-h-screen bg-[#071713] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-red-500/35 bg-[#120b0d] p-7 space-y-4 shadow-2xl">
          <div className="flex justify-center">
            <BrandLogo size="lg" siteName={siteConfig.siteName} logoUrl={siteConfig.logoUrl} />
          </div>
          <h1 className="text-2xl font-extrabold text-red-400">
            Account {userProfile.status === 'Locked' ? 'Blocked' : userProfile.status}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Your account (<strong>{userProfile.username}</strong>) is currently{' '}
            <strong>{userProfile.status === 'Locked' ? 'blocked' : 'suspended'}</strong> by an
            administrator. Betting, deposits, withdrawals, and game access are disabled.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white"
            >
              Contact Support: {siteConfig.whatsappNumber}
            </a>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Maintenance Mode overlay on Main Website (toggled from Admin Setting)
  if (siteConfig.maintenanceMode) {
    return (
      <div className="min-h-screen bg-[#071713] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-2xl border border-teal-500/25 bg-[#0d241e] p-7 space-y-4 shadow-2xl">
          <div className="flex justify-center">
            <BrandLogo size="lg" siteName={siteConfig.siteName} logoUrl={siteConfig.logoUrl} />
          </div>
          <h1 className="text-2xl font-extrabold text-amber-300">
            {siteConfig.siteName} Under Maintenance
          </h1>
          <p className="text-xs sm:text-sm text-teal-100/85 leading-relaxed">
            {siteConfig.marqueeMessage}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <a
              href={waLink}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white"
            >
              WhatsApp: {siteConfig.whatsappNumber}
            </a>
            {siteConfig.telegramLink && (
              <a
                href={siteConfig.telegramLink}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
              >
                Telegram Support
              </a>
            )}
          </div>
        </div>
      </div>
    );
  }

  const navigateProtected = (target: PageRoute) => {
    const publicRoutes: PageRoute[] = ['home', 'signup', 'promotions', 'vip', 'investments'];
    if (!isLoggedIn && !publicRoutes.includes(target)) {
      setLoginOpen(true);
      showToast('Please sign in first.');
      return;
    }
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleLanguage = () => {
    const next: Language = language === 'English' ? 'Bangla' : 'English';
    setLanguage(next);
    showToast(`Language switched to ${next}`);
  };

  const handleManualDeposit = async (payload: {
    bank: BankMethod;
    channelType: PaymentChannelType;
    accountType: string;
    accountNumber: string;
    amount: number;
    trxId: string;
    senderNumber: string;
    promo: string;
  }) => {
    if (!userProfile) return;
    if (backendUser && !firebaseUser) {
      const res = await submitBackendDepositRequest({
        bank: payload.bank,
        channelType: payload.channelType,
        accountType: payload.accountType,
        accountNumber: payload.accountNumber,
        senderNumber: payload.senderNumber,
        trxId: payload.trxId,
        amount: payload.amount,
        promo: payload.promo,
      });
      if (!res.ok) {
        showToast(res.error || 'Could not submit deposit request.');
        return;
      }
      if (res.bundle) applyBackendBundle(res.bundle);
      showToast(
        `Deposit ৳${payload.amount} (${payload.trxId}) submitted! Pending Admin approval.`
      );
      return;
    }
    await submitDepositRequest(userProfile, payload);
    showToast(
      `Deposit ৳${payload.amount} (${payload.trxId}) submitted! Pending Admin approval.`
    );
  };

  const handleManualWithdraw = async (payload: {
    bank: BankMethod;
    accountNumber: string;
    amount: number;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!userProfile) return { ok: false, error: 'Please sign in first.' };
    if (backendUser && !firebaseUser) {
      const res = await submitBackendWithdrawRequest({
        bank: payload.bank,
        accountNumber: payload.accountNumber,
        amount: payload.amount,
      });
      if (res.ok) {
        if (res.bundle) applyBackendBundle(res.bundle);
        showToast(`Withdrawal request for ৳${payload.amount} submitted! Pending Admin approval.`);
      }
      return { ok: res.ok, error: res.error };
    }
    const res = await submitWithdrawRequest(userProfile, payload);
    if (res.ok) {
      showToast(`Withdrawal request for ৳${payload.amount} submitted! Pending Admin approval.`);
    }
    return res;
  };

  const handleAddWallet = async (bank: BankMethod, accountNumber: string) => {
    if (!userProfile) return;
    if (backendUser && !firebaseUser) {
      const res = await bindBackendPlayerEWallet({
        bank,
        accountNumber,
        accountName: userProfile.username,
      });
      if (!res.ok) {
        showToast(res.error || 'Could not bind e-wallet.');
        return;
      }
      if (res.bundle) applyBackendBundle(res.bundle);
      showToast(`${bank} wallet bound successfully!`);
      return;
    }
    await bindUserEWallet(userProfile, bank, accountNumber);
    showToast(`${bank} wallet bound successfully!`);
  };

  const handleDeleteWallet = async (id: string) => {
    if (backendUser && !firebaseUser) {
      const res = await deleteBackendPlayerEWallet(id);
      if (res.bundle) applyBackendBundle(res.bundle);
      showToast('E-wallet removed.');
      return;
    }
    await removeUserEWallet(id);
    showToast('E-wallet removed.');
  };

  const handlePlaceBet = async (
    game: GameItem,
    stake: number
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!userProfile) return { ok: false, error: 'Please sign in first.' };
    const res = await placeProductBet(userProfile, game, stake);
    if (res.ok) {
      showToast(`Bet submitted on ${game.title} (৳${stake})! Synced with Admin.`);
    }
    return res;
  };

  const handleSubscribeInvestment = async (
    plan: InvestmentPlan,
    amount: number
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!userProfile) return { ok: false, error: 'Please sign in first.' };
    return subscribeToInvestmentPlan(userProfile, plan, amount);
  };

  const handleUpdateProfile = async (updates: {
    mobile?: string;
    dateOfBirth?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!userProfile) return { ok: false, error: 'Please sign in first.' };
    if (backendUser && !firebaseUser) {
      const res = await updateBackendPlayerProfile(updates);
      if (res.ok) {
        setBackendUser(res.user);
        setUserProfile(res.user);
        return { ok: true };
      }
      return { ok: false, error: res.error };
    }
    return updateUserProfile(userProfile.uid, updates);
  };

  const pendingWithdrawToday = userTransactions.filter(
    (t) => t.type === 'withdrawal'
  ).length;
  const remainingWithdrawals = Math.max(0, 10 - pendingWithdrawToday);

  const backendHasNewerPaymentConfig = Boolean(
    backendPaymentConfig &&
      backendPaymentConfig.backendUpdatedAt > backendPaymentConfig.firestoreSyncedAt
  );
  const effectivePaymentCompanies: PaymentCompanyConfig[] = backendHasNewerPaymentConfig
    ? backendPaymentConfig!.companies
    : fsPaymentCompaniesFromDb
      ? fsPaymentCompanies
      : backendPaymentConfig?.companies.length
        ? backendPaymentConfig.companies
        : fsPaymentCompanies;
  const banks: AdminBankAccount[] = backendHasNewerPaymentConfig
    ? backendPaymentConfig!.banks
    : fsBanksFromDb
      ? fsBanks
      : backendPaymentConfig?.banks.length
        ? backendPaymentConfig.banks
        : fsBanks;

  return (
    <div className="min-h-screen bg-[#0d1012] text-white flex flex-col">
      <TopBar
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        isLoggedIn={isLoggedIn}
        balance={currentUser.balance}
        exp={currentUser.exp}
        onOpenDrawer={() => setDrawerOpen(true)}
        onGoHome={() => setRoute('home')}
        onOpenAccount={() => setAccountOpen(true)}
        onOpenLogin={() => setLoginOpen(true)}
      />

      <main className="flex-1">
        {route === 'home' && (
          <HomeView
            siteConfig={siteConfig}
            banners={banners}
            notices={notices}
            products={products}
            gameProviders={gameProviders}
            gameCategories={gameCategories}
            recentlyPlayed={recentlyPlayed}
            investmentPlans={investmentPlans}
            isLoggedIn={isLoggedIn}
            language={language}
            activeCategory={activeCategory}
            referCode={currentUser.ownReferCode}
            todayCommission={currentUser.commission}
            onSelectCategory={setActiveCategory}
            onLaunchGame={(game) => {
              if (!game.active) {
                showToast('This product is currently disabled by Admin.');
                return;
              }
              if (userProfile) {
                void recordUserRecentlyPlayed(userProfile.uid, game);
              }
              setActiveGame(game);
            }}
            onNavigate={navigateProtected}
            onOpenLogin={() => setLoginOpen(true)}
            onToast={showToast}
          />
        )}

        {route === 'signup' && (
          <SignUpView
            siteName={siteConfig.siteName}
            logoUrl={siteConfig.logoUrl}
            promoTitle={siteConfig.promoBannerTitle}
            initialReferCode={urlRefCode}
            onBack={() => setRoute('home')}
            onOpenLogin={() => setLoginOpen(true)}
            onDirectRegister={handleDirectRegister}
            onGoogleLogin={handleUserGoogleLogin}
          />
        )}

        {(route === 'deposit' ||
          route === 'withdraw' ||
          route === 'deposit-history' ||
          route === 'withdraw-history') && (
          <WalletView
            mode={route}
            balance={currentUser.balance}
            eWallets={userEWallets}
            deposits={userTransactions}
            turnovers={userTurnovers}
            paymentCompanies={effectivePaymentCompanies}
            depositBanks={banks.filter((b) => b.category === 'Deposit')}
            withdrawBanks={banks.filter((b) => b.category === 'Withdrawal')}
            minDeposit={siteConfig.minDeposit ?? 100}
            maxDeposit={siteConfig.maxDeposit ?? 30000}
            remainingWithdrawals={remainingWithdrawals}
            onSwitchMode={(m) => setRoute(m)}
            onManualDeposit={handleManualDeposit}
            onManualWithdraw={handleManualWithdraw}
            onAddWallet={handleAddWallet}
            onDeleteWallet={handleDeleteWallet}
            onRecallBalance={() => {
              void syncBackendWallet().then((bal) => {
                showToast(`Wallet balance synced live: BDT ${bal.toFixed(2)}`);
              });
            }}
            onToast={showToast}
          />
        )}

        {route === 'investments' && (
          <InvestmentPlansView
            plans={investmentPlans}
            investments={userInvestments}
            balance={currentUser.balance}
            isLoggedIn={isLoggedIn}
            onBack={() => setRoute('home')}
            onOpenLogin={() => setLoginOpen(true)}
            onSubscribePlan={handleSubscribeInvestment}
            onToast={showToast}
          />
        )}

        {route === 'refer' && (
          <ReferralView
            siteConfig={siteConfig}
            referCode={currentUser.ownReferCode}
            todayCommission={currentUser.commission}
            monthCommission={currentUser.commission}
            onBack={() => setRoute('home')}
            onToast={showToast}
          />
        )}

        {route === 'turnover' && (
          <TurnoverView turnovers={userTurnovers} onBack={() => setRoute('home')} />
        )}

        {route === 'bonus' && <BonusCenterView onBack={() => setRoute('home')} />}

        {route === 'profile' && (
          <ProfileView
            user={currentUser}
            onBack={() => setRoute('home')}
            onUpdateProfile={handleUpdateProfile}
            onToast={showToast}
          />
        )}

        {(route === 'account-statement' ||
          route === 'bets-history' ||
          route === 'profit-loss') && (
          <HistoryView
            mode={route}
            statements={userStatements}
            bets={userBets}
            onBack={() => setRoute('home')}
          />
        )}

        {route === 'promotions' && (
          <PromotionsView
            banners={banners}
            onBack={() => setRoute('home')}
            onDeposit={() => navigateProtected('deposit')}
          />
        )}

        {route === 'vip' && (
          <VipView vipLevel={currentUser.vipLevel} onBack={() => setRoute('home')} />
        )}
      </main>

      <BottomNav
        isLoggedIn={isLoggedIn}
        activeRoute={route}
        language={language}
        onToggleLanguage={handleToggleLanguage}
        onNavigate={navigateProtected}
        onOpenLogin={() => setLoginOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <SideDrawer
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        isOpen={drawerOpen}
        isLoggedIn={isLoggedIn}
        language={language}
        gameCategories={gameCategories}
        onClose={() => setDrawerOpen(false)}
        onNavigate={navigateProtected}
        onSelectCategory={setActiveCategory}
        onToggleLanguage={handleToggleLanguage}
        onLogout={handleLogout}
        onOpenLogin={() => setLoginOpen(true)}
      />

      <AccountOverlay
        isOpen={accountOpen}
        user={currentUser}
        balance={currentUser.balance}
        siteConfig={siteConfig}
        onClose={() => setAccountOpen(false)}
        onNavigate={navigateProtected}
        onRefreshWallet={() => {
          void syncBackendWallet().then((bal) => {
            showToast(`Wallet synced: BDT ${bal.toFixed(2)}`);
          });
        }}
        onLogout={handleLogout}
      />

      <LoginModal
        siteName={siteConfig.siteName}
        logoUrl={siteConfig.logoUrl}
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLogin={handleUserLogin}
        onGoogleLogin={handleUserGoogleLogin}
        onForgotPassword={handleForgotPassword}
        onSendResetOtp={initiatePhonePasswordResetOtp}
        onVerifyResetOtp={verifyPhonePasswordResetOtp}
        onCompleteResetPassword={completePhonePasswordReset}
        onCancelResetOtp={cancelPhonePasswordReset}
        onClearResetRecaptcha={clearPhoneRecaptcha}
        onGoSignUp={() => setRoute('signup')}
      />

      <GamePlayModal
        game={activeGame}
        providerConfig={
          activeGame
            ? gameProviders.find(
                (p) =>
                  p.id === activeGame.providerId ||
                  p.name.toLowerCase() === activeGame.provider.toLowerCase()
              )
            : undefined
        }
        isLoggedIn={isLoggedIn}
        balance={currentUser.balance}
        onClose={() => {
          setActiveGame(null);
          void syncBackendWallet();
        }}
        onOpenLogin={() => setLoginOpen(true)}
        onOpenDeposit={() => {
          setActiveGame(null);
          navigateProtected('deposit');
        }}
        onPlaceBet={handlePlaceBet}
        onOfficialLaunch={async (game, provCfg) => {
          if (!userProfile) {
            return {
              ok: false,
              launchBlocked: true,
              errorCode: 'AUTH_REQUIRED',
              reason: 'Please sign in first.',
            };
          }
          return requestOfficialGameLaunch(userProfile, game, provCfg);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[#0c8c84] text-white text-xs font-bold shadow-xl border border-white/20 whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
}
