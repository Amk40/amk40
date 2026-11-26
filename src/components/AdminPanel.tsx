import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Command,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Plug,
  Plus,
  RefreshCw,
  RotateCw,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Unlock,
  User,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo, PaymentCompanyLogo } from './BrandLogo';
import {
  INITIAL_GAME_PROVIDERS,
  OFFICIAL_CATEGORIES,
  PROVIDER_INTEGRATION_PACKAGES,
} from '../data/gamingIntegrationData';
import {
  adminAdjustUserBalance,
  adminDeleteApiErrorLog,
  adminDeleteBank,
  adminDeleteBanner,
  adminDeleteInvestmentPlan,
  adminDeleteNotice,
  adminDeletePaymentCompany,
  adminDeleteProduct,
  adminProcessInvestment,
  adminProcessTransaction,
  adminSaveAutoDepositConfig,
  adminSaveSiteConfig,
  adminSettleBet,
  adminTopUpBalance,
  adminUpdateUserControl,
  adminUpsertBank,
  adminUpsertBanner,
  adminUpsertGameCategory,
  adminUpsertGameProvider,
  adminUpsertInvestmentPlan,
  adminUpsertNotice,
  adminUpsertPaymentCompany,
  adminUpsertProduct,
  fetchBackendProviderEnvStatus,
  generateLocalAdminCaptcha,
  isSafeHttpUrl,
  testProviderApiConnection,
} from '../services/firestoreService';
import {
  addAuthorizedAdminAccount,
  type AdminAccountInfo,
  type AdminBackendOverview,
  changeAdminPasswordBackend,
  fetchAdminAccountsList,
  fetchAdminAuthStatus,
  getAdminSessionToken,
  removeAuthorizedAdminAccount,
} from '../services/backendAuthService';
import {
  AdminBankAccount,
  AgentProfile,
  ApiErrorLogEntry,
  AuditLogEntry,
  AutoDepositSettings,
  BackendProviderEnvStatus,
  BankMethod,
  BetHistoryEntry,
  DepositRecord,
  GameCategory,
  GameCategoryConfig,
  GameItem,
  GameProviderConfig,
  GameSessionRecord,
  InvestmentPlan,
  NoticeItem,
  PaymentChannelType,
  PaymentCompanyConfig,
  PromoBanner,
  StatementEntry,
  UnifiedSiteConfig,
  UserInvestment,
  UserProfile,
} from '../types';

type AdminSection =
  | 'dashboard'
  | 'providers'
  | 'categories'
  | 'products'
  | 'apilogs'
  | 'integrationpackage'
  | 'plans'
  | 'notices'
  | 'autodeposit'
  | 'downline'
  | 'betlist'
  | 'betlistlive'
  | 'risk'
  | 'report'
  | 'banking'
  | 'deposithistory'
  | 'withdrawhistory'
  | 'addbanks'
  | 'banner'
  | 'support'
  | 'adminsetting'
  | 'auditlogs'
  | 'myaccount';

