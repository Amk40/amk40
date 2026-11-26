import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  Gift,
  Info,
  Share2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  BetHistoryEntry,
  InvestmentPlan,
  PromoBanner,
  StatementEntry,
  TurnoverRecord,
  UnifiedSiteConfig,
  UserInvestment,
  UserProfile,
} from '../types';
import { isSafeHttpUrl } from '../services/firestoreService';
import { QRCodeSvg } from './BrandLogo';

/* 1. Referral Full Page */
export function ReferralView({
  siteConfig,
  referCode,
  todayCommission,
  monthCommission,
  onBack,
  onToast,
}: {
  siteConfig: UnifiedSiteConfig;
  referCode: string;
  todayCommission: number;
  monthCommission: number;
  onBack: () => void;
  onToast: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'Commission' | 'Bonus' | 'Redeem Report' | 'Redeem History'>('Commission');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(referCode);
    setCopied(true);
    onToast(`Copied referral code ${referCode}`);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">Referral Program</h1>
      </div>

      {/* Sub tabs */}
      <div className="bg-[#083f3c] grid grid-cols-4 border-b border-white/10">
        {(['Commission', 'Bonus', 'Redeem Report', 'Redeem History'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSubTab(tab)}
            className={`py-2.5 text-[11px] sm:text-xs font-semibold border-b-2 cursor-pointer transition-colors ${
              subTab === tab
                ? 'border-white text-white bg-white/10'
                : 'border-transparent text-teal-200/75'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="max-w-3xl mx-auto p-4 space-y-4">
        {subTab === 'Commission' ? (
          <>
            <p className="text-center text-xs sm:text-sm font-bold text-[#14b8a6] leading-relaxed px-2">
              Share your amazing experience with us to your friends Now! Both of you will
              get the bonus when your friend sign up using the code stated below.
            </p>

            <div className="flex justify-center">
              <div className="p-3 bg-white rounded-xl shadow-lg">
                <QRCodeSvg value={`${siteConfig.domain}/?ref=${referCode}`} size={190} />
              </div>
            </div>

            <div className="flex items-center gap-2 max-w-md mx-auto">
              <div className="flex-1 h-10 px-3 rounded-lg bg-[#141a1d] border border-white/15 flex items-center font-mono text-sm font-bold">
                {referCode}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="h-10 px-4 rounded-lg bg-[#141a1d] border border-white/15 hover:border-[#14b8a6] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>Copy</span>
              </button>
            </div>

            <div className="max-w-md mx-auto">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${window.location.origin}/?ref=${referCode}`);
                  onToast('Referral link copied to share!');
                }}
                className="w-full h-10 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Now</span>
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-1">Today Commission</p>
                <div className="h-10 px-3 rounded-lg bg-[#0b7e78] flex items-center font-mono text-sm font-bold tabular-nums">
                  ৳ {todayCommission.toFixed(2)}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-1">This Month Commission</p>
                <div className="h-10 px-3 rounded-lg bg-[#0b7e78] flex items-center font-mono text-sm font-bold tabular-nums">
                  ৳ {monthCommission.toFixed(2)}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-1">Referral Tier</p>
                <div className="grid grid-cols-2 rounded-lg overflow-hidden border border-[#0c8c84]">
                  <div className="h-10 bg-[#0b7e78] px-3 flex items-center justify-center text-xs font-bold">
                    Total
                  </div>
                  <div className="h-10 bg-[#0d1214] px-3 flex items-center justify-center text-xs font-bold tabular-nums">
                    0
                  </div>
                </div>
              </div>
            </div>

            {/* Tier Cards 1, 2, 3 */}
            <div className="space-y-3 pt-1">
              {[
                { tier: 'Referral Tier 1', rate: '1.0%' },
                { tier: 'Referral Tier 2', rate: '0.7%' },
                { tier: 'Referral Tier 3', rate: '0.3%' },
              ].map((t) => (
                <div
                  key={t.tier}
                  className="bg-[#111619] border border-white/10 rounded-xl p-4 flex flex-col items-center relative"
                >
                  <Info className="w-4 h-4 text-teal-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <Crown className="w-7 h-7 text-amber-400 mb-1" />
                  <p className="text-xs font-bold text-slate-300 mb-1.5">{t.tier}</p>
                  <div className="w-36 h-10 rounded-md bg-gradient-to-b from-[#0b817a] to-[#052927] border border-amber-400/50 flex items-center justify-center text-xl font-extrabold text-amber-300">
                    {t.rate}
                  </div>
                  <p className="text-xs font-bold text-slate-200 mt-2">Amount : 0</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="bg-[#111619] border border-white/10 rounded-xl p-8 text-center text-sm text-slate-400">
            No {subTab.toLowerCase()} records available yet.
          </div>
        )}
      </div>
    </div>
  );
}

/* 2. Turnover View (02:15-02:17) */
export function TurnoverView({
  turnovers,
  onBack,
}: {
  turnovers: TurnoverRecord[];
  onBack: () => void;
}) {
  const [tab, setTab] = useState<'Active' | 'Completed'>('Active');
  const activeList = turnovers.filter((t) => t.status === 'Active');
  const completedList = turnovers.filter((t) => t.status === 'Completed');
  const list = tab === 'Active' ? activeList : completedList;

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">Turnover</h1>
      </div>

      <div className="grid grid-cols-2 border-b border-white/10 bg-[#090c0e]">
        <button
          type="button"
          onClick={() => setTab('Active')}
          className={`h-11 text-xs font-bold border-b-2 cursor-pointer ${
            tab === 'Active' ? 'border-[#14b8a6] text-white' : 'border-transparent text-slate-400'
          }`}
        >
          Active ({activeList.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('Completed')}
          className={`h-11 text-xs font-bold border-b-2 cursor-pointer ${
            tab === 'Completed' ? 'border-[#14b8a6] text-white' : 'border-transparent text-slate-400'
          }`}
        >
          Completed ({completedList.length})
        </button>
      </div>

      <div className="max-w-3xl mx-auto p-3.5 space-y-3">
        {list.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400 bg-[#141a1d] rounded-xl border border-white/10">
            No {tab.toLowerCase()} turnover tasks.
          </div>
        ) : (
          list.map((t) => {
            const pct = Math.min(100, (t.completedAmount / t.targetAmount) * 100);
            return (
              <div key={t.id} className="bg-[#181e22] border border-white/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    {t.status === 'Active' ? `In Progress (${t.type})` : `Completed (${t.type})`}
                  </span>
                  {t.claimed && (
                    <span className="px-2.5 py-0.5 rounded bg-emerald-600/30 text-emerald-300 font-bold">
                      Claimed
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs text-slate-300">{t.title}</p>
                  <p className="text-2xl font-black text-white tabular-nums mt-0.5">
                    ৳ {t.targetAmount}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                    <div
                      className="h-full bg-[#14b8a6] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                    <span>
                      {t.completedAmount} / {t.targetAmount}
                    </span>
                    <span>{pct.toFixed(2)}%</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* 3. Bonus Center (02:24, 02:44, 03:00) */
export function BonusCenterView({ onBack }: { onBack: () => void }) {
  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">Bonus_Center</h1>
      </div>

      <div className="max-w-3xl mx-auto p-10 flex flex-col items-center justify-center text-center">
        <Gift className="w-12 h-12 text-[#14b8a6] mb-3" />
        <p className="text-sm font-medium text-slate-400">
          No bonuses available to claim right now.
        </p>
      </div>
    </div>
  );
}

/* 4. My Profile (02:31-02:36) */
export function ProfileView({
  user,
  onBack,
  onUpdateProfile,
  onToast,
}: {
  user: UserProfile;
  onBack: () => void;
  onUpdateProfile: (updates: {
    mobile?: string;
    dateOfBirth?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [mobile, setMobile] = useState(user.mobile);
  const [dob, setDob] = useState(user.dateOfBirth);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await onUpdateProfile({
        mobile: mobile.trim(),
        dateOfBirth: dob,
      });
      if (!res.ok) {
        onToast(res.error || 'Could not update profile.');
        return;
      }
      setEditing(false);
      onToast('Profile updated successfully!');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">My Profile</h1>
      </div>

      <div className="max-w-2xl mx-auto p-4">
        <div className="bg-[#151a1d] border border-white/10 rounded-xl divide-y divide-white/10">
          <div className="px-4 py-3.5 flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-400 shrink-0">User ID</span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-white font-mono text-xs truncate">
                {user.uid}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(user.uid);
                  onToast('User ID copied!');
                }}
                className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-teal-300 cursor-pointer shrink-0"
                aria-label="Copy User ID"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="text-slate-400">User Name</span>
            <span className="font-bold text-white">{user.username}</span>
          </div>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="text-slate-400">Email Address</span>
            <span className="font-bold text-teal-300 font-mono text-xs">
              {user.email || 'Not linked'}
            </span>
          </div>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="text-slate-400">Mobile</span>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white font-mono">{user.mobile || 'Not set'}</span>
              {user.phoneVerified && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                  Verified
                </span>
              )}
            </div>
          </div>
          <div className="px-4 py-3.5 flex items-center justify-between text-sm">
            <span className="text-slate-400">Date of Birth</span>
            <div className="flex items-center gap-3">
              <span className="font-bold text-white font-mono">
                {user.dateOfBirth || 'Not set'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobile(user.mobile);
                  setDob(user.dateOfBirth);
                  setEditing(true);
                }}
                className="px-3.5 py-1 rounded bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer"
              >
                Edit
              </button>
            </div>
          </div>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#12171a] border border-white/15 rounded-2xl overflow-hidden">
            <div className="bg-[#0c8c84] px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Edit Profile</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1">Username</label>
                <input
                  type="text"
                  disabled
                  value={user.username}
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f]/60 border border-white/10 text-slate-400 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white font-mono focus:outline-none focus:border-[#14b8a6]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">Date of Birth</label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white focus:outline-none focus:border-[#14b8a6]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full h-10 rounded-lg bg-[#0c8c84] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* 5. History Views: Account Statement (02:28), Bets History, Profit & Loss */
export function HistoryView({
  mode,
  statements,
  bets,
  onBack,
}: {
  mode: 'account-statement' | 'bets-history' | 'profit-loss';
  statements: StatementEntry[];
  bets: BetHistoryEntry[];
  onBack: () => void;
}) {
  const [openRemarks, setOpenRemarks] = useState<Record<string, boolean>>({ 'st-3': true });

  const toggleRemark = (id: string) => {
    setOpenRemarks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const title =
    mode === 'account-statement'
      ? 'Account Statement'
      : mode === 'bets-history'
      ? 'Bets History'
      : 'Profit & Loss';

  const totalStake = bets.reduce((s, b) => s + b.stake, 0);
  const totalNet = bets.reduce((s, b) => s + b.net, 0);

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">{title}</h1>
      </div>

      <div className="max-w-3xl mx-auto p-3.5 space-y-3">
        {mode === 'account-statement' &&
          statements.map((st) => {
            const expanded = !!openRemarks[st.id];
            return (
              <div
                key={st.id}
                className="bg-white text-slate-900 rounded-lg border border-slate-300 p-3.5 space-y-2"
              >
                <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                  {st.date}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-xs text-slate-500">{st.kind}</p>
                    <p
                      className={`text-sm font-extrabold tabular-nums ${
                        st.kind === 'Debits' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      ({st.amount > 0 ? `+${st.amount.toFixed(2)}` : st.amount.toFixed(2)})
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Balance</p>
                    <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {st.balanceAfter.toFixed(2)}
                    </p>
                  </div>
                </div>
                <div className="pt-1 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => toggleRemark(st.id)}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    <span>Remark</span>
                    {expanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>
                  {expanded && (
                    <p className="text-xs text-slate-700 mt-1 font-medium">{st.remark}</p>
                  )}
                </div>
              </div>
            );
          })}

        {mode === 'bets-history' &&
          bets.map((b) => (
            <div
              key={b.id}
              className="bg-[#151a1d] border border-white/10 rounded-xl p-3.5 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-white">
                  {b.gameTitle} <span className="text-[#14b8a6]">({b.provider})</span>
                </span>
                <span
                  className={`font-extrabold ${
                    b.status === 'Won'
                      ? 'text-emerald-400'
                      : b.status === 'Active'
                      ? 'text-amber-300'
                      : 'text-red-400'
                  }`}
                >
                  {b.status === 'Active' ? 'Open (Live)' : b.status}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 tabular-nums">{b.date}</p>
              <div className="grid grid-cols-3 pt-1 border-t border-white/10 tabular-nums">
                <div>
                  <p className="text-slate-400">Stake</p>
                  <p className="font-bold text-white">৳{b.stake.toFixed(2)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Payout</p>
                  <p className="font-bold text-white">৳{b.payout.toFixed(2)}</p>
                </div>
                <div className="text-right">
                  <p className="text-slate-400">Net</p>
                  <p
                    className={`font-bold ${
                      b.net >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {b.net >= 0 ? `+৳${b.net.toFixed(2)}` : `-৳${Math.abs(b.net).toFixed(2)}`}
                  </p>
                </div>
              </div>
            </div>
          ))}

        {mode === 'profit-loss' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#151a1d] border border-white/10 rounded-xl p-4">
                <p className="text-xs text-slate-400">Total Turnover</p>
                <p className="text-xl font-extrabold text-white tabular-nums mt-1">
                  ৳ {totalStake.toFixed(2)}
                </p>
              </div>
              <div className="bg-[#151a1d] border border-white/10 rounded-xl p-4">
                <p className="text-xs text-slate-400">Net Profit / Loss</p>
                <p
                  className={`text-xl font-extrabold tabular-nums mt-1 ${
                    totalNet >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {totalNet >= 0 ? `+৳ ${totalNet.toFixed(2)}` : `-৳ ${Math.abs(totalNet).toFixed(2)}`}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* 6. Promotions & VIP Views */
export function PromotionsView({
  banners,
  onBack,
  onDeposit,
}: {
  banners: PromoBanner[];
  onBack: () => void;
  onDeposit: () => void;
}) {
  const activeBanners = banners.filter((b) => b.active);
  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">Promotions</h1>
      </div>

      <div className="max-w-4xl mx-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeBanners.map((p) => (
          <div
            key={p.id}
            className="bg-[#151a1d] border border-white/10 rounded-xl p-4 flex flex-col justify-between space-y-3"
          >
            <div>
              {p.imageUrl && (
                <img
                  src={p.imageUrl}
                  alt={p.headline}
                  className="w-full h-28 object-cover rounded-lg mb-3 border border-white/10"
                />
              )}
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                {p.badge}
              </span>
              <h2 className="text-lg font-extrabold text-white mt-2">{p.headline}</h2>
              <p className="text-xs text-slate-300 mt-1">{p.subline}</p>
            </div>
            <button
              type="button"
              onClick={onDeposit}
              className="w-full h-10 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer"
            >
              Claim via Deposit
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VipView({ vipLevel, onBack }: { vipLevel: number; onBack: () => void }) {
  const tiers = [
    { level: 1, name: 'Bronze', rebate: '0.2%', minTurn: '৳0' },
    { level: 2, name: 'Silver', rebate: '0.4%', minTurn: '৳10,000' },
    { level: 3, name: 'Gold', rebate: '0.6%', minTurn: '৳50,000' },
    { level: 4, name: 'Platinum', rebate: '0.8%', minTurn: '৳150,000' },
    { level: 5, name: 'Diamond', rebate: '1.2%', minTurn: '৳500,000' },
  ];

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center gap-3">
        <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold">VIP Club</h1>
      </div>

      <div className="max-w-3xl mx-auto p-4 space-y-4">
        <div className="bg-gradient-to-r from-[#064e4b] to-[#0c8c84] rounded-xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-teal-100">Current Tier</p>
            <h2 className="text-2xl font-black text-amber-300">VIP {vipLevel}</h2>
          </div>
          <Crown className="w-10 h-10 text-amber-300" />
        </div>

        <div className="bg-[#151a1d] border border-white/10 rounded-xl divide-y divide-white/10">
          {tiers.map((t) => (
            <div key={t.level} className="px-4 py-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <Crown className="w-4 h-4 text-amber-400" />
                <span className="font-bold text-white">
                  VIP {t.level} · {t.name}
                </span>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-bold text-[#14b8a6]">Daily Rebate {t.rebate}</p>
                <p className="text-slate-400">Turnover {t.minTurn}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 7. Investment Plans View */
export function InvestmentPlansView({
  plans,
  investments,
  balance,
  isLoggedIn,
  onBack,
  onOpenLogin,
  onSubscribePlan,
  onToast,
}: {
  plans: InvestmentPlan[];
  investments: UserInvestment[];
  balance: number;
  isLoggedIn: boolean;
  onBack: () => void;
  onOpenLogin: () => void;
  onSubscribePlan: (plan: InvestmentPlan, amount: number) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
}) {
  const activePlans = plans.filter((p) => p.active);
  const [selectedPlan, setSelectedPlan] = useState<InvestmentPlan | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleOpenInvest = (plan: InvestmentPlan) => {
    if (!isLoggedIn) {
      onOpenLogin();
      onToast('Please sign in first to invest.');
      return;
    }
    setSelectedPlan(plan);
    setAmountInput(String(plan.minAmount));
  };

  const handleConfirmInvest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || submitting) return;
    const amt = Number(amountInput);
    if (!amt || amt < selectedPlan.minAmount || amt > selectedPlan.maxAmount) {
      onToast(
        `Enter an amount between ৳${selectedPlan.minAmount.toLocaleString()} and ৳${selectedPlan.maxAmount.toLocaleString()}.`
      );
      return;
    }
    if (amt > balance) {
      onToast('Insufficient wallet balance. Please deposit first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onSubscribePlan(selectedPlan, amt);
      if (!res.ok) {
        onToast(res.error || 'Investment request failed.');
      } else {
        onToast(`Investment request for ${selectedPlan.name} (৳${amt}) submitted! Pending Admin approval.`);
        setSelectedPlan(null);
        setAmountInput('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0c1012] text-white pb-24">
      <div className="bg-[#064e4b] px-4 h-12 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-300" />
            <span>Investment Plans</span>
          </h1>
        </div>
        <span className="text-xs font-mono font-bold text-teal-200 tabular-nums">
          Wallet: ৳{balance.toFixed(2)}
        </span>
      </div>

      <div className="max-w-4xl mx-auto p-4 space-y-6">
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-teal-300">
            Active Plans ({activePlans.length})
          </h2>
          {activePlans.length === 0 ? (
            <div className="bg-[#151a1d] border border-white/10 rounded-xl p-8 text-center text-sm text-slate-400">
              No active investment plans available right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePlans.map((plan) => {
                const safeImg = isSafeHttpUrl(plan.imageUrl);
                return (
                  <div
                    key={plan.id}
                    className="bg-[#151a1d] border border-white/10 rounded-xl p-4 flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2.5">
                      {safeImg && (
                        <img
                          src={safeImg}
                          alt={plan.name}
                          className="w-full h-32 object-cover rounded-lg border border-white/10"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold text-white">{plan.name}</h3>
                        <span className="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-xs font-extrabold tabular-nums">
                          +{plan.dailyReturnPct}% / Day
                        </span>
                      </div>
                      {plan.description && (
                        <p className="text-xs text-slate-300 leading-relaxed">{plan.description}</p>
                      )}
                      <div className="grid grid-cols-2 gap-2 text-xs bg-[#0d1214] p-2.5 rounded-lg border border-white/5 tabular-nums">
                        <div>
                          <span className="text-slate-400 block">Min / Max</span>
                          <span className="font-bold text-white">
                            ৳{plan.minAmount.toLocaleString()} - ৳{plan.maxAmount.toLocaleString()}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400 block">Duration</span>
                          <span className="font-bold text-amber-300">{plan.durationDays} Days</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenInvest(plan)}
                      className="w-full h-10 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer transition-colors"
                    >
                      Invest Now
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {isLoggedIn && (
          <div className="space-y-3">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-teal-300">
              My Subscriptions ({investments.length})
            </h2>
            {investments.length === 0 ? (
              <div className="bg-[#151a1d] border border-white/10 rounded-xl p-6 text-center text-xs text-slate-400">
                You have not subscribed to any investment plan yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {investments.map((inv) => (
                  <div
                    key={inv.id}
                    className="bg-[#151a1d] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-bold text-sm text-white">{inv.planName}</p>
                      <p className="text-slate-400 mt-0.5 tabular-nums">
                        Daily {inv.dailyReturnPct}% · {inv.durationDays} Days · ROI Paid: ৳
                        {inv.totalReturnPaid.toFixed(2)}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-mono font-extrabold text-sm text-white">
                        ৳{inv.amount.toLocaleString()}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                          inv.status === 'Active'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : inv.status === 'Completed'
                            ? 'bg-teal-500/20 text-teal-300'
                            : inv.status === 'Rejected'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#12171a] border border-white/15 rounded-2xl overflow-hidden">
            <div className="bg-[#0c8c84] px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Subscribe: {selectedPlan.name}</h3>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmInvest} className="p-4 space-y-3.5 text-xs">
              <div className="bg-[#090d0f] border border-white/10 rounded-lg p-3 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Daily ROI</span>
                  <span className="font-bold text-emerald-400">{selectedPlan.dailyReturnPct}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Duration</span>
                  <span className="font-bold text-white">{selectedPlan.durationDays} Days</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Available Balance</span>
                  <span className="font-bold text-amber-300">৳{balance.toFixed(2)}</span>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Investment Amount (৳{selectedPlan.minAmount} - ৳{selectedPlan.maxAmount})
                </label>
                <input
                  type="number"
                  required
                  min={selectedPlan.minAmount}
                  max={selectedPlan.maxAmount}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white font-mono focus:outline-none focus:border-[#14b8a6]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Confirm Investment'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
