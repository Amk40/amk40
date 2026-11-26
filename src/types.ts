export type Language = 'English' | 'Bangla';

export type LegacyGameCategory =
  | 'Hot Games'
  | 'Slot'
  | 'Casino'
  | 'Cricket'
  | 'Crash'
  | 'Table'
  | 'Fishing';

export type OfficialGameCategory =
  | 'Live Casino Games'
  | 'Slot Games'
  | 'Sports Betting Games'
  | 'Live Sports'
  | 'Roulette'
  | 'Blackjack'
  | 'Baccarat'
  | 'Poker'
  | 'Fishing Games'
  | 'Crash Games'
  | 'Arcade Games'
  | 'Table Games'
  | 'Card Games'
  | 'Lottery Games';

export type GameCategory = OfficialGameCategory | LegacyGameCategory;

export type PageRoute =
  | 'home'
  | 'signup'
  | 'deposit'
  | 'withdraw'
  | 'deposit-history'
  | 'withdraw-history'
  | 'refer'
  | 'turnover'
  | 'bonus'
  | 'investments'
  | 'profile'
  | 'bets-history'
  | 'profit-loss'
  | 'account-statement'
  | 'promotions'
  | 'vip';

export type BuiltinBankMethod = 'Bkash' | 'Nagad' | 'Rocket' | 'Upay' | 'Bank Transfer';

export type BankMethod = string;

export type PaymentChannelType = 'Personal' | 'Agent';

export interface UserProfile {
  id: string;
  uid: string;
  username: string;
  email: string;
  mobile: string;
  phoneVerified?: boolean;
  dateOfBirth: string;
  referCode: string;
  ownReferCode: string;
  exp: number;
  vipLevel: number;
  balance: number;
  creditRef: number;
  exposure: number;
  exposureLimit: number;
  commission: number;
  status: 'Active' | 'Suspended' | 'Locked';
  role: 'user';
  createdAt: string;
  updatedAt?: string;
}

export interface EWallet {
  id: string;
  uid: string;
  username: string;
  bank: BankMethod;
  accountNumber: string;
  accountName?: string;
  createdAt?: string;
}

export interface DepositRecord {
  id: string;
  uid: string;
  trxId: string;
  date: string;
  createdAt: string;
  type: 'deposit' | 'withdrawal';
  playerId: string;
  username: string;
  bank: BankMethod;
  channelType?: PaymentChannelType;
  accountType: string;
  accountNumber: string;
  senderNumber: string;
  amount: number;
  bonusAmount?: number;
  promo?: string;
  status: 'Completed' | 'Pending' | 'Rejected';
  remark: string;
  processedBy?: string;
  processedAt?: string;
}

export interface StatementEntry {
  id: string;
  uid: string;
  username: string;
  date: string;
  kind: 'Debits' | 'Credits';
  amount: number;
  balanceAfter: number;
  remark: string;
  createdAt?: string;
}

export interface BetHistoryEntry {
  id: string;
  uid: string;
  betId: string;
  playerId: string;
  username: string;
  productId?: string;
  date: string;
  placedAt: string;
  sport: 'Cricket' | 'Soccer' | 'Tennis' | 'Casino';
  eventName: string;
  market: string;
  selection: string;
  betType: 'Back' | 'Lay' | 'Casino';
  odds: number;
  gameTitle: string;
  provider: string;
  stake: number;
  liability: number;
  potentialProfit: number;
  payout: number;
  net: number;
  status: 'Active' | 'Won' | 'Lost';
  ipAddress: string;
}

export interface TurnoverRecord {
  id: string;
  uid: string;
  username: string;
  title: string;
  type: 'Cash' | 'Bonus';
  targetAmount: number;
  completedAmount: number;
  status: 'Active' | 'Completed';
  claimed: boolean;
  createdAt?: string;
}