export interface AdminPanelProps {
  firebaseUser: FirebaseUser | null;
  isVerifiedAdmin: boolean;
  authLoading: boolean;
  currentAdminRole?: 'super_admin' | 'admin';
  onAdminCredentialsUpdated?: (admin: AdminAccountInfo) => void;
  siteConfig: UnifiedSiteConfig;
  autoDepositSettings: AutoDepositSettings;
  agent: AgentProfile;
  banners: PromoBanner[];
  notices: NoticeItem[];
  products: GameItem[];
  gameProviders: GameProviderConfig[];
  gameCategories: GameCategoryConfig[];
  apiErrorLogs: ApiErrorLogEntry[];
  gameSessions: GameSessionRecord[];
  investmentPlans: InvestmentPlan[];
  userInvestments: UserInvestment[];
  users: UserProfile[];
  paymentCompanies: PaymentCompanyConfig[];
  banks: AdminBankAccount[];
  onRefreshPaymentConfig?: () => Promise<void> | void;
  transactions: DepositRecord[];
  statements: StatementEntry[];
  bets: BetHistoryEntry[];
  auditLogs: AuditLogEntry[];
  onAdminLogin: (
    identifier: string,
    password: string,
    captchaChallengeId: string,
    captchaCode: string
  ) => Promise<{
    ok: boolean;
    needsVerification?: boolean;
    setupRequired?: boolean;
    refreshCaptcha?: boolean;
    email?: string;
    error?: string;
  }>;
  onAdminSetupPassword?: (
    username: string,
    password: string,
    captchaChallengeId: string,
    captchaCode: string
  ) => Promise<{
    ok: boolean;
    refreshCaptcha?: boolean;
    error?: string;
  }>;
  onAdminGoogleLogin: () => Promise<{ ok: boolean; email?: string; error?: string }>;
  onAdminForgotPassword: (
    identifier: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  onAdminRefreshVerification: () => Promise<{ ok: boolean; error?: string }>;
  onAdminResendVerification: () => Promise<{ ok: boolean; message?: string; error?: string }>;
  onAdminLogout: () => Promise<void>;
  onViewLiveSite?: () => void;
  backendAgLogs?: AdminBackendOverview['agLogs'];
  onProcessBackendTx?: (
    txId: string,
    decision: 'Completed' | 'Rejected',
    remark: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdjustBackendBalance?: (
    uid: string,
    action: 'Deposit' | 'Withdraw',
    amount: number,
    remark: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateBackendUserControl?: (
    uid: string,
    updates: {
      status?: 'Active' | 'Suspended' | 'Locked';
      creditRef?: number;
      exposureLimit?: number;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

const I18N = {
  en: {
    portalTitle: 'Agent Portal',
    viewLiveSite: 'View Live Site',
    logout: 'Logout',
    dashboard: 'Dashboard',
    providers: 'Game Providers & API',
    categories: 'Game Categories',
    products: 'Game List / Products',
    apilogs: 'Integration Status & Error Logs',
    integrationpackage: 'Integration Package & Docs',
    plans: 'Investment Plans',
    notices: 'Notices & Alerts',
    autodeposit: 'Auto Deposit APP Details',
    downline: 'Downline List',
    betlist: 'BetList & Game History',
    betlistlive: 'BetListLive',
    risk: 'Risk Management',
    report: 'My Report',
    banking: 'Banking',
    deposithistory: 'Deposit History',
    withdrawhistory: 'Withdraw History',
    addbanks: 'Payment Settings',
    banner: 'Banner',
    support: 'Customer Support',
    adminsetting: 'Admin Setting',
    auditlogs: 'Audit Logs',
    myaccount: 'My Account',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    siteLive: 'Site Live',
    maintOn: 'Maintenance ON',
  },
  bn: {
    portalTitle: 'এজেন্ট পোর্টাল',
    viewLiveSite: 'লাইভ সাইট',
    logout: 'লগআউট',
    dashboard: 'ড্যাশবোর্ড',
    providers: 'গেম প্রোভাইডার ও API',
    categories: 'গেম ক্যাটাগরি',
    products: 'গেম তালিকা / প্রোডাক্ট',
    apilogs: 'ইন্টিগ্রেশন স্ট্যাটাস ও API লগ',
    integrationpackage: 'ইন্টিগ্রেশন প্যাকেজ ও ডকস',
    plans: 'ইনভেস্টমেন্ট প্ল্যান',
    notices: 'নোটিশ ও ঘোষণা',
    autodeposit: 'অটো ডিপোজিট অ্যাপ',
    downline: 'ডাউনলাইন তালিকা',
    betlist: 'বেট তালিকা',
    betlistlive: 'লাইভ বেট',
    risk: 'রিস্ক ম্যানেজমেন্ট',
    report: 'রিপোর্টসমূহ',
    banking: 'ব্যাংকিং ট্রান্সফার',
    deposithistory: 'ডিপোজিট হিস্ট্রি',
    withdrawhistory: 'উইথড্র হিস্ট্রি',
    addbanks: 'পেমেন্ট সেটিংস',
    banner: 'ব্যানার',
    support: 'কাস্টমার সাপোর্ট',
    adminsetting: 'অ্যাডমিন সেটিংস',
    auditlogs: 'অডিট লগ',
    myaccount: 'আমার অ্যাকাউন্ট',
    deposit: 'ডিপোজিট',
    withdraw: 'উইথড্র',
    siteLive: 'সাইট লাইভ',
    maintOn: 'মেইনটেন্যান্স চালু',
  },
};

function fmtMoney(n: number) {
  return Number(n || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function DonutChart({
  title,
  centerLabel,
  pLabel,
  pVal,
  sLabel,
  sVal,
}: {
  title: string;
  centerLabel: string;
  pLabel: string;
  pVal: number;
  sLabel: string;
  sVal: number;
}) {
  const sum = pVal + sVal;
  const total = Math.max(0.01, sum);
  const r = 56;
  const c = 2 * Math.PI * r;
  const pDash = (pVal / total) * c;
  const sDash = c - pDash;
  const pPct = sum > 0 ? Math.round((pVal / sum) * 100) : 0;
  const sPct = sum > 0 ? 100 - pPct : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          Total: BDT {fmtMoney(sum)}
        </span>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-6">
        <div className="relative w-36 h-36 shrink-0">
          <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90">
            <circle cx="75" cy="75" r={r} fill="none" stroke="#e2e8f0" strokeWidth="20" />
            {sVal > 0 && (
              <circle
                cx="75"
                cy="75"
                r={r}
                fill="none"
                stroke="#0f766e"
                strokeWidth="20"
                strokeDasharray={`${sDash} ${c}`}
                strokeDashoffset={-pDash}
              />
            )}
            {pVal > 0 && (
              <circle
                cx="75"
                cy="75"
                r={r}
                fill="none"
                stroke="#10b981"
                strokeWidth="20"
                strokeDasharray={`${pDash} ${c}`}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
            <span className="text-[10px] text-slate-500 font-medium">{centerLabel}</span>
            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
              BDT {Math.round(pVal)}
            </span>
          </div>
        </div>
        <div className="space-y-2.5 text-xs min-w-[200px]">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#10b981]" />
              {pLabel}
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              BDT {pVal.toFixed(2)} <span className="text-slate-400">({pPct}%)</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0f766e]" />
              {sLabel}
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              BDT {sVal.toFixed(2)} <span className="text-slate-400">({sPct}%)</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminPanel({
  firebaseUser,
  isVerifiedAdmin,
  authLoading,
  currentAdminRole,
  onAdminCredentialsUpdated,
  siteConfig,
  autoDepositSettings,
  agent,
  banners,
  notices,
  products,
  gameProviders,
  gameCategories,
  apiErrorLogs,
  gameSessions,
  investmentPlans,
  userInvestments,
  users,
  paymentCompanies,
  banks,
  onRefreshPaymentConfig,
  transactions,
  bets,
  auditLogs,
  onAdminLogin,
  onAdminSetupPassword,
  onAdminGoogleLogin,
  onAdminForgotPassword,
  onAdminRefreshVerification,
  onAdminResendVerification,
  onAdminLogout,
  backendAgLogs = [],
  onProcessBackendTx,
  onAdjustBackendBalance,
  onUpdateBackendUserControl,
}: AdminPanelProps) {
  const [lang, setLang] = useState<'en' | 'bn'>(() => {
    try {
      return localStorage.getItem('melbet_admin_lang') === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [mobileMenu, setMobileMenu] = useState(false);

  const [loginMode, setLoginMode] = useState<'login' | 'setup' | 'forgot' | 'verify'>('login');
  const [setupRequired, setSetupRequired] = useState(false);
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupEmailHint, setSetupEmailHint] = useState('');
  const [adminIdentifier, setAdminIdentifier] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [initialCaptcha] = useState(() => generateLocalAdminCaptcha());
  const [captchaChallengeId, setCaptchaChallengeId] = useState(initialCaptcha.challengeId);
  const [captchaCode, setCaptchaCode] = useState(initialCaptcha.code);
  const [captchaImage, setCaptchaImage] = useState(initialCaptcha.imageDataUrl);
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState('');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const loadCaptcha = useCallback((clearCode = true) => {
    setCaptchaLoading(true);
    if (clearCode) setCaptchaInput('');
    const next = generateLocalAdminCaptcha();
    setCaptchaChallengeId(next.challengeId);
    setCaptchaCode(next.code);
    setCaptchaImage(next.imageDataUrl);
    setCaptchaLoading(false);
  }, []);

  useEffect(() => {
    if (!authLoading && !isVerifiedAdmin) {
      void fetchAdminAuthStatus().then((st) => {
        if (st.ok) {
          setSetupRequired(st.setupRequired);
          setSetupEmailHint(st.emailHint);
          if (st.setupRequired) {
            setAdminIdentifier((prev) => prev || st.defaultUsername || 'AdminAgent');
            setLoginMode((prev) => (prev === 'login' ? 'setup' : prev));
          }
        }
      });
    }
  }, [authLoading, isVerifiedAdmin]);

  useEffect(() => {
    if (!authLoading && !isVerifiedAdmin && (loginMode === 'login' || loginMode === 'setup')) {
      loadCaptcha(false);
    }
  }, [authLoading, isVerifiedAdmin, loginMode, loadCaptcha]);

  // Filters
  const [walletSearch, setWalletSearch] = useState('');
  const [walletBank, setWalletBank] = useState('All');
  const [walletChannel, setWalletChannel] = useState<'All' | 'Personal' | 'Agent'>('All');
  const [walletStatus, setWalletStatus] = useState('All');
  const [payCatFilter, setPayCatFilter] = useState<'All' | 'Deposit' | 'Withdrawal'>('All');
  const [payCompanyFilter, setPayCompanyFilter] = useState('All');
  const [payChannelFilter, setPayChannelFilter] = useState<'All' | 'Personal' | 'Agent'>('All');
  const [downlineSearch, setDownlineSearch] = useState('');
  const [downlineStatus, setDownlineStatus] = useState('All');
  const [bankingSearch, setBankingSearch] = useState('');
  const [bankingDrafts, setBankingDrafts] = useState<
    Record<string, { action: 'D' | 'W'; amount: string; remark: string }>
  >({});
  const [betSearch, setBetSearch] = useState('');
  const [betSport, setBetSport] = useState('All');
  const [riskSport, setRiskSport] = useState('All');
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('All');
  const [auditSearch, setAuditSearch] = useState('');
  const [betTab, setBetTab] = useState<'bets' | 'sessions'>('bets');
  const [backendEnvStatus, setBackendEnvStatus] = useState<BackendProviderEnvStatus[]>([]);
  const [loadingEnvStatus, setLoadingEnvStatus] = useState(false);
  const [testingProviderId, setTestingProviderId] = useState<string | null>(null);
  const [selectedPackageProviderId, setSelectedPackageProviderId] = useState<string>('ag-open-platform');
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountInfo[]>([]);
  const [adminRegistryLoading, setAdminRegistryLoading] = useState(false);
  const [adminRegistryBusy, setAdminRegistryBusy] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState('');

  // Change Admin Username & Password form state (Super Admin only)
  const [credCurrentPassword, setCredCurrentPassword] = useState('');
  const [credUsernameDraft, setCredUsernameDraft] = useState(agent.username || 'AdminAgent');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [showCredCurrentPass, setShowCredCurrentPass] = useState(false);
  const [showCredNewPass, setShowCredNewPass] = useState(false);
  const [credBusy, setCredBusy] = useState(false);
  const [credStatus, setCredStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Modals
  const [modal, setModal] = useState<
    | null
    | 'editUser'
    | 'addBank'
    | 'companyForm'
    | 'bannerForm'
    | 'productForm'
    | 'providerForm'
    | 'noticeForm'
    | 'planForm'
    | 'topUp'
  >(null);

  // Provider Config Modal state
  const [editingProvider, setEditingProvider] = useState<GameProviderConfig | null>(null);
  const [prvEnv, setPrvEnv] = useState<'Sandbox' | 'Production'>('Sandbox');
  const [prvWalletMode, setPrvWalletMode] = useState<'Seamless' | 'Transfer'>('Seamless');
  const [prvApiBaseUrl, setPrvApiBaseUrl] = useState('');
  const [prvOperatorId, setPrvOperatorId] = useState('');
  const [prvCurrency, setPrvCurrency] = useState('BDT');
  const [prvLicenseAuth, setPrvLicenseAuth] = useState('');
  const [prvRestricted, setPrvRestricted] = useState('');
  const [prvLicenseVerified, setPrvLicenseVerified] = useState(false);
  const [prvJurisdictionApproved, setPrvJurisdictionApproved] = useState(false);
  const [prvApiApproved, setPrvApiApproved] = useState(false);
  const [prvEnabled, setPrvEnabled] = useState(true);

  // Edit User Control state
  const [editUserTarget, setEditUserTarget] = useState<UserProfile | null>(null);
  const [euStatus, setEuStatus] = useState<'Active' | 'Suspended' | 'Locked'>('Active');
  const [euVip, setEuVip] = useState('1');
  const [euCredit, setEuCredit] = useState('0');
  const [euExpLimit, setEuExpLimit] = useState('100000');

  // Payment Account form (Add / Edit)
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [nbCompanyId, setNbCompanyId] = useState<string>('');
  const [nbCat, setNbCat] = useState<'Deposit' | 'Withdrawal'>('Deposit');
  const [nbName, setNbName] = useState<BankMethod>('Bkash');
  const [nbChannel, setNbChannel] = useState<PaymentChannelType>('Personal');
  const [nbAccName, setNbAccName] = useState('Bkash Personal');
  const [nbNum, setNbNum] = useState('');
  const [nbLogoUrl, setNbLogoUrl] = useState('');
  const [nbInstructions, setNbInstructions] = useState('');
  const [nbActive, setNbActive] = useState(true);

  // Payment Company form (Add / Edit)
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [pmcName, setPmcName] = useState('');
  const [pmcCode, setPmcCode] = useState('');
  const [pmcLogoUrl, setPmcLogoUrl] = useState('');
  const [pmcAccentColor, setPmcAccentColor] = useState('#0F766E');
  const [pmcCategoryType, setPmcCategoryType] = useState<
    'Mobile Wallet' | 'Bank Transfer' | 'Crypto / Other'
  >('Mobile Wallet');
  const [pmcSupportsPersonal, setPmcSupportsPersonal] = useState(true);
  const [pmcSupportsAgent, setPmcSupportsAgent] = useState(true);
  const [pmcSortOrder, setPmcSortOrder] = useState('6');
  const [pmcInstructions, setPmcInstructions] = useState('');
  const [pmcActive, setPmcActive] = useState(true);

  // Banner form (Add / Edit)
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [nbanTitle, setNbanTitle] = useState('');
  const [nbanSub, setNbanSub] = useState('');
  const [nbanCat, setNbanCat] = useState('Sports');
  const [nbanTheme, setNbanTheme] = useState<'emerald' | 'gold' | 'crimson' | 'teal'>('emerald');
  const [nbanUrl, setNbanUrl] = useState('');

  // Product form (Add / Edit)
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prdTitle, setPrdTitle] = useState('');
  const [prdZhTitle, setPrdZhTitle] = useState('');
  const [prdProvider, setPrdProvider] = useState('AG Open Platform');
  const [prdProviderId, setPrdProviderId] = useState('ag-open-platform');
  const [prdGameCode, setPrdGameCode] = useState('');
  const [prdAgGameId, setPrdAgGameId] = useState('');
  const [prdOfficialGameId, setPrdOfficialGameId] = useState('');
  const [prdCategory, setPrdCategory] = useState<GameCategory>('Slot Games');
  const [prdPrice, setPrdPrice] = useState('50');
  const [prdDesc, setPrdDesc] = useState('');
  const [prdImgUrl, setPrdImgUrl] = useState('');
  const [prdBadge, setPrdBadge] = useState('HOT');
  const [prdRtp, setPrdRtp] = useState('97.0%');
  const [prdFeatured, setPrdFeatured] = useState(false);
  const [prdIsLive, setPrdIsLive] = useState(false);
  const [prdLaunchMode, setPrdLaunchMode] = useState<'Official API' | 'Platform Catalog'>('Official API');
  const [prdActive, setPrdActive] = useState(true);

  // Notice form (Add / Edit)
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [ntcTitle, setNtcTitle] = useState('');
  const [ntcMessage, setNtcMessage] = useState('');
  const [ntcMessageBn, setNtcMessageBn] = useState('');
  const [ntcLevel, setNtcLevel] = useState<'info' | 'promo' | 'alert'>('info');
  const [ntcActive, setNtcActive] = useState(true);

  // Investment Plan form (Add / Edit)
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [plnName, setPlnName] = useState('');
  const [plnDesc, setPlnDesc] = useState('');
  const [plnMin, setPlnMin] = useState('500');
  const [plnMax, setPlnMax] = useState('50000');
  const [plnRoi, setPlnRoi] = useState('3.5');
  const [plnDays, setPlnDays] = useState('15');
  const [plnImgUrl, setPlnImgUrl] = useState('');
  const [plnActive, setPlnActive] = useState(true);

  // Top-up form
  const [topUpAmt, setTopUpAmt] = useState('5000');

  // Settings local controlled drafts
  const [siteNameDraft, setSiteNameDraft] = useState(siteConfig.siteName);
  const [logoUrlDraft, setLogoUrlDraft] = useState(siteConfig.logoUrl || '');
  const [promoDraft, setPromoDraft] = useState(siteConfig.promoBannerTitle);
  const [marqueeDraft, setMarqueeDraft] = useState(siteConfig.marqueeMessage);
  const [marqueeBnDraft, setMarqueeBnDraft] = useState(siteConfig.marqueeMessageBn);
  const [minDepDraft, setMinDepDraft] = useState(String(siteConfig.minDeposit ?? 100));
  const [maxDepDraft, setMaxDepDraft] = useState(String(siteConfig.maxDeposit ?? 30000));
  const [maintDraft, setMaintDraft] = useState(siteConfig.maintenanceMode);

  const [supTgDraft, setSupTgDraft] = useState(siteConfig.telegramLink);
  const [supWaDraft, setSupWaDraft] = useState(siteConfig.whatsappNumber);
  const [supEmailDraft, setSupEmailDraft] = useState(siteConfig.supportEmail);

  const [adConnected, setAdConnected] = useState(autoDepositSettings.appConnected);
  const [adDevice, setAdDevice] = useState(autoDepositSettings.deviceName);
  const [adSim, setAdSim] = useState(autoDepositSettings.simSlot);
  const [adMin, setAdMin] = useState(String(autoDepositSettings.minAmount));
  const [adMax, setAdMax] = useState(String(autoDepositSettings.maxAmount));
  const [adAutoLim, setAdAutoLim] = useState(String(autoDepositSettings.autoApproveLimit));

  const showNotice = (ok: boolean, text: string) => {
    setNotice({ ok, text });
    setTimeout(() => {
      setNotice((prev) => (prev && prev.text === text ? null : prev));
    }, 3800);
  };

  const handleLangChange = (next: 'en' | 'bn') => {
    setLang(next);
    try {
      localStorage.setItem('melbet_admin_lang', next);
    } catch {
      // Ignore
    }
  };

  const loadBackendEnvStatus = useCallback(async () => {
    setLoadingEnvStatus(true);
    try {
      const res = await fetchBackendProviderEnvStatus();
      if (res.ok && res.providers) {
        setBackendEnvStatus(res.providers);
      }
    } finally {
      setLoadingEnvStatus(false);
    }
  }, []);

  const loadAdminAccounts = useCallback(async () => {
    const token =
      getAdminSessionToken() || (await firebaseUser?.getIdToken().catch(() => '')) || '';
    if (!token) return;
    setAdminRegistryLoading(true);
    try {
      const res = await fetchAdminAccountsList(token);
      if (res.ok && res.admins) {
        setAdminAccounts(res.admins);
      }
    } finally {
      setAdminRegistryLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (
      isVerifiedAdmin &&
      (section === 'providers' || section === 'apilogs' || section === 'integrationpackage')
    ) {
      void loadBackendEnvStatus();
    }
    if (isVerifiedAdmin && (section === 'adminsetting' || section === 'myaccount')) {
      void loadAdminAccounts();
    }
  }, [isVerifiedAdmin, section, loadBackendEnvStatus, loadAdminAccounts]);

  const handleSectionChange = (sec: AdminSection) => {
    setSection(sec);
    setMobileMenu(false);
    if (sec === 'adminsetting') {
      setSiteNameDraft(siteConfig.siteName);
      setLogoUrlDraft(siteConfig.logoUrl || '');
      setPromoDraft(siteConfig.promoBannerTitle);
      setMarqueeDraft(siteConfig.marqueeMessage);
      setMarqueeBnDraft(siteConfig.marqueeMessageBn);
      setMinDepDraft(String(siteConfig.minDeposit ?? 100));
      setMaxDepDraft(String(siteConfig.maxDeposit ?? 30000));
      setMaintDraft(siteConfig.maintenanceMode);
      setCredUsernameDraft(agent.username || 'AdminAgent');
      setCredCurrentPassword('');
      setCredNewPassword('');
      setCredConfirmPassword('');
      setCredStatus(null);
    } else if (sec === 'support') {
      setSupTgDraft(siteConfig.telegramLink);
      setSupWaDraft(siteConfig.whatsappNumber);
      setSupEmailDraft(siteConfig.supportEmail);
    } else if (sec === 'autodeposit') {
      setAdConnected(autoDepositSettings.appConnected);
      setAdDevice(autoDepositSettings.deviceName);
      setAdSim(autoDepositSettings.simSlot);
      setAdMin(String(autoDepositSettings.minAmount));
      setAdMax(String(autoDepositSettings.maxAmount));
      setAdAutoLim(String(autoDepositSettings.autoApproveLimit));
    }
  };

  const analytics = useMemo(() => {
    let liveStake = 0;
    let liveLiab = 0;
    let houseWin = 0;
    let houseLoss = 0;
    bets.forEach((b) => {
      if (b.status === 'Active') {
        liveStake += b.stake;
        liveLiab += b.potentialProfit;
      } else {
        if (b.net < 0) houseWin += Math.abs(b.net);
        else if (b.net > 0) houseLoss += b.net;
      }
    });
    return { liveStake, liveLiab, houseWin, houseLoss };
  }, [bets]);

  const pendingDeposits = transactions.filter(
    (t) => t.type === 'deposit' && t.status === 'Pending'
  );
  const pendingWithdraws = transactions.filter(
    (t) => t.type === 'withdrawal' && t.status === 'Pending'
  );
  const pendingInvestments = userInvestments.filter((i) => i.status === 'Pending');

  const handleDownloadZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const res = await fetch('/amk40-hosting-bundle.zip', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'amk40-hosting-bundle.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      showNotice(true, 'Hosting ZIP download started (amk40-hosting-bundle.zip).');
    } catch {
      showNotice(
        false,
        'Browser blocked automatic download inside preview. Use Google AI Studio top-right Download icon to export the project.'
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleAdminCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (!adminIdentifier.trim() || !adminPassword) {
      setLoginError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ইউজারনেম বা ইমেইল এবং পাসওয়ার্ড দিন।'
          : 'Please enter your Username or Email and Password.'
      );
      return;
    }
    if (!/^\d{4}$/.test(captchaInput.trim())) {
      setLoginError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ৪-সংখ্যার CAPTCHA কোডটি সঠিকভাবে লিখুন।'
          : 'Please enter the 4-digit CAPTCHA security code.'
      );
      return;
    }
    if (!captchaCode || captchaInput.trim() !== captchaCode) {
      setLoginError(
        lang === 'bn'
          ? '৪-সংখ্যার CAPTCHA কোডটি মেলেনি। নতুন কোড দিয়ে আবার চেষ্টা করুন।'
          : 'Incorrect 4-digit CAPTCHA code. Please try the new code.'
      );
      loadCaptcha(true);
      return;
    }
    setLoginBusy(true);
    try {
      const res = await onAdminLogin(
        adminIdentifier.trim(),
        adminPassword,
        captchaChallengeId,
        captchaInput.trim()
      );
      if (!res.ok) {
        if (res.needsVerification) {
          setLoginMode('verify');
          setLoginSuccess(res.error || '');
        } else if (res.setupRequired) {
          setSetupRequired(true);
          setAdminPassword('');
          setSetupConfirmPassword('');
          setLoginMode('setup');
          setLoginError(res.error || 'Please complete first-time Super Admin password setup.');
          loadCaptcha(true);
        } else {
          setLoginError(res.error || 'Admin login failed.');
          if (res.refreshCaptcha) {
            loadCaptcha(true);
          }
        }
      } else {
        setAdminPassword('');
        setCaptchaInput('');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (!adminIdentifier.trim() || !adminPassword) {
      setLoginError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ইউজারনেম ও নতুন পাসওয়ার্ড দিন।'
          : 'Please enter an Admin Username and New Password.'
      );
      return;
    }
    if (adminPassword.length < 8) {
      setLoginError(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।'
          : 'Password must be at least 8 characters long.'
      );
      return;
    }
    if (adminPassword !== setupConfirmPassword) {
      setLoginError(
        lang === 'bn'
          ? 'দুইটি পাসওয়ার্ড এক নয়। আবার যাচাই করুন।'
          : 'Passwords do not match. Please re-enter.'
      );
      return;
    }
    if (!/^\d{4}$/.test(captchaInput.trim())) {
      setLoginError(
        lang === 'bn'
          ? 'অনুগ্রহ করে ৪-সংখ্যার CAPTCHA কোডটি সঠিকভাবে লিখুন।'
          : 'Please enter the 4-digit CAPTCHA security code.'
      );
      return;
    }
    if (!captchaCode || captchaInput.trim() !== captchaCode) {
      setLoginError(
        lang === 'bn'
          ? '৪-সংখ্যার CAPTCHA কোডটি মেলেনি। নতুন কোড দিয়ে আবার চেষ্টা করুন।'
          : 'Incorrect 4-digit CAPTCHA code. Please try the new code.'
      );
      loadCaptcha(true);
      return;
    }
    if (!onAdminSetupPassword) {
      setLoginError('Admin setup handler is unavailable.');
      return;
    }
    setLoginBusy(true);
    try {
      const res = await onAdminSetupPassword(
        adminIdentifier.trim(),
        adminPassword,
        captchaChallengeId,
        captchaInput.trim()
      );
      if (!res.ok) {
        setLoginError(res.error || 'Could not save Admin password.');
        if (res.refreshCaptcha) {
          loadCaptcha(true);
        }
      } else {
        setSetupRequired(false);
        setAdminPassword('');
        setSetupConfirmPassword('');
        setCaptchaInput('');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminGoogleClick = async () => {
    setLoginError('');
    setLoginSuccess('');
    setLoginBusy(true);
    try {
      const res = await onAdminGoogleLogin();
      if (!res.ok) {
        const msg = res.error || 'Google Admin login failed.';
        setLoginError(msg);
        if (isVerifiedAdmin) {
          showNotice(false, msg);
        }
      } else if (isVerifiedAdmin) {
        showNotice(true, `Google Cloud Sync connected (${res.email || 'Admin'}). All Firestore user IDs loaded.`);
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccess('');
    if (!resetIdentifier.trim()) {
      setLoginError(
        lang === 'bn'
          ? 'অনুগ্রহ করে অনুমোদিত অ্যাডমিন ইমেইল বা ইউজারনেম দিন।'
          : 'Please enter your authorized Admin Email or Username.'
      );
      return;
    }
    setLoginBusy(true);
    try {
      const res = await onAdminForgotPassword(resetIdentifier.trim());
      if (!res.ok) {
        setLoginError(res.error || 'Could not send password reset email.');
      } else {
        setLoginSuccess(
          res.message || 'Password reset link sent to your authorized Admin email.'
        );
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    setLoginError('');
    setLoginSuccess('');
    setLoginBusy(true);
    try {
      const res = await onAdminRefreshVerification();
      if (!res.ok) {
        setLoginError(res.error || 'Verification not confirmed yet.');
      } else {
        setLoginMode('login');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setLoginError('');
    setLoginSuccess('');
    setLoginBusy(true);
    try {
      const res = await onAdminResendVerification();
      if (!res.ok) {
        setLoginError(res.error || 'Could not resend verification email.');
      } else {
        setLoginSuccess(res.message || 'Verification email sent.');
      }
    } finally {
      setLoginBusy(false);
    }
  };

  // Auth Gate / Admin Verification Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#021213] bg-[radial-gradient(ellipse_at_top_left,_#083b3a_0%,_#031819_50%,_#010a0b_100%)] text-white flex flex-col items-center justify-center p-6">
        <Loader2 className="w-9 h-9 animate-spin text-[#14d8b4] mb-3" />
        <p className="text-sm font-semibold text-teal-100/85">
          {lang === 'bn'
            ? 'অ্যাডমিন সেশন যাচাই করা হচ্ছে...'
            : 'Verifying Admin Database Permissions...'}
        </p>
      </div>
    );
  }

  if (!isVerifiedAdmin) {
    const isBn = lang === 'bn';
    const wa = siteConfig.whatsappNumber.replace(/[^0-9]/g, '');
    const waHref = wa ? `https://wa.me/${wa.startsWith('0') ? '88' + wa : wa}` : '#';
    const denied = Boolean(firebaseUser && !isVerifiedAdmin && loginMode !== 'verify');

    return (
      <div className="relative min-h-screen overflow-hidden bg-[#021213] bg-[radial-gradient(ellipse_at_top_left,_#083b3a_0%,_#031819_48%,_#010a0b_100%)] text-white flex flex-col items-center justify-center px-4 py-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#0c8c84]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-0 h-80 w-80 rounded-full bg-[#10d9b4]/10 blur-3xl"
        />

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-[440px] space-y-4"
        >
          {/* Main Login Card matching Screenshot 1 */}
          <div className="relative w-full rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#071a1c]/95 via-[#051416]/96 to-[#040f11]/98 shadow-[0_28px_80px_-18px_rgba(0,0,0,0.9)] overflow-hidden">
            <div className="p-7 sm:p-8">
              {/* Top Brand & AGENT PORTAL header bar matching Screenshot 1 */}
              <div className="flex items-center justify-between gap-3 pb-5 mb-6 border-b border-white/[0.08]">
                <BrandLogo
                  size="md"
                  siteName={siteConfig.siteName}
                  logoUrl={siteConfig.logoUrl}
                />
                <span className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-300/80 whitespace-nowrap">
                  AGENT PORTAL
                </span>
              </div>

              <AnimatePresence mode="wait">
                {denied && (
                  <motion.div
                    key="denied-banner"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mb-5 rounded-xl border border-rose-500/35 bg-rose-950/50 p-3.5 text-xs text-rose-100 space-y-2"
                  >
                    <p className="font-bold text-rose-200">
                      {isBn
                        ? `অ্যাকাউন্ট (${firebaseUser?.email || 'User'}) অ্যাডমিন হিসেবে অনুমোদিত নয়।`
                        : `Access Denied: ${firebaseUser?.email || 'This account'} does not have Admin privileges.`}
                    </p>
                    <p className="text-rose-200/80 leading-relaxed">
                      {isBn
                        ? 'সাধারণ ইউজার অ্যাকাউন্ট থেকে অ্যাডমিন ড্যাশবোর্ডে প্রবেশ করা যাবে না।'
                        : 'Regular user accounts cannot access the Admin Dashboard. Sign out or sign in with an authorized Admin account.'}
                    </p>
                    <button
                      type="button"
                      onClick={onAdminLogout}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold transition-colors cursor-pointer"
                    >
                      {isBn ? 'সাইন আউট করুন' : 'Sign Out Current User'}
                    </button>
                  </motion.div>
                )}

                {loginMode === 'login' && (
                  <motion.div
                    key="login-mode"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.2 }}
                  >
                    {/* Header matching Screenshot 1 */}
                    <div className="mb-6">
                      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#14d8b4]">
                        WELCOME BACK
                      </p>
                      <h1 className="mt-1.5 text-[32px] leading-tight font-black tracking-tight text-white">
                        Agent Login
                      </h1>
                      <p className="mt-1 text-sm text-slate-300/80">
                        Enter your credentials to continue.
                      </p>
                    </div>

                    <form onSubmit={handleAdminCredentialSubmit} className="space-y-4">
                      {/* Username */}
                      <div>
                        <label
                          htmlFor="admin-username-input"
                          className="block text-xs font-bold text-white mb-2"
                        >
                          {isBn ? 'ইউজারনেম' : 'Username'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <CircleDot className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            id="admin-username-input"
                            type="text"
                            required
                            autoComplete="username"
                            value={adminIdentifier}
                            onChange={(e) => setAdminIdentifier(e.target.value)}
                            placeholder={isBn ? 'আপনার ইউজারনেম লিখুন' : 'Enter your username'}
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Password */}
                      <div>
                        <label
                          htmlFor="admin-password-input"
                          className="block text-xs font-bold text-white mb-2"
                        >
                          {isBn ? 'পাসওয়ার্ড' : 'Password'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] pl-3.5 pr-1.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <Sparkles className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            id="admin-password-input"
                            type={showAdminPass ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            placeholder={isBn ? 'পাসওয়ার্ড লিখুন' : 'Enter your password'}
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminPass((prev) => !prev)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300/80 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                            aria-label={showAdminPass ? 'Hide password' : 'Show password'}
                          >
                            {showAdminPass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Security Verification (2-Box Screenshot Layout) */}
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label
                            htmlFor="admin-captcha-input"
                            className="block text-xs font-bold text-white"
                          >
                            {isBn ? 'সিকিউরিটি ভেরিফিকেশন' : 'Security Verification'}
                          </label>
                          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                            4-DIGIT CODE
                          </span>
                        </div>

                        <div className="grid grid-cols-[1fr_142px] sm:grid-cols-[1fr_152px] gap-3">
                          {/* Left: Enter captcha input */}
                          <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                            <Command className="w-4 h-4 text-[#14d8b4] mr-2.5 shrink-0" />
                            <input
                              id="admin-captcha-input"
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              required
                              autoComplete="off"
                              value={captchaInput}
                              onChange={(e) =>
                                setCaptchaInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder={isBn ? 'ক্যাপচা লিখুন' : 'Enter captcha'}
                              className="w-full min-w-0 bg-transparent text-sm font-mono tabular-nums text-white placeholder:font-sans placeholder:text-slate-400/75 focus:outline-none"
                            />
                          </div>

                          {/* Right: Combined 4-Digit CAPTCHA Image + Refresh Icon */}
                          <div className="h-12 rounded-xl border border-white/[0.12] bg-gradient-to-r from-[#071f21] to-[#0a2b2b] pl-2.5 pr-1.5 flex items-center justify-between">
                            <div className="flex-1 h-9 flex items-center justify-start overflow-hidden">
                              {captchaImage ? (
                                <img
                                  src={captchaImage}
                                  alt="4-digit security verification code"
                                  className="h-9 w-[96px] object-contain select-none"
                                />
                              ) : (
                                <Loader2 className="w-4 h-4 animate-spin text-[#14d8b4] ml-4" />
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => loadCaptcha(true)}
                              disabled={captchaLoading}
                              aria-label="Refresh CAPTCHA code"
                              title="Refresh CAPTCHA"
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#14d8b4] hover:bg-white/[0.06] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCw
                                className={`w-4 h-4 ${captchaLoading ? 'animate-spin' : ''}`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Error Message */}
                      <AnimatePresence>
                        {loginError && (
                          <motion.div
                            key={loginError}
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="rounded-xl border border-rose-500/35 bg-rose-950/55 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-start gap-2"
                          >
                            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <span>{loginError}</span>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Sign In to Dashboard Button */}
                      <div className="pt-1">
                        <button
                          type="submit"
                          disabled={loginBusy || captchaLoading}
                          className="w-full h-[52px] rounded-xl pl-5 pr-2.5 bg-[linear-gradient(90deg,#08a480_0%,#14e2b8_42%,#0c9a87_100%)] hover:brightness-110 active:scale-[0.99] disabled:opacity-70 text-white font-bold text-sm flex items-center justify-between shadow-[0_12px_32px_-8px_rgba(16,217,180,0.45)] transition cursor-pointer"
                        >
                          <span>
                            {loginBusy
                              ? isBn
                                ? 'যাচাই হচ্ছে...'
                                : 'Signing In...'
                              : isBn
                              ? 'ড্যাশবোর্ডে সাইন ইন করুন'
                              : 'Sign In to Dashboard'}
                          </span>
                          <span className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                            {loginBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4 text-white" />
                            )}
                          </span>
                        </button>
                      </div>
                    </form>

                    <div className="mt-4 pt-4 border-t border-white/[0.08] space-y-2.5">
                      <button
                        type="button"
                        disabled={loginBusy}
                        onClick={handleAdminGoogleClick}
                        className="w-full h-11 rounded-xl border border-[#14d8b4]/35 bg-[#072628] hover:bg-[#0b3538] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Globe className="w-4 h-4 text-[#14d8b4]" />
                        <span>
                          {isBn
                            ? 'Google অ্যাডমিন দিয়ে সাইন ইন (Cloud Sync)'
                            : 'Continue with Google (Admin Cloud Sync)'}
                        </span>
                      </button>
                      <p className="text-[11px] text-center text-slate-400">
                        {isBn
                          ? 'Google/Firebase ইউজার আইডি ও লাইভ ডাটাবেজ দেখতে Google অ্যাডমিন দিয়ে সাইন ইন করুন।'
                          : 'Sign in with Google Admin to sync & manage all Cloud/Google player IDs.'}
                      </p>
                    </div>

                    {setupRequired && (
                      <div className="mt-4 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setLoginError('');
                            setLoginSuccess('');
                            setLoginMode('setup');
                          }}
                          className="text-xs font-semibold text-[#14d8b4] hover:underline cursor-pointer"
                        >
                          {isBn
                            ? 'প্রথমবার অ্যাডমিন পাসওয়ার্ড সেট করতে এখানে ক্লিক করুন'
                            : 'First-time setup? Set your Super Admin password →'}
                        </button>
                      </div>
                    )}

                    {/* Secure Login Footer matching Screenshot 1 */}
                    <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.12] bg-white/[0.03] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 text-[#14d8b4]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">
                          {isBn ? 'সুরক্ষিত লগইন' : 'Secure Login'}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                          {isBn
                            ? 'আপনার তথ্য নিরাপদ অথেনটিকেশন সার্ভিসের মাধ্যমে যাচাই হয়।'
                            : 'Your credentials are transmitted through your configured authentication service.'}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {loginMode === 'setup' && (
                  <motion.div
                    key="setup-mode"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="mb-6">
                      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#14d8b4]">
                        FIRST-TIME SETUP
                      </p>
                      <h1 className="mt-1.5 text-[28px] leading-tight font-black tracking-tight text-white">
                        {isBn ? 'অ্যাডমিন পাসওয়ার্ড সেট' : 'Set Admin Password'}
                      </h1>
                      <p className="mt-1 text-xs text-slate-300/80 leading-relaxed">
                        {isBn
                          ? `সুপার অ্যাডমিন (${setupEmailHint || 'asadbdcom50@gmail.com'})-এর জন্য ইউজারনেম ও পাসওয়ার্ড সেট করুন।`
                          : `Create your Username & Password for Super Admin (${setupEmailHint || 'asadbdcom50@gmail.com'}).`}
                      </p>
                    </div>

                    <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
                      <div>
                        <label
                          htmlFor="admin-setup-username"
                          className="block text-xs font-bold text-white mb-2"
                        >
                          {isBn ? 'অ্যাডমিন ইউজারনেম' : 'Username'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <CircleDot className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            id="admin-setup-username"
                            type="text"
                            required
                            autoComplete="username"
                            value={adminIdentifier}
                            onChange={(e) => setAdminIdentifier(e.target.value)}
                            placeholder="AdminAgent"
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-setup-password"
                          className="block text-xs font-bold text-white mb-2"
                        >
                          {isBn ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)' : 'New Password (min 8 chars)'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] pl-3.5 pr-1.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <Sparkles className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            id="admin-setup-password"
                            type={showAdminPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={adminPassword}
                            onChange={(e) => setAdminPassword(e.target.value)}
                            placeholder={isBn ? 'নতুন পাসওয়ার্ড লিখুন' : 'Create strong password'}
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminPass((prev) => !prev)}
                            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300/80 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
                            aria-label={showAdminPass ? 'Hide password' : 'Show password'}
                          >
                            {showAdminPass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-setup-confirm"
                          className="block text-xs font-bold text-white mb-2"
                        >
                          {isBn ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <Lock className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            id="admin-setup-confirm"
                            type={showAdminPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete="new-password"
                            value={setupConfirmPassword}
                            onChange={(e) => setSetupConfirmPassword(e.target.value)}
                            placeholder={isBn ? 'পাসওয়ার্ড পুনরায় লিখুন' : 'Re-enter password'}
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label
                            htmlFor="admin-setup-captcha"
                            className="block text-xs font-bold text-white"
                          >
                            {isBn ? 'সিকিউরিটি ভেরিফিকেশন' : 'Security Verification'}
                          </label>
                          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                            4-DIGIT CODE
                          </span>
                        </div>
                        <div className="grid grid-cols-[1fr_142px] sm:grid-cols-[1fr_152px] gap-3">
                          <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 transition-colors focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                            <Command className="w-4 h-4 text-[#14d8b4] mr-2.5 shrink-0" />
                            <input
                              id="admin-setup-captcha"
                              type="text"
                              inputMode="numeric"
                              pattern="\d{4}"
                              maxLength={4}
                              required
                              autoComplete="off"
                              value={captchaInput}
                              onChange={(e) =>
                                setCaptchaInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder={isBn ? 'ক্যাপচা লিখুন' : 'Enter captcha'}
                              className="w-full min-w-0 bg-transparent text-sm font-mono tabular-nums text-white placeholder:font-sans placeholder:text-slate-400/75 focus:outline-none"
                            />
                          </div>
                          <div className="h-12 rounded-xl border border-white/[0.12] bg-gradient-to-r from-[#071f21] to-[#0a2b2b] pl-2.5 pr-1.5 flex items-center justify-between">
                            <div className="flex-1 h-9 flex items-center justify-start overflow-hidden">
                              {captchaImage ? (
                                <img
                                  src={captchaImage}
                                  alt="4-digit security verification code"
                                  className="h-9 w-[96px] object-contain select-none"
                                />
                              ) : (
                                <Loader2 className="w-4 h-4 animate-spin text-[#14d8b4] ml-4" />
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => loadCaptcha(true)}
                              disabled={captchaLoading}
                              aria-label="Refresh CAPTCHA code"
                              title="Refresh CAPTCHA"
                              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[#14d8b4] hover:bg-white/[0.06] transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCw
                                className={`w-4 h-4 ${captchaLoading ? 'animate-spin' : ''}`}
                              />
                            </button>
                          </div>
                        </div>
                      </div>

                      <AnimatePresence>
                        {loginError && (
                          <motion.div
                            key={loginError}
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="rounded-xl border border-rose-500/35 bg-rose-950/55 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-start gap-2"
                          >
                            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                            <span>{loginError}</span>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="pt-1">
                        <button
                          type="submit"
                          disabled={loginBusy || captchaLoading}
                          className="w-full h-[52px] rounded-xl pl-5 pr-2.5 bg-[linear-gradient(90deg,#08a480_0%,#14e2b8_42%,#0c9a87_100%)] hover:brightness-110 active:scale-[0.99] disabled:opacity-70 text-white font-bold text-sm flex items-center justify-between shadow-[0_12px_32px_-8px_rgba(16,217,180,0.45)] transition cursor-pointer"
                        >
                          <span>
                            {loginBusy
                              ? isBn
                                ? 'সংরক্ষণ হচ্ছে...'
                                : 'Saving & Signing In...'
                              : isBn
                              ? 'পাসওয়ার্ড সেট করে প্রবেশ করুন'
                              : 'Set Password & Sign In'}
                          </span>
                          <span className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                            {loginBusy ? (
                              <Loader2 className="w-4 h-4 animate-spin text-white" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4 text-white" />
                            )}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setLoginError('');
                          setLoginSuccess('');
                          setLoginMode('login');
                        }}
                        className="w-full text-center text-xs font-semibold text-[#14d8b4] hover:underline cursor-pointer pt-1"
                      >
                        ← {isBn ? 'ইতিমধ্যে সেট করা থাকলে সাইন ইন করুন' : 'Already set a password? Back to Sign In'}
                      </button>
                    </form>

                    <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.12] bg-white/[0.03] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 text-[#14d8b4]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white">
                          {isBn ? 'সুরক্ষিত সেটআপ' : 'Secure Setup'}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                          {isBn
                            ? 'পাসওয়ার্ড এনক্রিপ্টেড হ্যাশ হিসেবে সার্ভারে সংরক্ষিত হবে।'
                            : 'Your password is stored using salted cryptographic hashing on the backend.'}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {loginMode === 'forgot' && (
                  <motion.div
                    key="forgot-mode"
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="mb-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#14d8b4]">
                        ACCOUNT RECOVERY
                      </p>
                      <h1 className="mt-1.5 text-2xl font-black tracking-tight text-white">
                        {isBn ? 'পাসওয়ার্ড রিসেট / সেটআপ' : 'Reset / Set Password'}
                      </h1>
                      <p className="mt-1.5 text-xs text-slate-300/80 leading-relaxed">
                        {isBn
                          ? 'আপনার অনুমোদিত অ্যাডমিন ইমেইল অথবা ইউজারনেম দিন। রিসেট লিংক আপনার ইমেইলে পাঠানো হবে।'
                          : 'Enter your authorized Admin Email or Username to receive a password setup / reset link.'}
                      </p>
                    </div>

                    <form onSubmit={handleAdminForgotSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-white mb-2">
                          {isBn ? 'অ্যাডমিন ইমেইল বা ইউজারনেম' : 'Admin Email or Username'}
                        </label>
                        <div className="flex items-center h-12 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 focus-within:border-[#14d8b4]/70 focus-within:ring-2 focus-within:ring-[#14d8b4]/15">
                          <Mail className="w-4 h-4 text-[#14d8b4] mr-3 shrink-0" />
                          <input
                            type="text"
                            required
                            value={resetIdentifier}
                            onChange={(e) => setResetIdentifier(e.target.value)}
                            placeholder="asadbdcom50@gmail.com"
                            className="w-full bg-transparent text-sm text-white placeholder:text-slate-400/75 focus:outline-none"
                          />
                        </div>
                      </div>

                      {loginError && (
                        <div className="rounded-xl border border-rose-500/35 bg-rose-950/55 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-start gap-2">
                          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                          <span>{loginError}</span>
                        </div>
                      )}

                      {loginSuccess && (
                        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-medium text-emerald-200 flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{loginSuccess}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loginBusy}
                        className="w-full h-[52px] rounded-xl pl-5 pr-2.5 bg-[linear-gradient(90deg,#08a480_0%,#14e2b8_42%,#0c9a87_100%)] hover:brightness-110 disabled:opacity-70 text-white font-bold text-sm flex items-center justify-between transition cursor-pointer"
                      >
                        <span>
                          {loginBusy
                            ? isBn
                              ? 'পাঠানো হচ্ছে...'
                              : 'Sending Link...'
                            : isBn
                            ? 'পাসওয়ার্ড রিসেট লিংক পাঠান'
                            : 'Send Password Reset Link'}
                        </span>
                        <span className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                          {loginBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4 text-white" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLoginError('');
                          setLoginSuccess('');
                          setLoginMode('login');
                        }}
                        className="w-full text-center text-xs font-semibold text-[#14d8b4] hover:underline cursor-pointer pt-1"
                      >
                        ← {isBn ? 'অ্যাডমিন লগইনে ফিরে যান' : 'Back to Admin Login'}
                      </button>
                    </form>

                    <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.12] bg-white/[0.03] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 text-[#14d8b4]" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">
                          {isBn ? 'সুরক্ষিত লগইন' : 'Secure Login'}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                          Your credentials are transmitted through your configured authentication service.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}

                {loginMode === 'verify' && (
                  <motion.div
                    key="verify-mode"
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4"
                  >
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#14d8b4]">
                        FIRST-TIME ACTIVATION
                      </p>
                      <h1 className="mt-1.5 text-2xl font-black tracking-tight text-white">
                        {isBn ? 'ইমেইল যাচাইকরণ' : 'Verify Admin Email'}
                      </h1>
                    </div>

                    <div className="rounded-xl border border-white/[0.12] bg-white/[0.03] p-3.5 text-xs text-slate-200 flex items-start gap-2.5 leading-relaxed">
                      <Mail className="w-4 h-4 text-[#14d8b4] shrink-0 mt-0.5" />
                      <span>
                        {isBn
                          ? 'প্রথমবার অ্যাডমিন অ্যাক্টিভেশনের জন্য আপনার ইমেইলে পাঠানো ভেরিফিকেশন লিংকে ক্লিক করুন। এরপর নিচের বাটনে চাপ দিন।'
                          : 'For first-time Admin activation, click the verification link sent to your Admin email inbox, then press Continue below.'}
                      </span>
                    </div>

                    {loginError && (
                      <div className="rounded-xl border border-rose-500/35 bg-rose-950/55 px-3.5 py-2.5 text-xs font-medium text-rose-200 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>{loginError}</span>
                      </div>
                    )}
                    {loginSuccess && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/50 px-3.5 py-2.5 text-xs font-medium text-emerald-200 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{loginSuccess}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={loginBusy}
                      onClick={handleCheckVerification}
                      className="w-full h-[52px] rounded-xl pl-5 pr-2.5 bg-[linear-gradient(90deg,#08a480_0%,#14e2b8_42%,#0c9a87_100%)] hover:brightness-110 disabled:opacity-70 text-white font-bold text-sm flex items-center justify-between transition cursor-pointer"
                    >
                      <span>
                        {isBn ? 'ভেরিফাই সম্পন্ন — ড্যাশবোর্ডে যান' : "I've Verified — Continue"}
                      </span>
                      <span className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                        {loginBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin text-white" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4 text-white" />
                        )}
                      </span>
                    </button>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        disabled={loginBusy}
                        onClick={handleResendVerification}
                        className="font-semibold text-[#14d8b4] hover:underline cursor-pointer"
                      >
                        {isBn ? 'পুনরায় লিংক পাঠান' : 'Resend verification email'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onAdminLogout();
                          setLoginError('');
                          setLoginSuccess('');
                          setLoginMode('login');
                        }}
                        className="font-semibold text-slate-400 hover:text-white cursor-pointer"
                      >
                        {isBn ? 'লগইনে ফিরুন' : 'Back to Login'}
                      </button>
                    </div>

                    <div className="mt-4 pt-4 border-t border-white/[0.08] flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.12] bg-white/[0.03] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4 text-[#14d8b4]" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-white">
                          {isBn ? 'সুরক্ষিত লগইন' : 'Secure Login'}
                        </p>
                        <p className="text-[11px] text-slate-400 leading-snug mt-0.5">
                          Your credentials are transmitted through your configured authentication service.
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Subtle Bottom Utility Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
            <div className="flex items-center gap-3">
              <a
                href="/"
                className="hover:text-[#14d8b4] transition-colors cursor-pointer"
              >
                ← {isBn ? 'লাইভ সাইট' : 'Main Website'}
              </a>
              <button
                type="button"
                disabled={loginBusy}
                onClick={handleAdminGoogleClick}
                className="hover:text-[#14d8b4] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isBn ? 'Google অ্যাডমিন লগইন' : 'Google Admin Sign-In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginError('');
                  setLoginSuccess('');
                  setResetIdentifier(adminIdentifier);
                  setLoginMode('forgot');
                }}
                className="hover:text-[#14d8b4] transition-colors cursor-pointer"
              >
                {isBn ? 'পাসওয়ার্ড রিসেট' : 'Forgot Password?'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleLangChange('en')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    lang === 'en' ? 'text-[#14d8b4] font-bold' : 'hover:text-white'
                  }`}
                >
                  EN
                </button>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => handleLangChange('bn')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    lang === 'bn' ? 'text-[#14d8b4] font-bold' : 'hover:text-white'
                  }`}
                >
                  বাংলা
                </button>
              </div>
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#14d8b4] transition-colors"
              >
                Support
              </a>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const actor = {
    uid: firebaseUser?.uid || agent.uid || 'super_admin',
    email: firebaseUser?.email || agent.email || 'asadbdcom50@gmail.com',
  };

  const handleTxDecision = async (txId: string, decision: 'Completed' | 'Rejected') => {
    setBusyId(txId);
    try {
      const res =
        txId.startsWith('tx_') && onProcessBackendTx
          ? await onProcessBackendTx(txId, decision, 'Processed by Admin')
          : await adminProcessTransaction(actor, txId, decision);
      if (!res.ok) {
        showNotice(false, res.error || 'Failed to process transaction.');
      } else {
        showNotice(
          true,
          `Transaction ${decision === 'Completed' ? 'Approved' : 'Rejected'} & synced live.`
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSettleBet = async (betId: string, outcome: 'Won' | 'Lost') => {
    setBusyId(betId);
    try {
      const res = await adminSettleBet(actor, betId, outcome);
      if (!res.ok) {
        showNotice(false, res.error || 'Failed to settle bet.');
      } else {
        showNotice(true, `Bet settled as ${outcome} & synced live.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleInvestmentAction = async (
    invId: string,
    action: 'Approve' | 'Reject' | 'CreditROI' | 'Complete'
  ) => {
    setBusyId(invId);
    try {
      const res = await adminProcessInvestment(actor, invId, action);
      if (!res.ok) {
        showNotice(false, res.error || 'Failed to process investment.');
      } else {
        showNotice(true, `Investment ${action} completed & synced.`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const openProviderConfigModal = (p: GameProviderConfig) => {
    setEditingProvider(p);
    setPrvEnv(p.environment);
    setPrvWalletMode(p.walletMode);
    setPrvApiBaseUrl(p.apiBaseUrl);
    setPrvOperatorId(p.operatorId || '');
    setPrvCurrency(p.currency || 'BDT');
    setPrvLicenseAuth(p.licenseAuthority || '');
    setPrvRestricted(p.restrictedCountries || '');
    setPrvLicenseVerified(p.commercialLicenseVerified);
    setPrvJurisdictionApproved(p.jurisdictionApproved);
    setPrvApiApproved(p.officialApiApproved);
    setPrvEnabled(p.enabled);
    setModal('providerForm');
  };

  const handleTestProvider = async (p: GameProviderConfig) => {
    setTestingProviderId(p.id);
    try {
      const res = await testProviderApiConnection(actor, p);
      showNotice(res.ok, `${p.name}: ${res.status} — ${res.message}`);
      void loadBackendEnvStatus();
    } finally {
      setTestingProviderId(null);
    }
  };

  const openNewProductModal = () => {
    setEditingProductId(null);
    setPrdTitle('');
    setPrdZhTitle('');
    setPrdProvider('AG Open Platform');
    setPrdProviderId('ag-open-platform');
    setPrdGameCode('');
    setPrdAgGameId('');
    setPrdOfficialGameId('');
    setPrdCategory('Slot Games');
    setPrdPrice('50');
    setPrdDesc('');
    setPrdImgUrl('');
    setPrdBadge('HOT');
    setPrdRtp('96.5%');
    setPrdFeatured(false);
    setPrdIsLive(false);
    setPrdLaunchMode('Official API');
    setPrdActive(true);
    setModal('productForm');
  };

  const openEditProductModal = (p: GameItem) => {
    setEditingProductId(p.id);
    setPrdTitle(p.title);
    setPrdZhTitle(p.zhTitle || '');
    setPrdProvider(p.provider);
    setPrdProviderId(p.providerId || 'ag-open-platform');
    setPrdGameCode(p.gameCode || '');
    setPrdAgGameId(p.agGameId || p.gameCode || '');
    setPrdOfficialGameId(p.officialGameId || '');
    setPrdCategory(p.category);
    setPrdPrice(String(p.price ?? 50));
    setPrdDesc(p.description || '');
    setPrdImgUrl(p.imageUrl || '');
    setPrdBadge(p.badge || '');
    setPrdRtp(p.rtp || '97.0%');
    setPrdFeatured(Boolean(p.featured));
    setPrdIsLive(Boolean(p.isLive));
    setPrdLaunchMode(p.launchMode || 'Official API');
    setPrdActive(p.active !== false);
    setModal('productForm');
  };

  const openNewNoticeModal = () => {
    setEditingNoticeId(null);
    setNtcTitle('');
    setNtcMessage('');
    setNtcMessageBn('');
    setNtcLevel('info');
    setNtcActive(true);
    setModal('noticeForm');
  };

  const openEditNoticeModal = (n: NoticeItem) => {
    setEditingNoticeId(n.id);
    setNtcTitle(n.title);
    setNtcMessage(n.message);
    setNtcMessageBn(n.messageBn || '');
    setNtcLevel(n.level);
    setNtcActive(n.active);
    setModal('noticeForm');
  };

  const openNewPlanModal = () => {
    setEditingPlanId(null);
    setPlnName('');
    setPlnDesc('');
    setPlnMin('500');
    setPlnMax('50000');
    setPlnRoi('3.5');
    setPlnDays('15');
    setPlnImgUrl('');
    setPlnActive(true);
    setModal('planForm');
  };

  const openEditPlanModal = (plan: InvestmentPlan) => {
    setEditingPlanId(plan.id);
    setPlnName(plan.name);
    setPlnDesc(plan.description || '');
    setPlnMin(String(plan.minAmount));
    setPlnMax(String(plan.maxAmount));
    setPlnRoi(String(plan.dailyReturnPct));
    setPlnDays(String(plan.durationDays));
    setPlnImgUrl(plan.imageUrl || '');
    setPlnActive(plan.active);
    setModal('planForm');
  };

  const openNewBannerModal = () => {
    setEditingBannerId(null);
    setNbanTitle('');
    setNbanSub('');
    setNbanCat('Sports');
    setNbanTheme('emerald');
    setNbanUrl('');
    setModal('bannerForm');
  };

  const openEditBannerModal = (b: PromoBanner) => {
    setEditingBannerId(b.id);
    setNbanTitle(b.headline);
    setNbanSub(b.subline);
    setNbanCat(b.category || 'Promotional');
    setNbanTheme(b.theme || 'emerald');
    setNbanUrl(b.imageUrl || '');
    setModal('bannerForm');
  };

  const t = I18N[lang];
  const site = siteConfig.siteName || 'AMK40';
  const half = Math.max(2, Math.ceil(site.length / 2));

  const navItems: { id: AdminSection; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'providers', label: `${t.providers} (${gameProviders.filter((p) => p.enabled).length}/${gameProviders.length})`, icon: <Plug className="w-4 h-4" /> },
    { id: 'categories', label: `${t.categories} (${gameCategories.filter((c) => c.enabled).length}/${gameCategories.length})`, icon: <Layers className="w-4 h-4" /> },
    { id: 'products', label: `${t.products} (${products.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'apilogs', label: `${t.apilogs} (${apiErrorLogs.length})`, icon: <Server className="w-4 h-4" /> },
    { id: 'integrationpackage', label: t.integrationpackage, icon: <BookOpen className="w-4 h-4" /> },
    { id: 'plans', label: `${t.plans} (${pendingInvestments.length})`, icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'notices', label: `${t.notices} (${notices.length})`, icon: <Bell className="w-4 h-4" /> },
    { id: 'banner', label: t.banner, icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'deposithistory', label: `${t.deposithistory} (${pendingDeposits.length})`, icon: <Wallet className="w-4 h-4" /> },
    { id: 'withdrawhistory', label: `${t.withdrawhistory} (${pendingWithdraws.length})`, icon: <Wallet className="w-4 h-4" /> },
    { id: 'banking', label: t.banking, icon: <CreditCard className="w-4 h-4" /> },
    { id: 'downline', label: `${t.downline} (${users.length})`, icon: <Users className="w-4 h-4" /> },
    { id: 'betlist', label: `${t.betlist} (${bets.length + gameSessions.length})`, icon: <Activity className="w-4 h-4" /> },
    { id: 'betlistlive', label: t.betlistlive, icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'risk', label: t.risk, icon: <ShieldAlert className="w-4 h-4" /> },
    { id: 'report', label: t.report, icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'addbanks', label: t.addbanks, icon: <Landmark className="w-4 h-4" /> },
    { id: 'autodeposit', label: t.autodeposit, icon: <Smartphone className="w-4 h-4" /> },
    { id: 'support', label: t.support, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'adminsetting', label: t.adminsetting, icon: <Settings className="w-4 h-4" /> },
    { id: 'auditlogs', label: `${t.auditlogs} (${auditLogs.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'myaccount', label: t.myaccount, icon: <UserCheck className="w-4 h-4" /> },
  ];

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-[#012b23] text-white w-64 select-none">
      <div className="px-5 py-4 border-b border-emerald-900/80 flex items-center justify-between">
        <div className="text-xl font-extrabold tracking-tight flex items-center gap-2">
          {isSafeHttpUrl(siteConfig.logoUrl) && (
            <img
              src={isSafeHttpUrl(siteConfig.logoUrl)}
              alt={site}
              className="w-7 h-7 rounded object-cover"
            />
          )}
          <div>
            <span>{site.slice(0, half)}</span>
            <span className="text-[#00d094]">{site.slice(half)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenu(false)}
          className="lg:hidden text-emerald-200 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSectionChange(item.id)}
            className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
              section === item.id
                ? 'bg-[#00a878] text-white font-semibold'
                : 'text-emerald-100/85 hover:bg-white/10'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
        <div className="pt-3 mt-3 border-t border-emerald-900/80">
          <button
            type="button"
            onClick={onAdminLogout}
            className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-rose-200 hover:bg-rose-500/20 flex items-center gap-2.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </nav>
    </div>
  );

  const renderSection = () => {
    if (section === 'dashboard') {
      const pendingAll = transactions.filter((tx) => tx.status === 'Pending').slice(0, 6);
      const activeBets = bets.filter((b) => b.status === 'Active').slice(0, 6);
      const totalExposure = users.reduce((sum, u) => sum + u.exposure, 0);
      const netPl = analytics.houseWin - analytics.houseLoss;
      const refUrl = `${window.location.origin}/?ref=${agent.referralCode}`;

      return (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <button
              type="button"
              onClick={() => handleSectionChange('downline')}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 cursor-pointer"
            >
              <p className="text-xs text-slate-500 font-medium">Total Players</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {users.length}
              </p>
              <p className="text-[11px] text-emerald-700 mt-1">
                {users.filter((u) => u.status === 'Active').length} Active
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleSectionChange('deposithistory')}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 cursor-pointer"
            >
              <p className="text-xs text-slate-500 font-medium">Pending Deposits</p>
              <p className="font-mono text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {pendingDeposits.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">View All</p>
            </button>

            <button
              type="button"
              onClick={() => handleSectionChange('withdrawhistory')}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-amber-300 cursor-pointer"
            >
              <p className="text-xs text-slate-500 font-medium">Pending Withdrawals</p>
              <p className="font-mono text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                {pendingWithdraws.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">View All</p>
            </button>

            <button
              type="button"
              onClick={() => handleSectionChange('products')}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 cursor-pointer"
            >
              <p className="text-xs text-slate-500 font-medium">Active Products</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {products.filter((p) => p.active).length} / {products.length}
              </p>
              <p className="text-[11px] text-emerald-700 mt-1">Live Catalog</p>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500 font-medium">House Settled P/L</p>
              <p
                className={`font-mono text-xl font-bold mt-1 tabular-nums ${
                  netPl >= 0 ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {netPl >= 0 ? '+' : ''}
                {Math.round(netPl)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">Exposure ৳{Math.round(totalExposure)}</p>
            </div>

            <button
              type="button"
              onClick={() => handleSectionChange('plans')}
              className="text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 cursor-pointer"
            >
              <p className="text-xs text-slate-500 font-medium">Pending Investments</p>
              <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {pendingInvestments.length}
              </p>
              <p className="text-[11px] text-emerald-700 mt-1">
                {investmentPlans.filter((p) => p.active).length} Active Plans
              </p>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold">Sports &amp; Casino Analytics</h2>
            </div>
            <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
              <DonutChart
                title="Live Match Profit"
                centerLabel="Active Stakes"
                pLabel="Active Stakes"
                pVal={analytics.liveStake}
                sLabel="Potential Liability"
                sVal={analytics.liveLiab}
              />
              <DonutChart
                title="Bookie Match Profit"
                centerLabel="House Profit"
                pLabel="House Settled Profit"
                pVal={analytics.houseWin}
                sLabel="House Payouts"
                sVal={analytics.houseLoss}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900">Pending Wallet Requests</h3>
                <button
                  type="button"
                  onClick={() => handleSectionChange('deposithistory')}
                  className="text-xs font-semibold text-emerald-700 flex items-center gap-1 cursor-pointer"
                >
                  View All <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {pendingAll.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">No pending requests.</p>
                ) : (
                  pendingAll.map((tx) => (
                    <div
                      key={tx.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`font-semibold capitalize ${
                              tx.type === 'deposit' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {tx.type}
                          </span>{' '}
                          · <span className="font-semibold text-slate-900">{tx.username}</span> ·{' '}
                          <span>{tx.bank}</span>
                          {(tx.channelType ||
                            (tx.accountType || '').toLowerCase().includes('agent') ||
                            (tx.accountType || '').toLowerCase().includes('personal')) && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                              {tx.channelType ||
                                ((tx.accountType || '').toLowerCase().includes('agent')
                                  ? 'Agent'
                                  : 'Personal')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          TrxID: {tx.trxId} · {tx.senderNumber}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <span className="font-mono font-bold text-slate-900">
                          BDT {tx.amount.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === tx.id}
                          onClick={() => handleTxDecision(tx.id, 'Completed')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === tx.id}
                          onClick={() => handleTxDecision(tx.id, 'Rejected')}
                          className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900">Live Open Bets</h3>
                <button
                  type="button"
                  onClick={() => handleSectionChange('betlistlive')}
                  className="text-xs font-semibold text-emerald-700 flex items-center gap-1 cursor-pointer"
                >
                  View All <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {activeBets.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">No active open bets.</p>
                ) : (
                  activeBets.map((b) => (
                    <div
                      key={b.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div>
                          <span className="font-semibold text-slate-900">{b.username}</span> ·{' '}
                          <span className="text-emerald-700 font-medium">{b.selection}</span> ·{' '}
                          <span className="font-mono">
                            {b.betType} @ {b.odds.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {b.sport} · {b.eventName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <span className="font-mono font-bold text-slate-900">
                          BDT {b.stake.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleSettleBet(b.id, 'Won')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Win
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleSettleBet(b.id, 'Lost')}
                          className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Loss
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Agent Referral Link ·{' '}
                <span className="font-mono text-emerald-700">{agent.referralCode}</span>
              </p>
              <p className="font-mono text-xs text-slate-500 break-all mt-0.5">{refUrl}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(refUrl);
                showNotice(true, 'Referral link copied!');
              }}
              className="px-3.5 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Link
            </button>
          </div>
        </div>
      );
    }

    if (section === 'providers') {
      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Plug className="w-4 h-4 text-emerald-700" />
                <span>Official Licensed Game Providers ({gameProviders.length})</span>
              </h2>
              <p className="text-xs text-slate-600">
                API Keys &amp; Secrets are stored strictly in backend environment variables
                (never in Firestore or browser code). Real-money launches remain blocked until
                secrets, commercial B2B license, and official API approval are verified.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadBackendEnvStatus()}
                disabled={loadingEnvStatus}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingEnvStatus ? 'animate-spin' : ''}`} />
                <span>Sync Server Secrets</span>
              </button>
              <button
                type="button"
                onClick={() => handleSectionChange('integrationpackage')}
                className="px-3 py-1.5 rounded-lg bg-[#013b30] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Integration Package Docs</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {gameProviders.map((prov) => {
              const envStat = backendEnvStatus.find((s) => s.providerId === prov.id);
              const secretsReady = Boolean(envStat?.allSecretsConfigured);
              const compliant =
                prov.commercialLicenseVerified &&
                prov.jurisdictionApproved &&
                prov.officialApiApproved;

              return (
                <div
                  key={prov.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-black text-white"
                          style={{ backgroundColor: prov.accentColor || '#0f766e' }}
                        >
                          {prov.code}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">{prov.name}</h3>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                          {prov.environment} &middot; {prov.walletMode}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 mt-1 truncate max-w-md">
                        {prov.apiBaseUrl}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        const nextEnabled = !prov.enabled;
                        const envStatCurrent = backendEnvStatus.find((s) => s.providerId === prov.id);
                        const nextStatus: GameProviderConfig['connectionStatus'] = !nextEnabled
                          ? 'Disconnected'
                          : envStatCurrent?.allSecretsConfigured &&
                            prov.commercialLicenseVerified &&
                            prov.officialApiApproved &&
                            prov.connectionStatus === 'Connected'
                          ? 'Connected'
                          : 'Not Configured';
                        await adminUpsertGameProvider(actor, {
                          ...prov,
                          enabled: nextEnabled,
                          connectionStatus: nextStatus,
                          lastStatusMessage: nextEnabled
                            ? 'Enabled by Admin. Run Test API once server credentials & commercial agreement are active.'
                            : 'Disconnected (Disabled by Admin).',
                        });
                        showNotice(
                          true,
                          `${prov.name} ${nextEnabled ? 'Enabled' : 'Disabled'} (${nextStatus}).`
                        );
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer shrink-0 ${
                        prov.enabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {prov.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                      <span className="block text-slate-500">Backend Secrets</span>
                      <span
                        className={`font-bold ${
                          secretsReady ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {secretsReady ? 'Configured' : 'Not Configured'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                      <span className="block text-slate-500">Commercial Agreement</span>
                      <span
                        className={`font-bold ${
                          compliant ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {compliant ? 'Verified' : 'Required'}
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
                      <span className="block text-slate-500">Connection Status</span>
                      <span
                        className={`font-bold ${
                          prov.connectionStatus === 'Connected'
                            ? 'text-emerald-700'
                            : prov.connectionStatus === 'Disconnected'
                            ? 'text-red-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {prov.connectionStatus}
                      </span>
                    </div>
                  </div>

                  {envStat && (
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                      {envStat.envKeys.map((ek) => (
                        <span
                          key={ek.name}
                          className={`px-2 py-0.5 rounded border ${
                            ek.configured
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {ek.name}: {ek.configured ? 'SET' : 'UNSET'}
                        </span>
                      ))}
                    </div>
                  )}

                  {prov.lastStatusMessage && (
                    <p className="text-[11px] text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                      {prov.lastStatusMessage}
                      {prov.lastLatencyMs ? ` (${prov.lastLatencyMs}ms)` : ''}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <span className="text-[10px] text-slate-500">
                      {prov.licenseAuthority}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPackageProviderId(prov.id);
                          handleSectionChange('integrationpackage');
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Docs
                      </button>
                      <button
                        type="button"
                        onClick={() => openProviderConfigModal(prov)}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Config
                      </button>
                      <button
                        type="button"
                        disabled={testingProviderId === prov.id}
                        onClick={() => void handleTestProvider(prov)}
                        className="px-2.5 py-1 rounded bg-[#013b30] hover:bg-[#024d3f] disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {testingProviderId === prov.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Activity className="w-3 h-3" />
                        )}
                        <span>Test API</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (section === 'categories') {
      const sortedCats = gameCategories
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder);

      return (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Game Category Management ({sortedCats.length} Official Categories)
              </h2>
              <p className="text-xs text-slate-500">
                Enable, disable, or reorder categories displayed on the User Lobby &amp; Side Drawer.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] text-white font-semibold">
                    <th className="px-3.5 py-2.5">Order</th>
                    <th className="px-3.5 py-2.5">Category Name</th>
                    <th className="px-3.5 py-2.5">Slug</th>
                    <th className="px-3.5 py-2.5">Description</th>
                    <th className="px-3.5 py-2.5">Games</th>
                    <th className="px-3.5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedCats.map((cat) => {
                    const count = products.filter((p) => p.category === cat.name).length;
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-slate-700">
                          #{cat.sortOrder}
                        </td>
                        <td className="px-3.5 py-2.5 font-bold text-slate-900">{cat.name}</td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-500">{cat.slug}</td>
                        <td className="px-3.5 py-2.5 text-slate-600 max-w-sm">{cat.description}</td>
                        <td className="px-3.5 py-2.5 font-mono font-semibold">{count}</td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpsertGameCategory(actor, {
                                ...cat,
                                enabled: !cat.enabled,
                              });
                              showNotice(
                                true,
                                `${cat.name} ${!cat.enabled ? 'Enabled' : 'Disabled'} on User Lobby.`
                              );
                            }}
                            className={`px-3 py-1 rounded text-[11px] font-bold cursor-pointer ${
                              cat.enabled
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {cat.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'apilogs') {
      return (
        <div className="space-y-5">
          {/* Provider Integration Status Matrix */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-4 py-3 text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Server className="w-4 h-4" />
                <span>Provider API Integration Status ({gameProviders.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => void loadBackendEnvStatus()}
                className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-[11px] font-semibold cursor-pointer"
              >
                Refresh Server Status
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2">Provider</th>
                    <th className="px-3.5 py-2">Env</th>
                    <th className="px-3.5 py-2">Server Secrets</th>
                    <th className="px-3.5 py-2">License</th>
                    <th className="px-3.5 py-2">Connection</th>
                    <th className="px-3.5 py-2">Last Checked</th>
                    <th className="px-3.5 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {gameProviders.map((prov) => {
                    const envStat = backendEnvStatus.find((s) => s.providerId === prov.id);
                    return (
                      <tr key={prov.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 font-bold text-slate-900">{prov.name}</td>
                        <td className="px-3.5 py-2">{prov.environment}</td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              envStat?.allSecretsConfigured
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {envStat?.allSecretsConfigured ? 'Configured' : 'Not Configured'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              prov.commercialLicenseVerified && prov.officialApiApproved
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {prov.commercialLicenseVerified && prov.officialApiApproved
                              ? 'Approved'
                              : 'Pending'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              prov.connectionStatus === 'Connected'
                                ? 'bg-emerald-100 text-emerald-800'
                                : prov.connectionStatus === 'Disconnected'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {prov.connectionStatus}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500">
                          {prov.lastTestedAt ? new Date(prov.lastTestedAt).toLocaleString() : 'Never'}
                        </td>
                        <td className="px-3.5 py-2 text-right">
                          <button
                            type="button"
                            disabled={testingProviderId === prov.id}
                            onClick={() => void handleTestProvider(prov)}
                            className="px-2.5 py-1 rounded bg-[#013b30] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {testingProviderId === prov.id ? 'Testing...' : 'Test'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* API Error Logs */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-slate-900 px-4 py-3 text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>API Error Logs ({apiErrorLogs.length})</span>
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2">Time</th>
                    <th className="px-3.5 py-2">Provider</th>
                    <th className="px-3.5 py-2">Code / HTTP</th>
                    <th className="px-3.5 py-2">Endpoint</th>
                    <th className="px-3.5 py-2">Error Message</th>
                    <th className="px-3.5 py-2 text-right">Clear</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {apiErrorLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No API error logs recorded yet. Run Test API on any provider to inspect live diagnostics.
                      </td>
                    </tr>
                  ) : (
                    apiErrorLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {log.createdAt}
                        </td>
                        <td className="px-3.5 py-2 font-bold text-slate-900">{log.providerName}</td>
                        <td className="px-3.5 py-2 font-mono text-red-700 font-semibold">
                          {log.errorCode} ({log.httpStatus})
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                          {log.endpoint}
                        </td>
                        <td className="px-3.5 py-2 text-slate-700 max-w-sm">{log.message}</td>
                        <td className="px-3.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await adminDeleteApiErrorLog(log.id);
                              showNotice(true, 'API error log removed.');
                            }}
                            className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                            aria-label="Delete error log"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* User Game Launch Sessions History */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-4 py-3 text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                User Game Launch &amp; Session History ({gameSessions.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2">Time</th>
                    <th className="px-3.5 py-2">Player</th>
                    <th className="px-3.5 py-2">Game</th>
                    <th className="px-3.5 py-2">Provider</th>
                    <th className="px-3.5 py-2">Status</th>
                    <th className="px-3.5 py-2">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {gameSessions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No Official API game launch attempts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    gameSessions.slice(0, 50).map((gs) => (
                      <tr key={gs.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {gs.createdAt}
                        </td>
                        <td className="px-3.5 py-2 font-bold text-slate-900">{gs.username}</td>
                        <td className="px-3.5 py-2 font-semibold">{gs.gameTitle}</td>
                        <td className="px-3.5 py-2">{gs.providerName}</td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              gs.launchStatus === 'Authorized'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {gs.launchStatus}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 text-slate-600 max-w-md">{gs.reason}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Backend AG V5 API & Callback Traffic */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-4 py-3 text-white flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Backend AG V5 API &amp; Callback Traffic ({backendAgLogs.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-3.5 py-2">Time</th>
                    <th className="px-3.5 py-2">Direction</th>
                    <th className="px-3.5 py-2">Endpoint</th>
                    <th className="px-3.5 py-2">Trace ID</th>
                    <th className="px-3.5 py-2">HTTP / AG Code</th>
                    <th className="px-3.5 py-2 text-right">Latency</th>
                    <th className="px-3.5 py-2">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {backendAgLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500">
                        No AG V5 outbound or wallet callback traffic recorded yet.
                      </td>
                    </tr>
                  ) : (
                    backendAgLogs.slice(0, 50).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {log.createdAt}
                        </td>
                        <td className="px-3.5 py-2 font-semibold text-slate-900">
                          {log.direction}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-700">
                          {log.endpoint}
                        </td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500 max-w-[140px] truncate">
                          {log.reqTraceId || '-'}
                        </td>
                        <td className="px-3.5 py-2 font-mono font-semibold">
                          <span
                            className={
                              log.code === 'C10000' && log.httpStatus < 400
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }
                          >
                            {log.code} ({log.httpStatus})
                          </span>
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono text-slate-600">
                          {log.latencyMs}ms
                        </td>
                        <td className="px-3.5 py-2 text-slate-700 max-w-md">{log.message}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'integrationpackage') {
      const selectedProv =
        gameProviders.find((p) => p.id === selectedPackageProviderId) ||
        INITIAL_GAME_PROVIDERS[0];
      const pkg = PROVIDER_INTEGRATION_PACKAGES[selectedProv.id];
      const envStat = backendEnvStatus.find((s) => s.providerId === selectedProv.id);

      return (
        <div className="space-y-5">
          <div className="rounded-xl border border-emerald-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-emerald-700" />
              <span>Full Gaming Integration Package &amp; Seamless Wallet Architecture</span>
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Official AG Game Open Platform V5.0.0 follows a server-authoritative Single Wallet
              architecture: Player Auth (Backend Session or Firebase JWT) &rarr; Backend{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">
                /api/ag/launch
              </code>{' '}
              (verifies <code className="font-mono">AG_API_BASE_URL</code>,{' '}
              <code className="font-mono">AG_MERCHANT_CODE</code>,{' '}
              <code className="font-mono">AG_SECRET_KEY</code>, signs HMAC-SHA256) &rarr; AG Game
              Session &rarr; Inbound Single Wallet callbacks{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/wallet/balance</code>
              ,{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/player/info</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/wallet/bet</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/wallet/win</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/wallet/cancel</code>,
              and <code className="px-1.5 py-0.5 rounded bg-slate-100 font-mono">/exitGame</code>{' '}
              (verified via <code className="font-mono">timingSafeEqual</code>).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs pt-1">
              {[
                { step: '1. Commercial License', desc: 'Complete KYB & sign B2B agreement per studio or certified aggregator.' },
                { step: '2. Server Secrets', desc: 'Store Operator ID, API Key & Secret inside backend .env / Secrets only.' },
                { step: '3. Seamless Wallet', desc: 'Verify HMAC signature & process atomic debit/credit/rollback callbacks.' },
                { step: '4. UAT & Go-Live', desc: 'Run Sandbox Test API, verify compliance flags, then switch to Production.' },
              ].map((s) => (
                <div key={s.step} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                  <p className="font-bold text-slate-900">{s.step}</p>
                  <p className="text-[11px] text-slate-600 mt-1">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {gameProviders.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPackageProviderId(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                  selectedProv.id === p.id
                    ? 'bg-[#013b30] text-white border-[#013b30]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          {pkg && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {selectedProv.name} — Integration Package Specification
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{pkg.officialDocsUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => openProviderConfigModal(selectedProv)}
                  className="px-3 py-1.5 rounded-lg bg-[#013b30] text-white text-xs font-semibold cursor-pointer"
                >
                  Configure {selectedProv.name}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                  <h4 className="font-bold text-slate-900">1. Integration Requirements</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {pkg.integrationRequirements.map((req) => (
                      <li key={req}>{req}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                  <h4 className="font-bold text-slate-900">2. API Access Checklist</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {pkg.apiAccessChecklist.map((chk) => (
                      <li key={chk}>{chk}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <h4 className="font-bold text-slate-900">3. Commercial License</h4>
                  <p className="text-slate-600 leading-relaxed">{pkg.commercialLicenseInfo}</p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <h4 className="font-bold text-slate-900">4. Technical Support Channel</h4>
                  <p className="text-slate-600 leading-relaxed">{pkg.technicalSupportChannel}</p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <h4 className="font-bold text-slate-900">5. Game Launch API Spec</h4>
                  <p className="font-mono text-[11px] text-slate-700 leading-relaxed">
                    {pkg.gameLaunchSpec}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <h4 className="font-bold text-slate-900">6. Seamless Wallet Integration</h4>
                  <p className="text-slate-600 leading-relaxed">{pkg.walletIntegrationSpec}</p>
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 text-slate-100 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-emerald-300">Required Backend Secrets (.env): </span>
                  <span className="font-mono">{pkg.envKeyNames.join(', ')}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    envStat?.allSecretsConfigured
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {envStat?.allSecretsConfigured ? 'Configured on Server' : 'Awaiting Backend Keys'}
                </span>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (section === 'products') {
      const allCategoryFilterOptions = ['All', ...OFFICIAL_CATEGORIES, 'Hot Games', 'Slot', 'Casino', 'Cricket', 'Crash', 'Table', 'Fishing'];
      const filtered = products.filter((p) => {
        if (productCatFilter !== 'All' && p.category !== productCatFilter) return false;
        if (
          productSearch.trim() &&
          !p.title.toLowerCase().includes(productSearch.toLowerCase()) &&
          !p.provider.toLowerCase().includes(productSearch.toLowerCase()) &&
          !(p.gameCode || '').toLowerCase().includes(productSearch.toLowerCase())
        ) {
          return false;
        }
        return true;
      });

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search game, provider, gameCode..."
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
              <select
                value={productCatFilter}
                onChange={(e) => setProductCatFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                {allCategoryFilterOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={openNewProductModal}
              className="px-4 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Game / Product
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] text-white font-semibold">
                    <th className="px-3.5 py-2.5">Preview</th>
                    <th className="px-3.5 py-2.5">Game &amp; Provider</th>
                    <th className="px-3.5 py-2.5">Category</th>
                    <th className="px-3.5 py-2.5">Mode / Flags</th>
                    <th className="px-3.5 py-2.5 text-right">Min Stake</th>
                    <th className="px-3.5 py-2.5">Status</th>
                    <th className="px-3.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No games found.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((p) => {
                      const safeImg = isSafeHttpUrl(p.imageUrl);
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5">
                            {safeImg ? (
                              <img
                                src={safeImg}
                                alt={p.title}
                                className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                              />
                            ) : (
                              <div
                                className="w-12 h-12 rounded-lg flex items-center justify-center text-[10px] font-bold text-white"
                                style={{
                                  background: `linear-gradient(135deg, ${p.accentFrom}, ${p.accentTo})`,
                                }}
                              >
                                {p.provider.slice(0, 4)}
                              </div>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="font-bold text-slate-900">{p.title}</div>
                            <div className="text-[11px] text-slate-500">
                              {p.provider} {p.gameCode ? `· Code: ${p.gameCode}` : ''} {p.rtp ? `· RTP ${p.rtp}` : ''}
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold">{p.category}</td>
                          <td className="px-3.5 py-2.5 space-x-1 whitespace-nowrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {p.launchMode || 'Platform Catalog'}
                            </span>
                            {p.featured && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Featured
                              </span>
                            )}
                            {p.isLive && (
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold">
                                Live
                              </span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-bold">
                            ৳{Number(p.price || 0).toFixed(0)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await adminUpsertProduct(actor, { ...p, active: !p.active }, false);
                                showNotice(
                                  true,
                                  `${p.title} ${!p.active ? 'Enabled' : 'Disabled'} on User Panel.`
                                );
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                p.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {p.active ? 'Active' : 'Disabled'}
                            </button>
                          </td>
                          <td className="px-3.5 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(p)}
                              className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminDeleteProduct(actor, p.id);
                                showNotice(true, `Game ${p.title} deleted.`);
                              }}
                              className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'plans') {
      return (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Investment Plans ({investmentPlans.length})
              </h2>
              <button
                type="button"
                onClick={openNewPlanModal}
                className="px-4 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Investment Plan
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#013b30] text-white font-semibold">
                      <th className="px-4 py-2.5">Plan Name</th>
                      <th className="px-4 py-2.5">Min - Max (BDT)</th>
                      <th className="px-4 py-2.5 text-right">Daily ROI</th>
                      <th className="px-4 py-2.5 text-right">Duration</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {investmentPlans.map((plan) => (
                      <tr key={plan.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <div className="font-bold text-slate-900">{plan.name}</div>
                          {plan.description && (
                            <div className="text-[11px] text-slate-500 max-w-xs truncate">
                              {plan.description}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          ৳{plan.minAmount.toLocaleString()} - ৳{plan.maxAmount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-700">
                          {plan.dailyReturnPct}%
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">{plan.durationDays}d</td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpsertInvestmentPlan(
                                actor,
                                { ...plan, active: !plan.active },
                                false
                              );
                              showNotice(
                                true,
                                `${plan.name} ${!plan.active ? 'Enabled' : 'Disabled'}.`
                              );
                            }}
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                              plan.active
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {plan.active ? 'Active' : 'Disabled'}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openEditPlanModal(plan)}
                            className="px-2.5 py-1 rounded border border-slate-200 text-slate-800 font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminDeleteInvestmentPlan(actor, plan.id);
                              showNotice(true, `Plan ${plan.name} deleted.`);
                            }}
                            className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex justify-between">
              <h3 className="text-sm font-semibold">User Investment Subscriptions</h3>
              <span className="font-mono text-xs">{userInvestments.length} total</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Plan</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                    <th className="px-4 py-2.5 text-right">ROI Paid</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Admin Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {userInvestments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No user investment subscriptions yet.
                      </td>
                    </tr>
                  ) : (
                    userInvestments.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{inv.username}</td>
                        <td className="px-4 py-2.5">
                          {inv.planName} ({inv.dailyReturnPct}% / {inv.durationDays}d)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          ৳{inv.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                          ৳{inv.totalReturnPaid.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{inv.status}</td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          {inv.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === inv.id}
                                onClick={() => handleInvestmentAction(inv.id, 'Approve')}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === inv.id}
                                onClick={() => handleInvestmentAction(inv.id, 'Reject')}
                                className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {inv.status === 'Active' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === inv.id}
                                onClick={() => handleInvestmentAction(inv.id, 'CreditROI')}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                + Credit Daily ROI
                              </button>
                              <button
                                type="button"
                                disabled={busyId === inv.id}
                                onClick={() => handleInvestmentAction(inv.id, 'Complete')}
                                className="px-2.5 py-1 rounded bg-[#013b30] text-white font-semibold cursor-pointer"
                              >
                                Mature &amp; Return
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'notices') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Notices &amp; Announcements (Synced Live to User Panel)
            </h2>
            <button
              type="button"
              onClick={openNewNoticeModal}
              className="px-4 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Notice
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#013b30] text-white font-semibold">
                  <th className="px-4 py-2.5">Level</th>
                  <th className="px-4 py-2.5">Title &amp; Message</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {notices.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 uppercase font-bold text-[11px]">{n.level}</td>
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">{n.title}</div>
                      <div className="text-slate-600">{n.message}</div>
                      {n.messageBn && (
                        <div className="text-emerald-700 text-[11px] mt-0.5">{n.messageBn}</div>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminUpsertNotice(actor, { ...n, active: !n.active }, false);
                          showNotice(true, `Notice ${!n.active ? 'activated' : 'hidden'}.`);
                        }}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          n.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {n.active ? 'ON' : 'OFF'}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEditNoticeModal(n)}
                        className="px-2.5 py-1 rounded border border-slate-200 text-slate-800 font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteNotice(actor, n.id);
                          showNotice(true, 'Notice deleted.');
                        }}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (section === 'deposithistory' || section === 'withdrawhistory') {
      const mode = section === 'deposithistory' ? 'deposit' : 'withdrawal';
      const scoped = transactions.filter((tx) => tx.type === mode);
      const inferTxChannel = (tx: DepositRecord): 'Personal' | 'Agent' | '' => {
        if (tx.channelType === 'Agent' || tx.channelType === 'Personal') return tx.channelType;
        const lower = (tx.accountType || '').toLowerCase();
        if (lower.includes('agent')) return 'Agent';
        if (lower.includes('personal')) return 'Personal';
        return '';
      };

      const dynamicBankOptions = [
        'All',
        ...Array.from(
          new Set([
            ...paymentCompanies.map((c) => c.name),
            ...banks.map((b) => b.bankName),
            ...scoped.map((tx) => tx.bank),
          ].filter(Boolean))
        ),
      ];

      const filtered = scoped.filter((tx) => {
        if (
          walletBank !== 'All' &&
          tx.bank.trim().toLowerCase() !== walletBank.trim().toLowerCase()
        ) {
          return false;
        }
        if (walletChannel !== 'All') {
          const ch = inferTxChannel(tx);
          if (ch !== walletChannel) return false;
        }
        if (walletStatus !== 'All') {
          const mapStatus = walletStatus === 'Approved' ? 'Completed' : walletStatus;
          if (tx.status !== mapStatus) return false;
        }
        if (walletSearch.trim()) {
          const q = walletSearch.toLowerCase();
          if (
            !tx.username.toLowerCase().includes(q) &&
            !tx.trxId.toLowerCase().includes(q) &&
            !tx.senderNumber.toLowerCase().includes(q) &&
            !(tx.accountNumber || '').toLowerCase().includes(q) &&
            !tx.bank.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });
      const approvedTotal = scoped
        .filter((tx) => tx.status === 'Completed')
        .reduce((s, tx) => s + tx.amount, 0);
      const pendingTotal = scoped
        .filter((tx) => tx.status === 'Pending')
        .reduce((s, tx) => s + tx.amount, 0);

      return (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-[#013b30] px-5 py-3 text-white flex items-center justify-between">
            <h2 className="text-sm font-semibold capitalize">Wallet {mode} History</h2>
            <span className="font-mono text-xs text-emerald-200">{filtered.length} records</span>
          </div>
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={walletSearch}
              onChange={(e) => setWalletSearch(e.target.value)}
              placeholder="Search username, TrxID, account..."
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800"
            />
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70">
              {dynamicBankOptions.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setWalletBank(b)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    walletBank === b ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70">
              {(['All', 'Personal', 'Agent'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setWalletChannel(ch)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    walletChannel === ch ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70">
              {['All', 'Pending', 'Approved', 'Rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setWalletStatus(st)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    walletStatus === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 border-b border-slate-200">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500 capitalize">{mode} Approved Total</p>
              <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                BDT {fmtMoney(approvedTotal)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Pending Queue Amount</p>
              <p className="font-mono text-lg font-bold text-amber-600 tabular-nums">
                BDT {fmtMoney(pendingTotal)}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#013b30] text-white font-semibold">
                  <th className="px-4 py-2.5">Sr</th>
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">Method / Type</th>
                  <th className="px-4 py-2.5">Target Account</th>
                  <th className="px-4 py-2.5">Sender</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">TrxID</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500">
                      No records found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx, i) => {
                    const ch = inferTxChannel(tx);
                    const comp = paymentCompanies.find(
                      (c) => c.name.trim().toLowerCase() === tx.bank.trim().toLowerCase()
                    );
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono">{i + 1}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{tx.username}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <PaymentCompanyLogo
                              name={tx.bank}
                              logoUrl={comp?.logoUrl}
                              accentColor={comp?.accentColor}
                              className="w-6 h-6"
                            />
                            <div>
                              <span className="font-semibold text-slate-900 block leading-tight">
                                {tx.bank}
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500">
                                {ch || tx.accountType || 'Standard'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-slate-800">{tx.accountNumber}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-800">{tx.senderNumber}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                          BDT {tx.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-2.5 font-mono font-semibold">{tx.trxId}</td>
                        <td
                          className={`px-4 py-2.5 font-semibold ${
                            tx.status === 'Completed'
                              ? 'text-emerald-700'
                              : tx.status === 'Rejected'
                              ? 'text-red-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {tx.status === 'Completed' ? 'Approved' : tx.status}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          {tx.status === 'Pending' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === tx.id}
                                onClick={() => handleTxDecision(tx.id, 'Completed')}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer mr-1 disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === tx.id}
                                onClick={() => handleTxDecision(tx.id, 'Rejected')}
                                className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-400">{tx.remark}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (section === 'downline') {
      const totalUsersCount = users.length;
      const verifiedUsersCount = users.filter((u) => u.phoneVerified === true).length;
      const unverifiedUsersCount = totalUsersCount - verifiedUsersCount;
      const restrictedUsersCount = users.filter(
        (u) => u.status === 'Locked' || u.status === 'Suspended'
      ).length;

      const q = downlineSearch.trim().toLowerCase();
      const filtered = users.filter((u) => {
        if (downlineStatus === 'Verified' && u.phoneVerified !== true) return false;
        if (downlineStatus === 'Unverified' && u.phoneVerified === true) return false;
        if (downlineStatus === 'Blocked' && u.status !== 'Locked') return false;
        if (
          downlineStatus !== 'All' &&
          downlineStatus !== 'Verified' &&
          downlineStatus !== 'Unverified' &&
          downlineStatus !== 'Blocked' &&
          u.status !== downlineStatus
        ) {
          return false;
        }
        if (
          q &&
          !u.uid.toLowerCase().includes(q) &&
          !u.username.toLowerCase().includes(q) &&
          !(u.email || '').toLowerCase().includes(q) &&
          !(u.mobile || '').toLowerCase().includes(q) &&
          !(u.ownReferCode || '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });

      const formatRegDate = (raw?: string) => {
        if (!raw) return '—';
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
        return d.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      };

      return (
        <div className="space-y-4">
          {/* Summary Stats Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Registered Users
                </span>
                <Users className="w-4 h-4 text-[#0c8c84]" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
                {totalUsersCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Verified Users (OTP)
                </span>
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
                {verifiedUsersCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Unverified Users
                </span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-amber-600 font-mono tabular-nums">
                {unverifiedUsersCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Suspended / Blocked
                </span>
                <Ban className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold text-rose-600 font-mono tabular-nums">
                {restrictedUsersCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                value={downlineSearch}
                onChange={(e) => setDownlineSearch(e.target.value)}
                placeholder="Search ID, username, email or mobile..."
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm min-w-[240px]"
              />
              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70">
                {['All', 'Active', 'Verified', 'Unverified', 'Suspended', 'Blocked'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDownlineStatus(st)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                      downlineStatus === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              Showing {filtered.length} of {totalUsersCount} users
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] text-white font-semibold">
                    <th className="px-3.5 py-2.5">Sr</th>
                    <th className="px-3.5 py-2.5">Username</th>
                    <th className="px-3.5 py-2.5">Mobile Number</th>
                    <th className="px-3.5 py-2.5">Registration Date</th>
                    <th className="px-3.5 py-2.5 text-right">Balance</th>
                    <th className="px-3.5 py-2.5">Account Status</th>
                    <th className="px-3.5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No registered users match this filter.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((p, i) => (
                      <tr key={p.uid} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-500">
                          {i + 1}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">{p.username}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                p.uid.startsWith('usr_')
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {p.uid.startsWith('usr_') ? 'Local' : 'Cloud'}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-mono text-slate-600">
                            <span>ID: {p.uid}</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(p.uid);
                                showNotice(true, `Copied User ID: ${p.uid}`);
                              }}
                              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
                              title="Copy User ID"
                              aria-label={`Copy ID for ${p.username}`}
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                          {p.email && (
                            <div className="text-[11px] text-slate-500">{p.email}</div>
                          )}
                          {p.ownReferCode && (
                            <div className="text-[10px] font-mono text-teal-700">
                              Ref: {p.ownReferCode}
                            </div>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-mono tabular-nums font-medium text-slate-800">
                            {p.mobile || '—'}
                          </div>
                          <div className="text-[11px] mt-0.5 flex items-center gap-1">
                            {p.phoneVerified ? (
                              <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" /> Verified
                              </span>
                            ) : (
                              <span className="text-amber-600 font-semibold">Unverified</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatRegDate(p.createdAt)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {p.balance.toFixed(2)}
                        </td>
                        <td
                          className={`px-3.5 py-2.5 font-bold whitespace-nowrap ${
                            p.status === 'Active'
                              ? 'text-emerald-700'
                              : p.status === 'Suspended'
                              ? 'text-amber-600'
                              : 'text-rose-600'
                          }`}
                        >
                          {p.status === 'Locked' ? 'Blocked' : p.status}
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap space-x-1">
                          {p.status !== 'Active' && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (p.uid.startsWith('usr_') && onUpdateBackendUserControl) {
                                  const res = await onUpdateBackendUserControl(p.uid, { status: 'Active' });
                                  showNotice(res.ok, res.ok ? `${p.username} set to Active.` : (res.error || 'Failed to update status.'));
                                } else if (!firebaseUser) {
                                  showNotice(false, 'Connect Google Admin at the top bar to manage Cloud/Firebase user accounts.');
                                } else {
                                  await adminUpdateUserControl(actor, p.uid, { status: 'Active' });
                                  showNotice(true, `${p.username} set to Active.`);
                                }
                              }}
                              className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Unlock className="w-3 h-3" /> Active
                            </button>
                          )}
                          {p.status !== 'Suspended' && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (p.uid.startsWith('usr_') && onUpdateBackendUserControl) {
                                  const res = await onUpdateBackendUserControl(p.uid, { status: 'Suspended' });
                                  showNotice(res.ok, res.ok ? `${p.username} suspended.` : (res.error || 'Failed to update status.'));
                                } else if (!firebaseUser) {
                                  showNotice(false, 'Connect Google Admin at the top bar to manage Cloud/Firebase user accounts.');
                                } else {
                                  await adminUpdateUserControl(actor, p.uid, { status: 'Suspended' });
                                  showNotice(true, `${p.username} suspended.`);
                                }
                              }}
                              className="px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                          {p.status !== 'Locked' && (
                            <button
                              type="button"
                              onClick={async () => {
                                if (p.uid.startsWith('usr_') && onUpdateBackendUserControl) {
                                  const res = await onUpdateBackendUserControl(p.uid, { status: 'Locked' });
                                  showNotice(res.ok, res.ok ? `${p.username} blocked.` : (res.error || 'Failed to update status.'));
                                } else if (!firebaseUser) {
                                  showNotice(false, 'Connect Google Admin at the top bar to manage Cloud/Firebase user accounts.');
                                } else {
                                  await adminUpdateUserControl(actor, p.uid, { status: 'Locked' });
                                  showNotice(true, `${p.username} blocked.`);
                                }
                              }}
                              className="px-2 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Lock className="w-3 h-3" /> Block
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setBankingSearch(p.username);
                              handleSectionChange('banking');
                            }}
                            className="px-2 py-1 rounded border border-teal-200 bg-teal-50 text-teal-800 font-semibold cursor-pointer"
                          >
                            D/W
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditUserTarget(p);
                              setEuStatus(p.status);
                              setEuVip(String(p.vipLevel));
                              setEuCredit(String(p.creditRef));
                              setEuExpLimit(String(p.exposureLimit));
                              setModal('editUser');
                            }}
                            className="px-2 py-1 rounded border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'banking') {
      const qBank = bankingSearch.trim().toLowerCase();
      const filtered = users.filter(
        (u) =>
          !qBank ||
          u.uid.toLowerCase().includes(qBank) ||
          u.username.toLowerCase().includes(qBank) ||
          u.email.toLowerCase().includes(qBank) ||
          (u.mobile || '').toLowerCase().includes(qBank) ||
          (u.ownReferCode || '').toLowerCase().includes(qBank)
      );

      const handleBankingSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const entries = filtered
          .map((p) => ({ player: p, draft: bankingDrafts[p.uid] }))
          .filter((x) => x.draft && Number(x.draft.amount) > 0);

        if (entries.length === 0) {
          showNotice(false, 'Enter at least one amount.');
          return;
        }

        let processed = 0;
        for (const { player, draft } of entries) {
          const amt = Number(draft.amount);
          const action = draft.action === 'D' ? 'Deposit' : 'Withdraw';
          const remarkText = draft.remark || `Admin Direct ${action}`;
          if (!player.uid.startsWith('usr_') && !firebaseUser) {
            showNotice(false, `Connect Google Admin at the top bar before adjusting Cloud user ${player.username}.`);
            return;
          }
          const res =
            player.uid.startsWith('usr_') && onAdjustBackendBalance
              ? await onAdjustBackendBalance(player.uid, action, amt, remarkText)
              : await adminAdjustUserBalance(actor, player.uid, action, amt, remarkText);
          if (!res.ok) {
            showNotice(false, res.error || `Failed for ${player.username}`);
            return;
          }
          processed += 1;
        }

        setBankingDrafts({});
        showNotice(true, `Processed ${processed} balance transfer(s) & logged to Audit Trail.`);
      };

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={bankingSearch}
              onChange={(e) => setBankingSearch(e.target.value)}
              placeholder="Find member by ID, username, email..."
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm min-w-[240px]"
            />
            <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs">
              Agent Balance:{' '}
              <span className="font-mono font-bold text-slate-900">
                BDT {fmtMoney(agent.mainBalance)}
              </span>
            </div>
          </div>
          <form
            onSubmit={handleBankingSubmit}
            className="rounded-xl border border-slate-200 bg-white overflow-hidden"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] text-white font-semibold">
                    <th className="px-3.5 py-2.5">Member</th>
                    <th className="px-3.5 py-2.5 text-right">Balance</th>
                    <th className="px-3.5 py-2.5 text-right">Exposure</th>
                    <th className="px-3.5 py-2.5">Deposit / Withdraw</th>
                    <th className="px-3.5 py-2.5 text-right">Credit Ref</th>
                    <th className="px-3.5 py-2.5">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.map((p) => {
                    const d = bankingDrafts[p.uid] || {
                      action: 'D' as const,
                      amount: '',
                      remark: '',
                    };
                    return (
                      <tr key={p.uid} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-900">{p.username}</div>
                          <div className="text-[11px] font-mono text-slate-500">{p.uid}</div>
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold">
                          {p.balance.toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-red-600">
                          {p.exposure.toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setBankingDrafts((prev) => ({
                                ...prev,
                                [p.uid]: { ...d, action: 'D' },
                              }))
                            }
                            className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer mr-1 ${
                              d.action === 'D'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            D
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setBankingDrafts((prev) => ({
                                ...prev,
                                [p.uid]: { ...d, action: 'W' },
                              }))
                            }
                            className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                              d.action === 'W'
                                ? 'bg-red-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            W
                          </button>
                          <input
                            type="number"
                            step="0.01"
                            value={d.amount}
                            onChange={(e) =>
                              setBankingDrafts((prev) => ({
                                ...prev,
                                [p.uid]: { ...d, amount: e.target.value },
                              }))
                            }
                            placeholder="0.00"
                            className="w-24 rounded border border-slate-200 px-2 py-1 font-mono ml-1.5"
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          {p.creditRef.toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <input
                            type="text"
                            value={d.remark}
                            onChange={(e) =>
                              setBankingDrafts((prev) => ({
                                ...prev,
                                [p.uid]: { ...d, remark: e.target.value },
                              }))
                            }
                            placeholder="Remark"
                            className="w-32 rounded border border-slate-200 px-2 py-1"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setBankingDrafts({})}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold cursor-pointer"
              >
                Clear All
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white cursor-pointer"
              >
                Submit Payment
              </button>
            </div>
          </form>
        </div>
      );
    }

    if (section === 'betlist' || section === 'betlistlive') {
      const liveOnly = section === 'betlistlive';
      const filtered = bets.filter((b) => {
        if (liveOnly && b.status !== 'Active') return false;
        if (betSport !== 'All' && b.sport !== betSport) return false;
        if (betSearch.trim()) {
          const q = betSearch.toLowerCase();
          if (
            !b.username.toLowerCase().includes(q) &&
            !b.betId.toLowerCase().includes(q) &&
            !b.eventName.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      });

      return (
        <div className="space-y-4">
          {!liveOnly && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBetTab('bets')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  betTab === 'bets'
                    ? 'bg-[#013b30] text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                Betting History ({bets.length})
              </button>
              <button
                type="button"
                onClick={() => setBetTab('sessions')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  betTab === 'sessions'
                    ? 'bg-[#013b30] text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                User Game History ({gameSessions.length})
              </button>
            </div>
          )}

          {!liveOnly && betTab === 'sessions' ? (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="bg-[#013b30] px-5 py-3 text-white flex justify-between">
                <h2 className="text-sm font-semibold">User Game Launch &amp; Session History</h2>
                <span className="font-mono text-xs">{gameSessions.length} sessions</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Player</th>
                      <th className="px-3.5 py-2.5">Game</th>
                      <th className="px-3.5 py-2.5">Provider</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Verification Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {gameSessions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-500">
                          No user game launch sessions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      gameSessions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500">
                            {s.createdAt}
                          </td>
                          <td className="px-3.5 py-2.5 font-bold text-slate-900">{s.username}</td>
                          <td className="px-3.5 py-2.5 font-semibold">{s.gameTitle}</td>
                          <td className="px-3.5 py-2.5">{s.providerName}</td>
                          <td className="px-3.5 py-2.5">{s.category}</td>
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                s.launchStatus === 'Authorized'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {s.launchStatus}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-600 max-w-xs">{s.reason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={betSearch}
              onChange={(e) => setBetSearch(e.target.value)}
              placeholder="Search player, Bet ID..."
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-200/70">
              {['All', 'Cricket', 'Tennis', 'Soccer', 'Casino'].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setBetSport(sp)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                    betSport === sp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex justify-between">
              <h2 className="text-sm font-semibold">
                {liveOnly ? 'Matched Active Bets' : 'Betting History'}
              </h2>
              <span className="font-mono text-xs">{filtered.length} bets</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] border-t border-emerald-800 text-white font-semibold">
                    <th className="px-3.5 py-2.5">PL ID</th>
                    <th className="px-3.5 py-2.5">Bet ID</th>
                    <th className="px-3.5 py-2.5">Market</th>
                    <th className="px-3.5 py-2.5">Selection</th>
                    <th className="px-3.5 py-2.5 text-right">Odds</th>
                    <th className="px-3.5 py-2.5 text-right">Stake</th>
                    <th className="px-3.5 py-2.5 text-right">Action / P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No bets found.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-semibold text-slate-900">{b.username}</td>
                        <td className="px-3.5 py-2.5 font-mono">{b.betId}</td>
                        <td className="px-3.5 py-2.5">
                          {b.sport} · {b.eventName}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold">{b.selection}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono">{b.odds.toFixed(2)}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono">
                          {b.stake.toFixed(2)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          {b.status === 'Active' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => handleSettleBet(b.id, 'Won')}
                                className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer mr-1 disabled:opacity-50"
                              >
                                Win
                              </button>
                              <button
                                type="button"
                                disabled={busyId === b.id}
                                onClick={() => handleSettleBet(b.id, 'Lost')}
                                className="px-2 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Loss
                              </button>
                            </>
                          ) : (
                            <span
                              className={`font-mono font-semibold ${
                                b.net >= 0 ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {b.net >= 0 ? '+' : ''}
                              {b.net.toFixed(2)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
            </>
          )}
        </div>
      );
    }

    if (section === 'risk') {
      const activeBets = bets.filter(
        (b) => b.status === 'Active' && (riskSport === 'All' || b.sport === riskSport)
      );
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Risk Management Summary</h2>
            <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70">
              {['All', 'Cricket', 'Soccer', 'Casino'].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setRiskSport(sp)}
                  className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                    riskSport === sp ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#013b30] text-white font-semibold">
                  <th className="px-4 py-2.5">Sports</th>
                  <th className="px-4 py-2.5">Event / Selection</th>
                  <th className="px-4 py-2.5 text-right">Potential Payout</th>
                  <th className="px-4 py-2.5 text-right">Exposure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeBets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-slate-500">
                      No Active Risk Exposure Found
                    </td>
                  </tr>
                ) : (
                  activeBets.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5 font-semibold">{b.sport}</td>
                      <td className="px-4 py-2.5">
                        {b.eventName} — <strong>{b.selection}</strong> ({b.username})
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                        +{b.potentialProfit.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-red-600 font-semibold">
                        {b.liability.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (section === 'report') {
      const settled = bets.filter((b) => b.status !== 'Active');
      const rows = users.map((p) => {
        const pb = settled.filter((b) => b.uid === p.uid || b.username === p.username);
        const stake = pb.reduce((x, b) => x + b.stake, 0);
        const ppl = pb.reduce((x, b) => x + b.net, 0);
        return { key: p.username, count: pb.length, stake, ppl, hpl: -ppl };
      });
      return (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="bg-[#013b30] px-5 py-3 text-white flex justify-between">
            <h2 className="text-sm font-semibold">Profit/Loss by Downline</h2>
            <span className="font-mono text-xs">{rows.length} accounts</span>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-4 py-2.5">Account</th>
                <th className="px-4 py-2.5 text-right">Settled Bets</th>
                <th className="px-4 py-2.5 text-right">Turnover</th>
                <th className="px-4 py-2.5 text-right">Player P/L</th>
                <th className="px-4 py-2.5 text-right">House P/L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-4 py-2.5 font-semibold">{r.key}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.count}</td>
                  <td className="px-4 py-2.5 text-right font-mono">BDT {r.stake.toFixed(2)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono ${
                      r.ppl >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {r.ppl.toFixed(2)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold ${
                      r.hpl >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {r.hpl.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (section === 'addbanks') {
      const openAddCompany = () => {
        setEditingCompanyId(null);
        setPmcName('');
        setPmcCode('');
        setPmcLogoUrl('');
        setPmcAccentColor('#0F766E');
        setPmcCategoryType('Mobile Wallet');
        setPmcSupportsPersonal(true);
        setPmcSupportsAgent(true);
        setPmcSortOrder(String((paymentCompanies.length || 0) + 1));
        setPmcInstructions('');
        setPmcActive(true);
        setModal('companyForm');
      };

      const openEditCompany = (comp: PaymentCompanyConfig) => {
        setEditingCompanyId(comp.id);
        setPmcName(comp.name);
        setPmcCode(comp.code);
        setPmcLogoUrl(comp.logoUrl || '');
        setPmcAccentColor(comp.accentColor || '#0F766E');
        setPmcCategoryType(comp.categoryType || 'Mobile Wallet');
        setPmcSupportsPersonal(comp.supportsPersonal);
        setPmcSupportsAgent(comp.supportsAgent);
        setPmcSortOrder(String(comp.sortOrder ?? 10));
        setPmcInstructions(comp.instructions || '');
        setPmcActive(comp.active);
        setModal('companyForm');
      };

      const openAddBankAccount = (presetCompany?: PaymentCompanyConfig) => {
        const firstComp = presetCompany || paymentCompanies[0];
        const compName = firstComp?.name || 'Bkash';
        const defaultChannel: PaymentChannelType =
          firstComp && !firstComp.supportsPersonal && firstComp.supportsAgent ? 'Agent' : 'Personal';
        setEditingBankId(null);
        setNbCompanyId(firstComp?.id || '');
        setNbCat('Deposit');
        setNbName(compName);
        setNbChannel(defaultChannel);
        setNbAccName(`${compName} ${defaultChannel}`);
        setNbNum('');
        setNbLogoUrl(firstComp?.logoUrl || '');
        setNbInstructions(firstComp?.instructions || '');
        setNbActive(true);
        setModal('addBank');
      };

      const openEditBankAccount = (bk: AdminBankAccount) => {
        const matchedComp = paymentCompanies.find(
          (c) =>
            (bk.companyId && c.id === bk.companyId) ||
            c.name.trim().toLowerCase() === bk.bankName.trim().toLowerCase()
        );
        const inferredCh: PaymentChannelType =
          bk.channelType === 'Agent' || bk.accountName.toLowerCase().includes('agent')
            ? 'Agent'
            : 'Personal';
        setEditingBankId(bk.id);
        setNbCompanyId(matchedComp?.id || bk.companyId || '');
        setNbCat(bk.category);
        setNbName(bk.bankName);
        setNbChannel(inferredCh);
        setNbAccName(bk.accountName);
        setNbNum(bk.accountNumber);
        setNbLogoUrl(bk.logoUrl || '');
        setNbInstructions(bk.instructions || '');
        setNbActive(bk.active);
        setModal('addBank');
      };

      const sortedCompanies = [...paymentCompanies].sort(
        (a, b) => (a.sortOrder ?? 10) - (b.sortOrder ?? 10) || a.name.localeCompare(b.name)
      );

      const filteredBanks = banks.filter((b) => {
        if (payCatFilter !== 'All' && b.category !== payCatFilter) return false;
        if (
          payCompanyFilter !== 'All' &&
          b.bankName.trim().toLowerCase() !== payCompanyFilter.trim().toLowerCase()
        ) {
          return false;
        }
        if (payChannelFilter !== 'All') {
          const ch: PaymentChannelType =
            b.channelType === 'Agent' || b.accountName.toLowerCase().includes('agent')
              ? 'Agent'
              : 'Personal';
          if (ch !== payChannelFilter) return false;
        }
        return true;
      });

      const companyFilterOptions = [
        'All',
        ...Array.from(
          new Set([...sortedCompanies.map((c) => c.name), ...banks.map((b) => b.bankName)].filter(Boolean))
        ),
      ];

      return (
        <div className="space-y-5">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Payment Settings (Live Sync with Website Deposit &amp; Withdraw)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add payment companies, custom logos, and Personal / Agent account numbers. Changes go live immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAddCompany}
                className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Payment Company
              </button>
              <button
                type="button"
                onClick={() => openAddBankAccount()}
                className="px-3.5 py-2 rounded-lg bg-[#013b30] hover:bg-[#025243] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Personal / Agent Account
              </button>
            </div>
          </div>

          {/* 1. Payment Companies Registry */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                1. Supported Payment Companies ({sortedCompanies.length})
              </h3>
              <span className="text-xs text-emerald-200">
                {sortedCompanies.filter((c) => c.active).length} Active
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-4 py-2.5">Company</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5">Personal Option</th>
                    <th className="px-4 py-2.5">Agent Option</th>
                    <th className="px-4 py-2.5">Accounts</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sortedCompanies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-500">
                        No payment companies added yet.
                      </td>
                    </tr>
                  ) : (
                    sortedCompanies.map((comp) => {
                      const compAccounts = banks.filter(
                        (b) =>
                          (b.companyId && b.companyId === comp.id) ||
                          b.bankName.trim().toLowerCase() === comp.name.trim().toLowerCase()
                      );
                      const activeDepCount = compAccounts.filter(
                        (b) => b.category === 'Deposit' && b.active
                      ).length;

                      return (
                        <tr key={comp.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <PaymentCompanyLogo
                                name={comp.name}
                                logoUrl={comp.logoUrl}
                                accentColor={comp.accentColor}
                                className="w-8 h-8"
                              />
                              <div>
                                <p className="font-bold text-slate-900">{comp.name}</p>
                                <p className="text-[11px] text-slate-500 font-mono">
                                  {comp.code} · Order #{comp.sortOrder}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 font-medium">
                            {comp.categoryType || 'Mobile Wallet'}
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminUpsertPaymentCompany(
                                  actor,
                                  { ...comp, supportsPersonal: !comp.supportsPersonal },
                                  false
                                );
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(
                                    true,
                                    `${comp.name} Personal option ${!comp.supportsPersonal ? 'enabled' : 'disabled'}.`
                                  );
                                } else {
                                  showNotice(false, res.error || 'Failed to update option.');
                                }
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                comp.supportsPersonal
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              Personal: {comp.supportsPersonal ? 'ON' : 'OFF'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminUpsertPaymentCompany(
                                  actor,
                                  { ...comp, supportsAgent: !comp.supportsAgent },
                                  false
                                );
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(
                                    true,
                                    `${comp.name} Agent option ${!comp.supportsAgent ? 'enabled' : 'disabled'}.`
                                  );
                                } else {
                                  showNotice(false, res.error || 'Failed to update option.');
                                }
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                comp.supportsAgent
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              Agent: {comp.supportsAgent ? 'ON' : 'OFF'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-slate-700">
                            {activeDepCount} active deposit / {compAccounts.length} total
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminUpsertPaymentCompany(
                                  actor,
                                  { ...comp, active: !comp.active },
                                  false
                                );
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(
                                    true,
                                    `${comp.name} ${!comp.active ? 'activated' : 'disabled'} live on website.`
                                  );
                                } else {
                                  showNotice(false, res.error || 'Failed to toggle company.');
                                }
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                comp.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {comp.active ? 'ON' : 'OFF'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => openAddBankAccount(comp)}
                              className="px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold cursor-pointer border border-emerald-200"
                            >
                              + Account
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditCompany(comp)}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminDeletePaymentCompany(actor, comp.id);
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(true, `${comp.name} deleted.`);
                                } else {
                                  showNotice(false, res.error || 'Could not delete company.');
                                }
                              }}
                              className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. Personal & Agent Account Numbers */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                2. Payment Accounts (Personal &amp; Agent Numbers)
              </h3>
              <span className="font-mono text-xs text-emerald-200">{filteredBanks.length} shown</span>
            </div>

            <div className="p-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2.5">
              <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70 text-xs">
                {(['All', 'Deposit', 'Withdrawal'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPayCatFilter(cat)}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      payCatFilter === cat ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70 text-xs">
                {(['All', 'Personal', 'Agent'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setPayChannelFilter(ch)}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      payChannelFilter === ch ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <select
                value={payCompanyFilter}
                onChange={(e) => setPayCompanyFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
              >
                {companyFilterOptions.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Companies' : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                    <th className="px-4 py-2.5">Company</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Mode</th>
                    <th className="px-4 py-2.5">Account Name</th>
                    <th className="px-4 py-2.5">Number</th>
                    <th className="px-4 py-2.5">Instructions</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredBanks.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500">
                        No payment accounts match these filters.
                      </td>
                    </tr>
                  ) : (
                    filteredBanks.map((b) => {
                      const comp = paymentCompanies.find(
                        (c) =>
                          (b.companyId && c.id === b.companyId) ||
                          c.name.trim().toLowerCase() === b.bankName.trim().toLowerCase()
                      );
                      const ch: PaymentChannelType =
                        b.channelType === 'Agent' || b.accountName.toLowerCase().includes('agent')
                          ? 'Agent'
                          : 'Personal';

                      return (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <PaymentCompanyLogo
                                name={b.bankName}
                                logoUrl={b.logoUrl || comp?.logoUrl}
                                accentColor={comp?.accentColor}
                                className="w-6 h-6"
                              />
                              <span className="font-semibold text-slate-900">{b.bankName}</span>
                            </div>
                          </td>
                          <td
                            className={`px-4 py-2.5 font-semibold ${
                              b.category === 'Deposit' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {b.category}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                ch === 'Agent'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-teal-100 text-teal-800'
                              }`}
                            >
                              {ch}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{b.accountName}</td>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-900 tabular-nums">
                            {b.accountNumber}
                          </td>
                          <td className="px-4 py-2.5 max-w-[200px] truncate text-slate-500">
                            {b.instructions || comp?.instructions || '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminUpsertBank(actor, { ...b, active: !b.active });
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(
                                    true,
                                    `${b.bankName} (${ch} - ${b.accountNumber}) ${!b.active ? 'enabled' : 'disabled'} live on site.`
                                  );
                                } else {
                                  showNotice(false, res.error || 'Could not update account status.');
                                }
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                b.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {b.active ? 'ON' : 'OFF'}
                            </button>
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => openEditBankAccount(b)}
                              className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await adminDeleteBank(b.id, actor);
                                if (res.ok) {
                                  await onRefreshPaymentConfig?.();
                                  showNotice(true, 'Payment account deleted & synced.');
                                } else {
                                  showNotice(false, res.error || 'Failed to delete account.');
                                }
                              }}
                              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'banner') {
      return (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Banners (Live on Site)</h2>
            <button
              type="button"
              onClick={openNewBannerModal}
              className="px-4 py-2 rounded-lg bg-[#013b30] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Banner
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#013b30] text-white font-semibold">
                  <th className="px-4 py-2.5">Preview</th>
                  <th className="px-4 py-2.5">Title &amp; Subtitle</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {banners.map((b) => {
                  const safeImg = isSafeHttpUrl(b.imageUrl);
                  return (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5">
                        {safeImg ? (
                          <img
                            src={safeImg}
                            alt={b.headline}
                            className="w-28 h-12 object-cover rounded border border-slate-200"
                          />
                        ) : (
                          <div className="w-28 h-12 rounded bg-[#013b30] text-amber-300 text-[10px] font-bold flex items-center justify-center px-2 text-center">
                            {b.badge}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-900">{b.headline}</div>
                        <div className="text-slate-500">{b.subline}</div>
                      </td>
                      <td className="px-4 py-2.5">{b.category || 'Promotional'}</td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminUpsertBanner(actor, { ...b, active: !b.active });
                            showNotice(true, 'Banner visibility updated on site.');
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                            b.active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {b.active ? 'ON' : 'OFF'}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => openEditBannerModal(b)}
                          className="px-2.5 py-1 rounded border border-slate-200 text-slate-800 font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteBanner(actor, b.id);
                            showNotice(true, 'Banner deleted.');
                          }}
                          className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (section === 'autodeposit') {
      return (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminSaveAutoDepositConfig({
              appConnected: adConnected,
              deviceName: adDevice,
              simSlot: adSim,
              minAmount: Number(adMin) || 100,
              maxAmount: Number(adMax) || 30000,
              autoApproveLimit: Number(adAutoLim) || 0,
            });
            showNotice(true, 'Auto Deposit settings saved to Firestore.');
          }}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white overflow-hidden"
        >
          <div className="bg-[#013b30] px-5 py-3.5 text-white flex justify-between">
            <h2 className="text-sm font-semibold">Auto Deposit APP Details</h2>
            <span className="text-xs text-emerald-200">{adConnected ? 'Active' : 'Paused'}</span>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
              <span className="font-semibold text-slate-900">Auto-SMS Deposit Listener</span>
              <input
                type="checkbox"
                checked={adConnected}
                onChange={(e) => setAdConnected(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1">Device Name</label>
                <input
                  type="text"
                  value={adDevice}
                  onChange={(e) => setAdDevice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">SIM Slot</label>
                <input
                  type="text"
                  value={adSim}
                  onChange={(e) => setAdSim(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Min Deposit (BDT)</label>
                <input
                  type="number"
                  value={adMin}
                  onChange={(e) => setAdMin(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Max Deposit (BDT)</label>
                <input
                  type="number"
                  value={adMax}
                  onChange={(e) => setAdMax(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">
                  Auto-Approve Limit (BDT — 0 = manual Admin approval required)
                </label>
                <input
                  type="number"
                  value={adAutoLim}
                  onChange={(e) => setAdAutoLim(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
            >
              Save Gateway Settings
            </button>
          </div>
        </form>
      );
    }

    if (section === 'support') {
      return (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminSaveSiteConfig(actor, {
              ...siteConfig,
              telegramLink: supTgDraft,
              whatsappNumber: supWaDraft,
              supportEmail: supEmailDraft,
            });
            showNotice(true, 'Customer support links updated on live site.');
          }}
          className="max-w-2xl rounded-xl border border-slate-200 bg-white overflow-hidden"
        >
          <div className="bg-[#013b30] px-5 py-3.5 text-white">
            <h2 className="text-sm font-semibold">Customer Support</h2>
          </div>
          <div className="p-5 space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Telegram Link</label>
              <input
                type="text"
                value={supTgDraft}
                onChange={(e) => setSupTgDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={supWaDraft}
                onChange={(e) => setSupWaDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Support Email</label>
              <input
                type="email"
                value={supEmailDraft}
                onChange={(e) => setSupEmailDraft(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
            >
              Update Support Links
            </button>
          </div>
        </form>
      );
    }

    if (section === 'adminsetting') {
      const safePreviewLogo = isSafeHttpUrl(logoUrlDraft);
      return (
        <div className="max-w-2xl space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await adminSaveSiteConfig(actor, {
                ...siteConfig,
                siteName: siteNameDraft.trim() || 'AMK40',
                logoUrl: logoUrlDraft.trim(),
                promoBannerTitle: promoDraft,
                marqueeMessage: marqueeDraft,
                marqueeMessageBn: marqueeBnDraft,
                minDeposit: Number(minDepDraft) || 100,
                maxDeposit: Number(maxDepDraft) || 30000,
                maintenanceMode: maintDraft,
              });
              showNotice(true, 'Site settings saved & synced to live site!');
            }}
            className="rounded-xl border border-slate-200 bg-white overflow-hidden"
          >
            <div className="bg-[#013b30] px-5 py-3.5 text-white">
              <h2 className="text-sm font-semibold">Admin &amp; Site Settings</h2>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Platform Brand Name</label>
                  <input
                    type="text"
                    value={siteNameDraft}
                    onChange={(e) => setSiteNameDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Website Logo URL (https://)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={logoUrlDraft}
                      onChange={(e) => setLogoUrlDraft(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                    {safePreviewLogo && (
                      <img
                        src={safePreviewLogo}
                        alt="Logo preview"
                        className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                      />
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold mb-1">Min Deposit (BDT)</label>
                  <input
                    type="number"
                    value={minDepDraft}
                    onChange={(e) => setMinDepDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Max Deposit (BDT)</label>
                  <input
                    type="number"
                    value={maxDepDraft}
                    onChange={(e) => setMaxDepDraft(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Promotional Headline</label>
                <input
                  type="text"
                  value={promoDraft}
                  onChange={(e) => setPromoDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Live Marquee Ticker — English (User Message)
                </label>
                <textarea
                  rows={3}
                  value={marqueeDraft}
                  onChange={(e) => setMarqueeDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  Live Marquee Ticker — বাংলা (Bangla Message)
                </label>
                <textarea
                  rows={2}
                  value={marqueeBnDraft}
                  onChange={(e) => setMarqueeBnDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-sm"
                />
              </div>
              <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <span className="font-semibold text-slate-900 flex items-center gap-2">
                  <Ban className="w-4 h-4 text-red-600" /> Maintenance Mode (Lock Player Site)
                </span>
                <input
                  type="checkbox"
                  checked={maintDraft}
                  onChange={(e) => setMaintDraft(e.target.checked)}
                  className="w-4 h-4 accent-red-600"
                />
              </label>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" /> Save &amp; Sync to Site
              </button>
            </div>
            <div className="border-t border-slate-200 bg-slate-50 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Ready-to-Upload Hosting Package (Main Website + Admin Panel)
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Upload &amp; extract inside public_html on Hostinger or any cPanel hosting.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={downloadingZip}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {downloadingZip ? 'Preparing ZIP...' : 'Download Hosting ZIP'}
              </button>
            </div>
          </form>

          {/* Change Admin Username & Password (Super Admin) */}
          {(currentAdminRole === 'super_admin' ||
            adminAccounts.some(
              (adm) =>
                adm.role === 'super_admin' &&
                adm.email.toLowerCase() === (actor.email || '').toLowerCase()
            ) ||
            (actor.email || '').toLowerCase() === 'asadbdcom50@gmail.com') && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCredStatus(null);
                const nextUsername = credUsernameDraft.trim();
                const currentUsername = (agent.username || 'AdminAgent').trim();

                if (!credCurrentPassword) {
                  setCredStatus({
                    ok: false,
                    text: 'Current password is required for security before saving changes.',
                  });
                  return;
                }
                if (!/^[a-zA-Z0-9._-]{3,32}$/.test(nextUsername)) {
                  setCredStatus({
                    ok: false,
                    text: 'Admin username must be 3–32 characters (letters, numbers, ., _, -).',
                  });
                  return;
                }
                if (credNewPassword) {
                  if (credNewPassword.length < 8 || credNewPassword.length > 128) {
                    setCredStatus({
                      ok: false,
                      text: 'New password must be between 8 and 128 characters.',
                    });
                    return;
                  }
                  if (credNewPassword !== credConfirmPassword) {
                    setCredStatus({
                      ok: false,
                      text: 'New password and confirmation password do not match.',
                    });
                    return;
                  }
                } else if (nextUsername === currentUsername) {
                  setCredStatus({
                    ok: false,
                    text: 'Enter a new admin username or a new password to update.',
                  });
                  return;
                }

                const token =
                  getAdminSessionToken() ||
                  (await firebaseUser?.getIdToken().catch(() => '')) ||
                  '';
                if (!token) {
                  setCredStatus({ ok: false, text: 'Verified Super Admin session required.' });
                  return;
                }

                setCredBusy(true);
                try {
                  const res = await changeAdminPasswordBackend({
                    currentPassword: credCurrentPassword,
                    newPassword: credNewPassword || undefined,
                    username: nextUsername,
                    tokenOverride: token,
                  });
                  if (!res.ok) {
                    setCredStatus({
                      ok: false,
                      text: res.error || 'Unable to update Admin username and password.',
                    });
                    showNotice(false, res.error || 'Credential update failed.');
                    return;
                  }
                  setCredCurrentPassword('');
                  setCredNewPassword('');
                  setCredConfirmPassword('');
                  if (res.admin) {
                    setCredUsernameDraft(res.admin.username || nextUsername);
                    onAdminCredentialsUpdated?.(res.admin);
                  } else {
                    setCredUsernameDraft(nextUsername);
                  }
                  void loadAdminAccounts();
                  setCredStatus({
                    ok: true,
                    text: credNewPassword
                      ? 'Super Admin username and password updated successfully.'
                      : 'Super Admin username updated successfully.',
                  });
                  showNotice(true, 'Admin username & password updated successfully.');
                } finally {
                  setCredBusy(false);
                }
              }}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden"
            >
              <div className="bg-[#013b30] px-5 py-3.5 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-300" />
                  <h3 className="text-sm font-semibold">Change Admin Username &amp; Password</h3>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[10px] font-bold">
                  SUPER ADMIN
                </span>
              </div>
              <div className="p-5 space-y-4 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <span>
                    Super Admin Email: <strong className="font-mono text-slate-900">{actor.email}</strong>
                  </span>
                  <span>
                    Current Username: <strong className="font-mono text-slate-900">{agent.username}</strong>
                  </span>
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-800">
                    Current Password <span className="text-red-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showCredCurrentPass ? 'text' : 'password'}
                      value={credCurrentPassword}
                      onChange={(e) => setCredCurrentPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter current Super Admin password to verify"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCredCurrentPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showCredCurrentPass ? 'Hide current password' : 'Show current password'}
                    >
                      {showCredCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1 text-slate-800">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    value={credUsernameDraft}
                    onChange={(e) => setCredUsernameDraft(e.target.value)}
                    autoComplete="username"
                    placeholder="AdminAgent"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    required
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    3–32 characters (letters, numbers, dot, underscore, hyphen).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold mb-1 text-slate-800">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        type={showCredNewPass ? 'text' : 'password'}
                        value={credNewPassword}
                        onChange={(e) => setCredNewPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Min 8 chars (or blank to keep)"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCredNewPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label={showCredNewPass ? 'Hide new password' : 'Show new password'}
                      >
                        {showCredNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1 text-slate-800">
                      Confirm New Password
                    </label>
                    <input
                      type={showCredNewPass ? 'text' : 'password'}
                      value={credConfirmPassword}
                      onChange={(e) => setCredConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Re-enter new password"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {credStatus && (
                  <div
                    className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                      credStatus.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {credStatus.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={credBusy}
                  className="px-5 py-2.5 rounded-lg bg-[#013b30] hover:bg-[#025545] disabled:opacity-50 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  {credBusy ? 'Saving Changes...' : 'Save Username & Password'}
                </button>
              </div>
            </form>
          )}

          {/* Admin Access & RBAC Registry */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3.5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                <h3 className="text-sm font-semibold">Administrator Access Control (RBAC)</h3>
              </div>
              <button
                type="button"
                onClick={() => void loadAdminAccounts()}
                disabled={adminRegistryLoading}
                className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
              >
                {adminRegistryLoading ? 'Loading...' : 'Refresh'}
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Public registration is permanently locked to regular <strong>user</strong> accounts.
                Only authorized administrators listed here can sign in to this Private Admin Panel
                (<span className="font-mono font-semibold">/admin</span>) and invoke protected admin APIs.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Enter verified Google / Admin email to authorize..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={adminRegistryBusy || !newAdminEmail.trim()}
                  onClick={async () => {
                    const token =
                      getAdminSessionToken() ||
                      (await firebaseUser?.getIdToken().catch(() => '')) ||
                      '';
                    if (!token) {
                      showNotice(false, 'Verified Admin session required.');
                      return;
                    }
                    setAdminRegistryBusy(true);
                    try {
                      const res = await addAuthorizedAdminAccount(token, newAdminEmail.trim());
                      if (!res.ok) {
                        showNotice(false, res.error || 'Could not authorize administrator.');
                        return;
                      }
                      if (res.admins) setAdminAccounts(res.admins);
                      setNewAdminEmail('');
                      showNotice(true, 'Administrator email authorized on backend RBAC registry.');
                    } finally {
                      setAdminRegistryBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#013b30] hover:bg-[#025545] disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Admin
                </button>
              </div>

              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {adminAccounts.length === 0 ? (
                  <div className="p-4 text-center text-slate-500">
                    {adminRegistryLoading ? 'Loading authorized admins...' : 'No secondary admins listed yet.'}
                  </div>
                ) : (
                  adminAccounts.map((adm) => (
                    <div
                      key={adm.email}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-slate-900 truncate">
                          {adm.email}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Role: <strong className="uppercase">{adm.role}</strong>
                          {adm.addedBy ? ` · Added by ${adm.addedBy}` : ''}
                        </p>
                      </div>
                      {adm.role === 'super_admin' ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] shrink-0">
                          PRIMARY SUPER ADMIN
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={adminRegistryBusy}
                          onClick={async () => {
                            const token =
                              getAdminSessionToken() ||
                              (await firebaseUser?.getIdToken().catch(() => '')) ||
                              '';
                            if (!token) return;
                            setAdminRegistryBusy(true);
                            try {
                              const res = await removeAuthorizedAdminAccount(token, adm.email);
                              if (!res.ok) {
                                showNotice(false, res.error || 'Could not revoke admin.');
                                return;
                              }
                              if (res.admins) setAdminAccounts(res.admins);
                              showNotice(true, `Admin access revoked for ${adm.email}.`);
                            } finally {
                              setAdminRegistryBusy(false);
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 font-semibold text-[11px] cursor-pointer shrink-0 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'auditlogs') {
      const filtered = auditLogs.filter((l) => {
        if (!auditSearch.trim()) return true;
        const q = auditSearch.toLowerCase();
        return (
          l.action.toLowerCase().includes(q) ||
          l.actorEmail.toLowerCase().includes(q) ||
          (l.targetUsername || '').toLowerCase().includes(q) ||
          l.remark.toLowerCase().includes(q)
        );
      });

      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">
              Immutable Financial &amp; System Audit Logs
            </h2>
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search action, user, remark..."
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
            />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#013b30] text-white font-semibold">
                    <th className="px-3.5 py-2.5">Timestamp</th>
                    <th className="px-3.5 py-2.5">Action</th>
                    <th className="px-3.5 py-2.5">Admin</th>
                    <th className="px-3.5 py-2.5">Target User</th>
                    <th className="px-3.5 py-2.5 text-right">Amount</th>
                    <th className="px-3.5 py-2.5 text-right">Balance Change</th>
                    <th className="px-3.5 py-2.5">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No audit logs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                            {l.action}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px]">{l.actorEmail}</td>
                        <td className="px-3.5 py-2.5 font-semibold">
                          {l.targetUsername || l.targetUid || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold">
                          {l.amount !== undefined ? `৳${l.amount.toFixed(2)}` : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-[11px]">
                          {l.beforeBalance !== undefined && l.afterBalance !== undefined
                            ? `${l.beforeBalance.toFixed(2)} → ${l.afterBalance.toFixed(2)}`
                            : '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">{l.remark}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }

    if (section === 'myaccount') {
      return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white flex justify-between items-center">
              <h3 className="text-sm font-semibold">Agent Account Summary</h3>
              <button
                type="button"
                onClick={() => setModal('topUp')}
                className="px-3 py-1 rounded bg-emerald-600 text-xs font-semibold cursor-pointer"
              >
                + Add Balance
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Verified Admin Email</span>
                <span className="font-mono font-semibold">{actor.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Username</span>
                <span className="font-semibold">{agent.username}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Main Balance</span>
                <span className="font-mono font-bold text-emerald-700 text-base">
                  BDT {fmtMoney(agent.mainBalance)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Referral Code</span>
                <span className="font-mono font-semibold">{agent.referralCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Primary Number</span>
                <span className="font-mono">{agent.primaryNumber}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-[#013b30] px-5 py-3 text-white">
              <h3 className="text-sm font-semibold">Recent Financial Audit Events</h3>
            </div>
            <div className="divide-y divide-slate-200 text-xs max-h-72 overflow-y-auto">
              {auditLogs.slice(0, 15).length === 0 ? (
                <p className="p-6 text-center text-slate-500">No financial audit events yet.</p>
              ) : (
                auditLogs.slice(0, 15).map((l) => (
                  <div key={l.id} className="px-4 py-2.5 flex justify-between gap-2">
                    <span className="truncate">
                      <strong className="text-emerald-700">{l.action}</strong> · {l.remark}
                    </span>
                    <span className="font-mono font-semibold shrink-0">
                      {l.amount !== undefined ? `৳${l.amount.toFixed(2)}` : ''}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen flex bg-[#f3f6f5] text-slate-900">
      <aside className="hidden lg:block shrink-0">{renderSidebar()}</aside>

      {mobileMenu && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{renderSidebar()}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenu(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[#013b30] text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="lg:hidden p-1.5 rounded bg-white/10 cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-medium text-emerald-200">
              {t.portalTitle} / <strong className="text-white">{t[section]}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 p-0.5 rounded-lg bg-[#012b23] border border-emerald-800">
              <button
                type="button"
                onClick={() => handleLangChange('en')}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  lang === 'en' ? 'bg-[#00a878] text-white' : 'text-emerald-200'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => handleLangChange('bn')}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  lang === 'bn' ? 'bg-[#00a878] text-white' : 'text-emerald-200'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleSectionChange('deposithistory')}
              className="px-3 py-1.5 rounded-lg border border-emerald-400/25 bg-[#024d3f] text-xs font-semibold cursor-pointer"
            >
              {t.deposit} ({pendingDeposits.length})
            </button>
            <button
              type="button"
              onClick={() => handleSectionChange('withdrawhistory')}
              className="px-3 py-1.5 rounded-lg border border-emerald-400/25 bg-[#024d3f] text-xs font-semibold cursor-pointer"
            >
              {t.withdraw} ({pendingWithdraws.length})
            </button>
            <div className="rounded-lg bg-[#012b23] px-3 py-1.5 text-xs font-mono font-bold tabular-nums">
              {agent.username} · BDT {fmtMoney(agent.mainBalance)}
            </div>
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={downloadingZip}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-bold text-slate-950 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingZip ? 'Downloading...' : 'Download ZIP'}
            </button>
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t.viewLiveSite}
            </a>
          </div>
        </header>

        <div className="bg-[#024d3f] text-emerald-100 px-4 sm:px-6 py-1.5 text-[11px] flex justify-between">
          <span className="truncate">{siteConfig.marqueeMessage}</span>
          <span className="font-mono shrink-0 ml-3">
            {siteConfig.maintenanceMode ? t.maintOn : t.siteLive}
          </span>
        </div>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto space-y-5">
          {!firebaseUser && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    {lang === 'bn'
                      ? 'ক্লাউড ডাটাবেজ সংযুক্ত নেই (শুধুমাত্র লোকাল পাসওয়ার্ড সেশন চালু)'
                      : 'Cloud Firestore Sync Disconnected (Local Agent Session Only)'}
                  </p>
                  <p className="text-amber-800 mt-0.5">
                    {lang === 'bn'
                      ? 'Google বা Firebase দিয়ে তৈরি সব ইউজার আইডি, ডিপোজিট ও লাইভ সেটিংস দেখতে ও ম্যানেজ করতে Google অ্যাডমিন কানেক্ট করুন।'
                      : 'Connect Google Admin (asadbdcom50@gmail.com) to load & manage all Cloud/Google player IDs, deposits, and live site settings.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loginBusy}
                onClick={handleAdminGoogleClick}
                className="px-3.5 py-2 rounded-lg bg-[#013b30] hover:bg-[#025545] disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#14d8b4]" />
                <span>
                  {loginBusy
                    ? lang === 'bn'
                      ? 'সংযুক্ত হচ্ছে...'
                      : 'Connecting...'
                    : lang === 'bn'
                      ? 'Google অ্যাডমিন কানেক্ট করুন'
                      : 'Connect Google Admin'}
                </span>
              </button>
            </div>
          )}
          {notice && (
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
                notice.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {notice.text}
            </div>
          )}
          {renderSection()}
        </main>
      </div>

      {/* Modals */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl overflow-hidden border border-slate-200 my-8">
            <div className="bg-[#013b30] px-5 py-3 text-white flex items-center justify-between">
              <h3 className="text-sm font-semibold">
                {modal === 'editUser'
                  ? `Manage User: ${editUserTarget?.username}`
                  : modal === 'addBank'
                  ? editingBankId
                    ? 'Edit Payment Account'
                    : 'Add Payment Account (Personal / Agent)'
                  : modal === 'companyForm'
                  ? editingCompanyId
                    ? 'Edit Payment Company'
                    : 'Add Payment Company'
                  : modal === 'bannerForm'
                  ? editingBannerId
                    ? 'Edit Banner'
                    : 'Add Banner'
                  : modal === 'productForm'
                  ? editingProductId
                    ? 'Edit Game / Product'
                    : 'Add Game / Product'
                  : modal === 'providerForm'
                  ? `API Configuration: ${editingProvider?.name || ''}`
                  : modal === 'noticeForm'
                  ? editingNoticeId
                    ? 'Edit Notice'
                    : 'Add Notice'
                  : modal === 'planForm'
                  ? editingPlanId
                    ? 'Edit Investment Plan'
                    : 'Add Investment Plan'
                  : 'Add Agent Main Balance'}
              </h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal === 'editUser' && editUserTarget && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (editUserTarget.uid.startsWith('usr_') && onUpdateBackendUserControl) {
                    const res = await onUpdateBackendUserControl(editUserTarget.uid, {
                      status: euStatus,
                      creditRef: Number(euCredit) || 0,
                      exposureLimit: Number(euExpLimit) || 100000,
                    });
                    setModal(null);
                    showNotice(
                      res.ok,
                      res.ok
                        ? `Updated ${editUserTarget.username} controls.`
                        : res.error || 'Failed to update user controls.'
                    );
                    return;
                  }
                  if (!firebaseUser) {
                    setModal(null);
                    showNotice(false, 'Connect Google Admin at the top bar to manage Cloud/Firebase user accounts.');
                    return;
                  }
                  await adminUpdateUserControl(actor, editUserTarget.uid, {
                    status: euStatus,
                    vipLevel: Number(euVip) || 1,
                    creditRef: Number(euCredit) || 0,
                    exposureLimit: Number(euExpLimit) || 100000,
                  });
                  setModal(null);
                  showNotice(true, `Updated ${editUserTarget.username} controls.`);
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Account Status</label>
                  <select
                    value={euStatus}
                    onChange={(e) =>
                      setEuStatus(e.target.value as 'Active' | 'Suspended' | 'Locked')
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="Active">Active</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Locked">Locked</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">VIP Level</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={euVip}
                      onChange={(e) => setEuVip(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Credit Ref</label>
                    <input
                      type="number"
                      min={0}
                      value={euCredit}
                      onChange={(e) => setEuCredit(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Exp. Limit</label>
                    <input
                      type="number"
                      min={0}
                      value={euExpLimit}
                      onChange={(e) => setEuExpLimit(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save User Controls
                </button>
              </form>
            )}

            {modal === 'providerForm' && editingProvider && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminUpsertGameProvider(actor, {
                    ...editingProvider,
                    environment: prvEnv,
                    walletMode: prvWalletMode,
                    apiBaseUrl: prvApiBaseUrl.trim(),
                    operatorId: prvOperatorId.trim(),
                    currency: prvCurrency.trim() || 'BDT',
                    licenseAuthority: prvLicenseAuth.trim(),
                    restrictedCountries: prvRestricted.trim(),
                    commercialLicenseVerified: prvLicenseVerified,
                    jurisdictionApproved: prvJurisdictionApproved,
                    officialApiApproved: prvApiApproved,
                    enabled: prvEnabled,
                    connectionStatus: !prvEnabled
                      ? 'Disconnected'
                      : editingProvider.connectionStatus === 'Connected' &&
                        prvLicenseVerified &&
                        prvApiApproved
                      ? 'Connected'
                      : 'Not Configured',
                  });
                  setModal(null);
                  showNotice(true, `Updated ${editingProvider.name} configuration.`);
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 space-y-1">
                  <p className="font-bold">
                    Server Secret Keys (Optional now — add to backend Secrets later):
                  </p>
                  <p className="font-mono text-[10px]">
                    {(PROVIDER_INTEGRATION_PACKAGES[editingProvider.id]?.envKeyNames || []).join(', ')}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Environment</label>
                    <select
                      value={prvEnv}
                      onChange={(e) => setPrvEnv(e.target.value as 'Sandbox' | 'Production')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <option value="Sandbox">Sandbox / UAT</option>
                      <option value="Production">Production</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Wallet Mode</label>
                    <select
                      value={prvWalletMode}
                      onChange={(e) => setPrvWalletMode(e.target.value as 'Seamless' | 'Transfer')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <option value="Seamless">Seamless Wallet</option>
                      <option value="Transfer">Transfer Wallet</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Official API Base URL (HTTPS) *</label>
                  <input
                    required
                    value={prvApiBaseUrl}
                    onChange={(e) => setPrvApiBaseUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Public Operator / Entity ID</label>
                    <input
                      value={prvOperatorId}
                      onChange={(e) => setPrvOperatorId(e.target.value)}
                      placeholder="Public identifier only"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Currency</label>
                    <input
                      value={prvCurrency}
                      onChange={(e) => setPrvCurrency(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">License Authority</label>
                  <input
                    value={prvLicenseAuth}
                    onChange={(e) => setPrvLicenseAuth(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Restricted Countries</label>
                  <input
                    value={prvRestricted}
                    onChange={(e) => setPrvRestricted(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
                  <p className="font-bold text-slate-800">
                    Compliance Verification (Secrets stay on server .env)
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prvEnabled}
                      onChange={(e) => setPrvEnabled(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Enable Provider on User Panel</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prvLicenseVerified}
                      onChange={(e) => setPrvLicenseVerified(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Commercial B2B License Signed &amp; Verified</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prvJurisdictionApproved}
                      onChange={(e) => setPrvJurisdictionApproved(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Target Jurisdiction &amp; Geo-Compliance Approved</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prvApiApproved}
                      onChange={(e) => setPrvApiApproved(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Official Provider API / UAT Approval Completed</span>
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save Provider Configuration
                </button>
              </form>
            )}

            {modal === 'productForm' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const isNew = !editingProductId;
                  const existing = editingProductId
                    ? products.find((x) => x.id === editingProductId)
                    : undefined;
                  await adminUpsertProduct(
                    actor,
                    {
                      id: editingProductId || `prd-${Date.now()}`,
                      title: prdTitle.trim(),
                      zhTitle: prdZhTitle.trim(),
                      provider: prdProvider.trim() || 'AG Open Platform',
                      providerId: prdProviderId.trim() || 'ag-open-platform',
                      gameCode: prdGameCode.trim() || prdAgGameId.trim(),
                      agGameId: prdAgGameId.trim() || prdGameCode.trim(),
                      officialGameId: prdOfficialGameId.trim(),
                      category: prdCategory,
                      price: Math.max(0, Number(prdPrice) || 50),
                      description: prdDesc.trim(),
                      imageUrl: prdImgUrl.trim(),
                      badge: prdBadge.trim(),
                      rtp: prdRtp.trim() || '97.0%',
                      featured: prdFeatured,
                      isLive: prdIsLive,
                      launchMode: prdLaunchMode,
                      accentFrom: existing?.accentFrom || '#0f766e',
                      accentTo: existing?.accentTo || '#042f2e',
                      artType: existing?.artType || 'money',
                      active: prdActive,
                    },
                    isNew
                  );
                  setModal(null);
                  showNotice(true, `Game ${prdTitle} saved & synced live!`);
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Game / Product Name *</label>
                  <input
                    required
                    value={prdTitle}
                    onChange={(e) => setPrdTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Licensed Provider *</label>
                    <select
                      value={prdProviderId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPrdProviderId(val);
                        const match = gameProviders.find((gp) => gp.id === val);
                        if (match) setPrdProvider(match.name);
                      }}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      {gameProviders.map((gp) => (
                        <option key={gp.id} value={gp.id}>
                          {gp.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Category *</label>
                    <select
                      value={prdCategory}
                      onChange={(e) => setPrdCategory(e.target.value as GameCategory)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      {[...OFFICIAL_CATEGORIES, 'Hot Games', 'Slot', 'Casino', 'Cricket', 'Crash', 'Table', 'Fishing'].map(
                        (c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">AG Game ID (gameId)</label>
                    <input
                      value={prdAgGameId}
                      onChange={(e) => {
                        setPrdAgGameId(e.target.value);
                        setPrdGameCode(e.target.value);
                      }}
                      placeholder="e.g. AG_PG_MahjongWays"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Official ID (ID)</label>
                    <input
                      value={prdOfficialGameId}
                      onChange={(e) => setPrdOfficialGameId(e.target.value)}
                      placeholder="e.g. 65"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Chinese Title (Optional)</label>
                    <input
                      value={prdZhTitle}
                      onChange={(e) => setPrdZhTitle(e.target.value)}
                      placeholder="e.g. 麻将胡了"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Launch Mode</label>
                    <select
                      value={prdLaunchMode}
                      onChange={(e) =>
                        setPrdLaunchMode(e.target.value as 'Official API' | 'Platform Catalog')
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <option value="Official API">Official API</option>
                      <option value="Platform Catalog">Platform Catalog</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Min Stake (BDT)</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={prdPrice}
                      onChange={(e) => setPrdPrice(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Badge</label>
                    <input
                      value={prdBadge}
                      onChange={(e) => setPrdBadge(e.target.value)}
                      placeholder="HOT / LIVE"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">RTP</label>
                    <input
                      value={prdRtp}
                      onChange={(e) => setPrdRtp(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Image URL (https://)</label>
                  <input
                    value={prdImgUrl}
                    onChange={(e) => setPrdImgUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={prdDesc}
                    onChange={(e) => setPrdDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prdActive}
                      onChange={(e) => setPrdActive(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Active</span>
                  </label>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prdFeatured}
                      onChange={(e) => setPrdFeatured(e.target.checked)}
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span>Featured</span>
                  </label>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prdIsLive}
                      onChange={(e) => setPrdIsLive(e.target.checked)}
                      className="w-4 h-4 accent-red-600"
                    />
                    <span>Live Game</span>
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save Game / Product
                </button>
              </form>
            )}

            {modal === 'noticeForm' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const isNew = !editingNoticeId;
                  await adminUpsertNotice(
                    actor,
                    {
                      id: editingNoticeId || `ntc-${Date.now()}`,
                      title: ntcTitle.trim(),
                      message: ntcMessage.trim(),
                      messageBn: ntcMessageBn.trim(),
                      level: ntcLevel,
                      active: ntcActive,
                    },
                    isNew
                  );
                  setModal(null);
                  showNotice(true, 'Notice published & synced live!');
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Notice Title *</label>
                  <input
                    required
                    value={ntcTitle}
                    onChange={(e) => setNtcTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Level</label>
                  <select
                    value={ntcLevel}
                    onChange={(e) => setNtcLevel(e.target.value as 'info' | 'promo' | 'alert')}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="info">Info</option>
                    <option value="promo">Promo</option>
                    <option value="alert">Alert</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Message (English) *</label>
                  <textarea
                    required
                    rows={2}
                    value={ntcMessage}
                    onChange={(e) => setNtcMessage(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Message (বাংলা Optional)</label>
                  <textarea
                    rows={2}
                    value={ntcMessageBn}
                    onChange={(e) => setNtcMessageBn(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ntcActive}
                    onChange={(e) => setNtcActive(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Active (Show on User Panel)</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save Notice
                </button>
              </form>
            )}

            {modal === 'planForm' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const isNew = !editingPlanId;
                  await adminUpsertInvestmentPlan(
                    actor,
                    {
                      id: editingPlanId || `pln-${Date.now()}`,
                      name: plnName.trim(),
                      description: plnDesc.trim(),
                      minAmount: Math.max(1, Number(plnMin) || 500),
                      maxAmount: Math.max(1, Number(plnMax) || 50000),
                      dailyReturnPct: Math.max(0.1, Number(plnRoi) || 2),
                      durationDays: Math.max(1, Number(plnDays) || 15),
                      imageUrl: plnImgUrl.trim(),
                      active: plnActive,
                    },
                    isNew
                  );
                  setModal(null);
                  showNotice(true, `Investment plan ${plnName} saved!`);
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Plan Name *</label>
                  <input
                    required
                    value={plnName}
                    onChange={(e) => setPlnName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Min Amount (BDT)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={plnMin}
                      onChange={(e) => setPlnMin(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Max Amount (BDT)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={plnMax}
                      onChange={(e) => setPlnMax(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Daily Return (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={100}
                      required
                      value={plnRoi}
                      onChange={(e) => setPlnRoi(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Duration (Days)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={plnDays}
                      onChange={(e) => setPlnDays(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Image URL (optional)</label>
                  <input
                    value={plnImgUrl}
                    onChange={(e) => setPlnImgUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={plnDesc}
                    onChange={(e) => setPlnDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plnActive}
                    onChange={(e) => setPlnActive(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Active (Enabled for Users)</span>
                </label>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save Plan
                </button>
              </form>
            )}

            {modal === 'companyForm' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = pmcName.trim();
                  if (!name) return;
                  const existing = editingCompanyId
                    ? paymentCompanies.find((c) => c.id === editingCompanyId)
                    : undefined;
                  const res = await adminUpsertPaymentCompany(
                    actor,
                    {
                      id:
                        editingCompanyId ||
                        `pm-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
                      name,
                      code:
                        pmcCode.trim().toUpperCase() ||
                        name.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 12) ||
                        'CUSTOM',
                      logoUrl: pmcLogoUrl.trim(),
                      accentColor: pmcAccentColor.trim() || '#0F766E',
                      categoryType: pmcCategoryType,
                      supportsPersonal: pmcSupportsPersonal,
                      supportsAgent: pmcSupportsAgent,
                      sortOrder: Math.max(0, Number(pmcSortOrder) || 10),
                      active: pmcActive,
                      instructions: pmcInstructions.trim(),
                      createdAt: existing?.createdAt,
                    },
                    !editingCompanyId
                  );
                  if (res.ok) {
                    await onRefreshPaymentConfig?.();
                    setModal(null);
                    showNotice(true, `${name} payment company saved & synced live!`);
                  } else {
                    showNotice(false, res.error || 'Could not save payment company.');
                  }
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <PaymentCompanyLogo
                    name={pmcName || 'PM'}
                    logoUrl={pmcLogoUrl}
                    accentColor={pmcAccentColor}
                    className="w-10 h-10"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">
                      {pmcName || 'New Payment Company'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {pmcCategoryType} ·{' '}
                      {[
                        pmcSupportsPersonal ? 'Personal' : null,
                        pmcSupportsAgent ? 'Agent' : null,
                      ]
                        .filter(Boolean)
                        .join(' & ') || 'No Mode Selected'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Company Name *</label>
                    <input
                      required
                      value={pmcName}
                      onChange={(e) => {
                        setPmcName(e.target.value);
                        if (!editingCompanyId && !pmcCode) {
                          setPmcCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10));
                        }
                      }}
                      placeholder="e.g. bKash, Trust Bank, USDT"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Short Code</label>
                    <input
                      value={pmcCode}
                      onChange={(e) => setPmcCode(e.target.value.toUpperCase())}
                      placeholder="BKASH"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Method Type</label>
                    <select
                      value={pmcCategoryType}
                      onChange={(e) =>
                        setPmcCategoryType(
                          e.target.value as 'Mobile Wallet' | 'Bank Transfer' | 'Crypto / Other'
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <option value="Mobile Wallet">Mobile Wallet</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Crypto / Other">Crypto / Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Display Order</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      value={pmcSortOrder}
                      onChange={(e) => setPmcSortOrder(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_92px] gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Company Logo URL (Optional)</label>
                    <input
                      value={pmcLogoUrl}
                      onChange={(e) => setPmcLogoUrl(e.target.value)}
                      placeholder="https://example.com/logo.png"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Color</label>
                    <input
                      type="color"
                      value={pmcAccentColor}
                      onChange={(e) => setPmcAccentColor(e.target.value)}
                      className="w-full h-[34px] rounded-lg border border-slate-200 p-1 cursor-pointer"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Default Payment Instructions</label>
                  <textarea
                    rows={2}
                    value={pmcInstructions}
                    onChange={(e) => setPmcInstructions(e.target.value)}
                    placeholder="e.g. Send Money to Personal or Cash Out to Agent, then enter TrxID."
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pmcSupportsPersonal}
                      onChange={(e) => setPmcSupportsPersonal(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Personal</span>
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pmcSupportsAgent}
                      onChange={(e) => setPmcSupportsAgent(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Agent</span>
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pmcActive}
                      onChange={(e) => setPmcActive(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Active Live</span>
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  {editingCompanyId ? 'Save Company Changes' : 'Create Payment Company'}
                </button>
              </form>
            )}

            {modal === 'addBank' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const existing = editingBankId
                    ? banks.find((x) => x.id === editingBankId)
                    : undefined;
                  const res = await adminUpsertBank(actor, {
                    id: editingBankId || `bk-${Date.now()}`,
                    companyId: nbCompanyId || undefined,
                    category: nbCat,
                    bankName: nbName.trim(),
                    channelType: nbChannel,
                    accountName: nbAccName.trim() || `${nbName.trim()} ${nbChannel}`,
                    accountNumber: nbNum.trim(),
                    logoUrl: nbLogoUrl.trim() || undefined,
                    instructions: nbInstructions.trim() || undefined,
                    active: nbActive,
                    createdAt: existing?.createdAt || new Date().toISOString(),
                  });
                  if (res.ok) {
                    await onRefreshPaymentConfig?.();
                    setNbNum('');
                    setModal(null);
                    showNotice(
                      true,
                      `${nbName} (${nbChannel}) ${editingBankId ? 'updated' : 'added'} & synced live to Deposit/Withdraw.`
                    );
                  } else {
                    showNotice(false, res.error || 'Could not save payment account.');
                  }
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Category *</label>
                    <select
                      value={nbCat}
                      onChange={(e) => setNbCat(e.target.value as 'Deposit' | 'Withdrawal')}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <option value="Deposit">Deposit</option>
                      <option value="Withdrawal">Withdrawal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Payment Type *</label>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
                      {(['Personal', 'Agent'] as const).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => {
                            setNbChannel(ch);
                            const prevOther = ch === 'Agent' ? 'Personal' : 'Agent';
                            if (
                              !nbAccName.trim() ||
                              nbAccName.trim() === `${nbName} ${prevOther}`
                            ) {
                              setNbAccName(`${nbName} ${ch}`);
                            }
                          }}
                          className={`py-1 rounded font-bold cursor-pointer ${
                            nbChannel === ch
                              ? 'bg-[#013b30] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Payment Company *</label>
                  <select
                    value={nbCompanyId || '__custom__'}
                    onChange={(e) => {
                      const chosenId = e.target.value;
                      if (chosenId === '__custom__') {
                        setNbCompanyId('');
                        return;
                      }
                      const comp = paymentCompanies.find((c) => c.id === chosenId);
                      setNbCompanyId(chosenId);
                      if (comp) {
                        setNbName(comp.name);
                        setNbAccName(`${comp.name} ${nbChannel}`);
                        if (comp.logoUrl && !nbLogoUrl) setNbLogoUrl(comp.logoUrl);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    {paymentCompanies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.categoryType || 'Mobile Wallet'})
                      </option>
                    ))}
                    <option value="__custom__">Other / Custom Payment Name...</option>
                  </select>
                </div>

                {!nbCompanyId && (
                  <div>
                    <label className="block font-semibold mb-1">Custom Company Name *</label>
                    <input
                      required
                      value={nbName}
                      onChange={(e) => setNbName(e.target.value)}
                      placeholder="e.g. Dutch-Bangla Bank"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Account Label / Name *</label>
                    <input
                      required
                      value={nbAccName}
                      onChange={(e) => setNbAccName(e.target.value)}
                      placeholder={`${nbName} ${nbChannel}`}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Account / Wallet Number *</label>
                    <input
                      required
                      value={nbNum}
                      onChange={(e) => setNbNum(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Account Instructions (Optional)</label>
                  <textarea
                    rows={2}
                    value={nbInstructions}
                    onChange={(e) => setNbInstructions(e.target.value)}
                    placeholder="Specific instructions shown to users for this number..."
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Custom Logo URL Override (Optional)</label>
                  <input
                    value={nbLogoUrl}
                    onChange={(e) => setNbLogoUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nbActive}
                    onChange={(e) => setNbActive(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>Active (Show live on website)</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  {editingBankId ? 'Save Account Changes' : 'Save & Publish Account'}
                </button>
              </form>
            )}

            {modal === 'bannerForm' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await adminUpsertBanner(actor, {
                    id: editingBannerId || `ban-${Date.now()}`,
                    kicker: nbanCat.toUpperCase(),
                    headline: nbanTitle.trim(),
                    subline: nbanSub.trim() || 'INSTANT PLAY & FAST WITHDRAWAL',
                    badge: nbanCat.toUpperCase(),
                    theme: nbanTheme,
                    imageUrl: nbanUrl.trim() || undefined,
                    category: nbanCat,
                    active: true,
                  });
                  setModal(null);
                  showNotice(true, 'Banner published & synced to live site.');
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Title</label>
                  <input
                    required
                    value={nbanTitle}
                    onChange={(e) => setNbanTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Subtitle</label>
                  <input
                    value={nbanSub}
                    onChange={(e) => setNbanSub(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Category</label>
                    <select
                      value={nbanCat}
                      onChange={(e) => setNbanCat(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="Sports">Sports</option>
                      <option value="Casino">Casino</option>
                      <option value="Promotional">Promotional</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Theme</label>
                    <select
                      value={nbanTheme}
                      onChange={(e) =>
                        setNbanTheme(e.target.value as 'emerald' | 'gold' | 'crimson' | 'teal')
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="emerald">Emerald</option>
                      <option value="gold">Gold</option>
                      <option value="crimson">Crimson</option>
                      <option value="teal">Teal</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Image URL (optional)</label>
                  <input
                    value={nbanUrl}
                    onChange={(e) => setNbanUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Save Banner
                </button>
              </form>
            )}

            {modal === 'topUp' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const amt = Number(topUpAmt);
                  if (amt > 0) {
                    await adminTopUpBalance(actor, amt);
                    setModal(null);
                    showNotice(true, `Added BDT ${amt.toFixed(2)} to Agent Main Balance.`);
                  }
                }}
                className="p-5 space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold mb-1">Amount (BDT)</label>
                  <input
                    type="number"
                    min={1}
                    value={topUpAmt}
                    onChange={(e) => setTopUpAmt(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#013b30] text-white font-semibold cursor-pointer"
                >
                  Confirm Top-Up
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