export interface GameItem {
  id: string;
  title: string;
  zhTitle?: string;
  provider: string;
  providerId?: string;
  gameCode?: string;
  agGameId?: string;
  officialGameId?: string;
  agCategoryCode?: string;
  agType?: string;
  category: GameCategory;
  description?: string;
  price: number;
  imageUrl?: string;
  badge?: string;
  accentFrom: string;
  accentTo: string;
  artType:
    | 'money'
    | 'ace'
    | 'gems'
    | 'bounty'
    | 'boxing'
    | 'crazy777'
    | 'aviator'
    | 'updown'
    | 'gems2'
    | 'evo'
    | 'sexy'
    | 'topthree'
    | 'dragontiger'
    | 'megawheel'
    | 'sicbo'
    | 'cricket'
    | 'fishing'
    | 'provider';
  rtp?: string;
  featured?: boolean;
  isLive?: boolean;
  launchMode?: 'Official API' | 'Platform Catalog';
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type ProviderConnectionStatus =
  | 'Connected'
  | 'Not Configured'
  | 'Disconnected';

export interface GameProviderPackageSpec {
  officialDocsUrl: string;
  integrationRequirements: string[];
  commercialLicenseInfo: string;
  apiAccessChecklist: string[];
  gameLaunchSpec: string;
  walletIntegrationSpec: string;
  technicalSupportChannel: string;
  envKeyNames: string[];
}

export interface GameProviderConfig {
  id: string;
  name: string;
  code: string;
  enabled: boolean;
  environment: 'Sandbox' | 'Production';
  walletMode: 'Seamless' | 'Transfer';
  apiBaseUrl: string;
  operatorId: string;
  currency: string;
  supportedCategories: OfficialGameCategory[];
  commercialLicenseVerified: boolean;
  jurisdictionApproved: boolean;
  officialApiApproved: boolean;
  licenseAuthority: string;
  restrictedCountries: string;
  connectionStatus: ProviderConnectionStatus;
  lastTestedAt?: string;
  lastLatencyMs?: number;
  lastStatusMessage?: string;
  accentColor: string;
  updatedAt?: string;
}

export interface GameCategoryConfig {
  id: string;
  name: OfficialGameCategory;
  slug: string;
  enabled: boolean;
  sortOrder: number;
  description: string;
  iconKey: string;
  updatedAt?: string;
}

export interface ApiErrorLogEntry {
  id: string;
  providerId: string;
  providerName: string;
  endpoint: string;
  errorCode: string;
  message: string;
  httpStatus: number;
  latencyMs?: number;
  actorUid?: string;
  createdAt: string;
}

export interface RecentlyPlayedEntry {
  id: string;
  uid: string;
  gameId: string;
  gameTitle: string;
  provider: string;
  providerId?: string;
  category: string;
  artType: GameItem['artType'];
  accentFrom: string;
  accentTo: string;
  playedAt: string;
}

export interface GameSessionRecord {
  id: string;
  uid: string;
  username: string;
  gameId: string;
  gameTitle: string;
  providerId: string;
  providerName: string;
  category: string;
  launchStatus: 'Authorized' | 'Blocked - Missing API/License' | 'Error';
  reason: string;
  createdAt: string;
}

export interface BackendProviderEnvStatus {
  providerId: string;
  providerName: string;
  envKeys: { name: string; configured: boolean }[];
  allSecretsConfigured: boolean;
}

export interface NoticeItem {
  id: string;
  title: string;
  message: string;
  messageBn?: string;
  level: 'info' | 'promo' | 'alert';
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InvestmentPlan {
  id: string;
  name: string;
  description?: string;
  minAmount: number;
  maxAmount: number;
  dailyReturnPct: number;
  durationDays: number;
  imageUrl?: string;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserInvestment {
  id: string;
  uid: string;
  username: string;
  planId: string;
  planName: string;
  amount: number;
  dailyReturnPct: number;
  durationDays: number;
  totalReturnPaid: number;
  status: 'Pending' | 'Active' | 'Completed' | 'Rejected';
  createdAt: string;
  updatedAt?: string;
}

export type AuditAction =
  | 'DEPOSIT_APPROVE'
  | 'DEPOSIT_REJECT'
  | 'WITHDRAW_APPROVE'
  | 'WITHDRAW_REJECT'
  | 'BANKING_ADJUST'
  | 'BET_SETTLE'
  | 'INVESTMENT_APPROVE'
  | 'INVESTMENT_ROI'
  | 'USER_STATUS'
  | 'CONFIG_UPDATE'
  | 'PROVIDER_UPDATE'
  | 'CATEGORY_UPDATE'
  | 'API_TEST';

export interface AuditLogEntry {
  id: string;
  action: AuditAction;
  actorUid: string;
  actorEmail: string;
  targetUid?: string;
  targetUsername?: string;
  amount?: number;
  beforeBalance?: number;
  afterBalance?: number;
  remark: string;
  createdAt: string;
}

export interface TopWinnerItem {
  id: string;
  category: 'SLOTS' | 'CASINO' | 'CRASH' | 'TABLE';
  gameTitle: string;
  maskedUser: string;
  timestamp: string;
  amount: number;
  artType: GameItem['artType'];
}

export interface PromoBanner {
  id: string;
  kicker: string;
  headline: string;
  subline: string;
  badge: string;
  theme: 'emerald' | 'gold' | 'crimson' | 'teal';
  imageUrl?: string;
  category?: string;
  active: boolean;
  updatedAt?: string;
}

export interface PaymentCompanyConfig {
  id: string;
  name: string;
  code: string;
  logoUrl?: string;
  accentColor?: string;
  categoryType?: 'Mobile Wallet' | 'Bank Transfer' | 'Crypto / Other';
  supportsPersonal: boolean;
  supportsAgent: boolean;
  sortOrder: number;
  active: boolean;
  instructions?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminBankAccount {
  id: string;
  companyId?: string;
  bankName: BankMethod;
  category: 'Deposit' | 'Withdrawal';
  channelType?: PaymentChannelType;
  accountName: string;
  accountNumber: string;
  logoUrl?: string;
  instructions?: string;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AutoDepositSettings {
  appConnected: boolean;
  deviceName: string;
  simSlot: string;
  minAmount: number;
  maxAmount: number;
  autoApproveLimit: number;
}

export interface AgentProfile {
  uid: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  primaryNumber: string;
  timeZone: string;
  mainBalance: number;
  referralCode: string;
}

export interface UnifiedSiteConfig {
  siteName: string;
  logoUrl?: string;
  domain: string;
  copyrightYear: string;
  marqueeMessage: string;
  marqueeMessageBn: string;
  promoBannerTitle: string;
  maintenanceMode: boolean;
  whatsappNumber: string;
  telegramLink: string;
  supportEmail: string;
  facebookLink: string;
  minDeposit?: number;
  maxDeposit?: number;
}
