import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Info,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminBankAccount,
  BankMethod,
  DepositRecord,
  EWallet,
  PaymentChannelType,
  PaymentCompanyConfig,
  TurnoverRecord,
} from '../types';
import { PaymentCompanyLogo } from './BrandLogo';

interface WalletViewProps {
  mode: 'deposit' | 'withdraw' | 'deposit-history' | 'withdraw-history';
  balance: number;
  eWallets: EWallet[];
  deposits: DepositRecord[];
  turnovers: TurnoverRecord[];
  paymentCompanies: PaymentCompanyConfig[];
  depositBanks: AdminBankAccount[];
  withdrawBanks: AdminBankAccount[];
  minDeposit: number;
  maxDeposit: number;
  remainingWithdrawals: number;
  onSwitchMode: (mode: 'deposit' | 'withdraw' | 'deposit-history' | 'withdraw-history') => void;
  onManualDeposit: (payload: {
    bank: BankMethod;
    channelType: PaymentChannelType;
    accountType: string;
    accountNumber: string;
    amount: number;
    trxId: string;
    senderNumber: string;
    promo: string;
  }) => Promise<void>;
  onManualWithdraw: (payload: {
    bank: BankMethod;
    accountNumber: string;
    amount: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAddWallet: (bank: BankMethod, accountNumber: string) => Promise<void>;
  onDeleteWallet: (id: string) => Promise<void>;
  onRecallBalance: () => void;
  onToast: (msg: string) => void;
}

const QUICK_AMOUNTS = [100, 500, 1000, 5000, 10000, 15000, 20000, 25000];

function inferBankChannel(bank: Pick<AdminBankAccount, 'channelType' | 'accountName'>): PaymentChannelType {
  if (bank.channelType === 'Agent') return 'Agent';
  if (bank.channelType === 'Personal') return 'Personal';
  return (bank.accountName || '').toLowerCase().includes('agent') ? 'Agent' : 'Personal';
}

function inferRecordChannel(rec: Pick<DepositRecord, 'channelType' | 'accountType'>): PaymentChannelType | null {
  if (rec.channelType === 'Agent' || rec.channelType === 'Personal') return rec.channelType;
  const lower = (rec.accountType || '').toLowerCase();
  if (lower.includes('agent')) return 'Agent';
  if (lower.includes('personal')) return 'Personal';
  return null;
}

function matchBankToCompany(bank: AdminBankAccount, company: PaymentCompanyConfig): boolean {
  if (bank.companyId && bank.companyId === company.id) return true;
  return bank.bankName.trim().toLowerCase() === company.name.trim().toLowerCase();
}

export function WalletView({
  mode,
  balance,
  eWallets,
  deposits,
  turnovers,
  paymentCompanies,
  depositBanks,
  withdrawBanks,
  minDeposit,
  maxDeposit,
  remainingWithdrawals,
  onSwitchMode,
  onManualDeposit,
  onManualWithdraw,
  onAddWallet,
  onDeleteWallet,
  onRecallBalance,
  onToast,
}: WalletViewProps) {
  const activeDepositBanks = useMemo(
    () => depositBanks.filter((b) => b.active),
    [depositBanks]
  );
  const activeWithdrawBanks = useMemo(
    () => withdrawBanks.filter((b) => b.active),
    [withdrawBanks]
  );

  // Build available deposit payment companies paired with their active Personal & Agent accounts
  const depositCompanyEntries = useMemo(() => {
    const sortedCompanies = [...paymentCompanies]
      .filter((c) => c.active)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));

    const entries: Array<{
      company: PaymentCompanyConfig;
      personalAccounts: AdminBankAccount[];
      agentAccounts: AdminBankAccount[];
    }> = [];

    const matchedBankIds = new Set<string>();

    for (const company of sortedCompanies) {
      const matching = activeDepositBanks.filter((b) => matchBankToCompany(b, company));
      matching.forEach((b) => matchedBankIds.add(b.id));

      const personalAccounts = company.supportsPersonal
        ? matching.filter((b) => inferBankChannel(b) === 'Personal')
        : [];
      const agentAccounts = company.supportsAgent
        ? matching.filter((b) => inferBankChannel(b) === 'Agent')
        : [];

      if (personalAccounts.length > 0 || agentAccounts.length > 0) {
        entries.push({ company, personalAccounts, agentAccounts });
      }
    }

    // Fallback for any active deposit bank whose company record is absent
    const unmatched = activeDepositBanks.filter((b) => !matchedBankIds.has(b.id));
    if (unmatched.length > 0) {
      const byName = new Map<string, AdminBankAccount[]>();
      for (const b of unmatched) {
        const key = b.bankName.trim();
        const isExplicitlyDisabled = paymentCompanies.some(
          (c) => !c.active && (c.id === b.companyId || c.name.trim().toLowerCase() === key.toLowerCase())
        );
        if (isExplicitlyDisabled) continue;
        const list = byName.get(key) || [];
        list.push(b);
        byName.set(key, list);
      }
      for (const [bankName, list] of byName.entries()) {
        const personalAccounts = list.filter((b) => inferBankChannel(b) === 'Personal');
        const agentAccounts = list.filter((b) => inferBankChannel(b) === 'Agent');
        if (personalAccounts.length > 0 || agentAccounts.length > 0) {
          entries.push({
            company: {
              id: `custom-${bankName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              name: bankName,
              code: bankName.toUpperCase().slice(0, 8),
              logoUrl: list[0]?.logoUrl || '',
              accentColor: '#0F766E',
              categoryType: bankName.toLowerCase().includes('bank') ? 'Bank Transfer' : 'Mobile Wallet',
              supportsPersonal: personalAccounts.length > 0,
              supportsAgent: agentAccounts.length > 0,
              sortOrder: 99,
              active: true,
            },
            personalAccounts,
            agentAccounts,
          });
        }
      }
    }

    return entries;
  }, [paymentCompanies, activeDepositBanks]);

  // Dynamic withdraw options derived from active withdrawal banks or active companies
  const availableWithdrawOptions = useMemo(() => {
    const map = new Map<string, { name: string; logoUrl?: string; accentColor?: string }>();
    const findCompany = (name: string) =>
      paymentCompanies.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());

    for (const b of activeWithdrawBanks) {
      const comp = findCompany(b.bankName);
      if (comp && !comp.active) continue;
      const key = b.bankName.trim();
      if (!map.has(key.toLowerCase())) {
        map.set(key.toLowerCase(), {
          name: comp?.name || key,
          logoUrl: comp?.logoUrl || b.logoUrl,
          accentColor: comp?.accentColor,
        });
      }
    }

    if (map.size === 0) {
      for (const c of paymentCompanies.filter((item) => item.active)) {
        if (!map.has(c.name.toLowerCase())) {
          map.set(c.name.toLowerCase(), {
            name: c.name,
            logoUrl: c.logoUrl,
            accentColor: c.accentColor,
          });
        }
      }
    }

    if (map.size === 0) {
      return [
        { name: 'Bkash', accentColor: '#E2136E' },
        { name: 'Nagad', accentColor: '#F25C19' },
      ];
    }

    return Array.from(map.values());
  }, [activeWithdrawBanks, paymentCompanies]);

  const availableWithdrawMethods: BankMethod[] = useMemo(
    () => availableWithdrawOptions.map((o) => o.name),
    [availableWithdrawOptions]
  );

  // Deposit selection state
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    depositCompanyEntries[0]?.company.id || ''
  );
  const [selectedChannel, setSelectedChannel] = useState<PaymentChannelType>('Personal');
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedEntry = useMemo(
    () =>
      depositCompanyEntries.find((e) => e.company.id === selectedCompanyId) ||
      depositCompanyEntries[0] ||
      null,
    [depositCompanyEntries, selectedCompanyId]
  );

  const effectiveChannel: PaymentChannelType = useMemo(() => {
    if (!selectedEntry) return 'Personal';
    const hasPersonal = selectedEntry.personalAccounts.length > 0;
    const hasAgent = selectedEntry.agentAccounts.length > 0;
    if (selectedChannel === 'Personal' && hasPersonal) return 'Personal';
    if (selectedChannel === 'Agent' && hasAgent) return 'Agent';
    return hasPersonal ? 'Personal' : 'Agent';
  }, [selectedEntry, selectedChannel]);

  const channelAccounts = useMemo(() => {
    if (!selectedEntry) return [];
    return effectiveChannel === 'Agent'
      ? selectedEntry.agentAccounts
      : selectedEntry.personalAccounts;
  }, [selectedEntry, effectiveChannel]);

  const selectedBankObj = useMemo(
    () => channelAccounts.find((b) => b.id === selectedBankId) || channelAccounts[0] || null,
    [channelAccounts, selectedBankId]
  );

  useEffect(() => {
    if (selectedEntry && selectedEntry.company.id !== selectedCompanyId) {
      setSelectedCompanyId(selectedEntry.company.id);
    }
  }, [selectedEntry, selectedCompanyId]);

  useEffect(() => {
    if (selectedBankObj && selectedBankObj.id !== selectedBankId) {
      setSelectedBankId(selectedBankObj.id);
    }
  }, [selectedBankObj, selectedBankId]);

  const [depositAmount, setDepositAmount] = useState('');
  const [promoOption, setPromoOption] = useState('No Promotion');
  const [showManualSheet, setShowManualSheet] = useState(false);
  const [trxIdInput, setTrxIdInput] = useState('');
  const [senderInput, setSenderInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Withdraw state
  const [selectedWalletIdx, setSelectedWalletIdx] = useState(0);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [newWalletBank, setNewWalletBank] = useState<BankMethod>(
    availableWithdrawMethods[0] || 'Nagad'
  );
  const [newWalletNum, setNewWalletNum] = useState('');
  const [showTurnoverNotice, setShowTurnoverNotice] = useState(true);

  useEffect(() => {
    if (availableWithdrawMethods.length > 0 && !availableWithdrawMethods.includes(newWalletBank)) {
      setNewWalletBank(availableWithdrawMethods[0]);
    }
  }, [availableWithdrawMethods, newWalletBank]);

  const activeTurnovers = turnovers.filter(
    (t) => t.status === 'Active' && t.completedAmount < t.targetAmount
  );

  const findCompanyLogoProps = (bankName: string) => {
    const comp = paymentCompanies.find(
      (c) => c.name.trim().toLowerCase() === bankName.trim().toLowerCase()
    );
    return { logoUrl: comp?.logoUrl, accentColor: comp?.accentColor };
  };

  const handleCopyNumber = (num: string, label: string, key: string) => {
    navigator.clipboard?.writeText(num);
    setCopiedId(key);
    onToast(`${label} number copied!`);
    setTimeout(() => {
      setCopiedId((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  // History sub-views
  if (mode === 'deposit-history' || mode === 'withdraw-history') {
    const isDep = mode === 'deposit-history';
    const records = deposits.filter((d) =>
      isDep ? d.type === 'deposit' : d.type === 'withdrawal'
    );

    return (
      <div className="min-h-[calc(100vh-116px)] bg-white text-slate-900 pb-24">
        <div className="bg-[#084d49] px-4 h-12 flex items-center gap-3 text-white">
          <button
            type="button"
            onClick={() => onSwitchMode(isDep ? 'deposit' : 'withdraw')}
            className="p-1.5 hover:bg-white/10 rounded-full cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold">
            {isDep ? 'Deposit History' : 'Withdrawal History'}
          </h1>
        </div>

        <div className="max-w-3xl mx-auto p-3.5 space-y-3">
          {records.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 border border-slate-200 rounded-xl">
              No {isDep ? 'deposit' : 'withdrawal'} records found.
            </div>
          ) : (
            records.map((rec) => {
              const channel = inferRecordChannel(rec);
              const logoMeta = findCompanyLogoProps(rec.bank);
              return (
                <div
                  key={rec.id}
                  className="border border-slate-300 rounded-lg p-3.5 bg-white shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 font-mono">
                        TrxID {rec.trxId}
                      </p>
                      <p className="text-xs font-semibold text-slate-600 tabular-nums mt-0.5">
                        {rec.date}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        rec.status === 'Completed'
                          ? 'text-emerald-700'
                          : rec.status === 'Pending'
                          ? 'text-amber-600'
                          : 'text-red-600'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-y-2 text-xs">
                    <div>
                      <p className="text-slate-500">
                        {isDep ? 'Payment Method' : 'Withdraw Method'}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <PaymentCompanyLogo
                          name={rec.bank}
                          logoUrl={logoMeta.logoUrl}
                          accentColor={logoMeta.accentColor}
                          className="w-5 h-5"
                        />
                        <span className="font-bold text-slate-900">
                          {rec.bank}
                          {channel ? ` · ${channel}` : ''}
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="text-slate-500">Amount</p>
                      <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                        BDT {rec.amount}
                      </p>
                    </div>
                    {rec.accountNumber && (
                      <div>
                        <p className="text-slate-500">Target Account</p>
                        <p className="font-mono font-semibold text-slate-800">{rec.accountNumber}</p>
                      </div>
                    )}
                    {rec.senderNumber && (
                      <div>
                        <p className="text-slate-500">Sender Number</p>
                        <p className="font-mono font-semibold text-slate-800">{rec.senderNumber}</p>
                      </div>
                    )}
                  </div>

                  <div className="pt-1 border-t border-slate-100 text-xs">
                    <p className="font-bold text-slate-800">Remark</p>
                    <p className="text-slate-600">{rec.remark}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  const minDep = minDeposit || 100;
  const maxDep = maxDeposit || 30000;

  const handleOpenManualDeposit = () => {
    if (!selectedEntry || !selectedBankObj) {
      onToast('No active deposit gateway available right now.');
      return;
    }
    const amt = Number(depositAmount);
    if (!amt || amt < minDep || amt > maxDep) {
      onToast(`Please enter an amount between ৳${minDep} and ৳${maxDep.toLocaleString()}.`);
      return;
    }
    setShowManualSheet(true);
  };

  const handleConfirmManualDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!selectedEntry || !selectedBankObj) {
      onToast('No active deposit account selected.');
      return;
    }
    if (!trxIdInput.trim() || trxIdInput.trim().length < 4) {
      onToast('Please enter a valid TrxID.');
      return;
    }
    setSubmitting(true);
    try {
      await onManualDeposit({
        bank: selectedEntry.company.name,
        channelType: effectiveChannel,
        accountType: selectedBankObj.accountName || `${selectedEntry.company.name} ${effectiveChannel}`,
        accountNumber: selectedBankObj.accountNumber,
        amount: Number(depositAmount),
        trxId: trxIdInput.trim().toUpperCase(),
        senderNumber: senderInput.trim() || '017XXXXXXXX',
        promo: promoOption,
      });
      setShowManualSheet(false);
      setDepositAmount('');
      setTrxIdInput('');
      setSenderInput('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (activeTurnovers.length > 0) {
      setShowTurnoverNotice(true);
      onToast('Complete primary turnover requirement before withdrawing.');
      return;
    }
    if (eWallets.length === 0) {
      onToast('Please bind an E-wallet first.');
      return;
    }
    const amt = Number(withdrawAmount);
    if (!amt || amt < 200 || amt > 30000) {
      onToast('Withdrawal amount must be between ৳200 and ৳30,000.');
      return;
    }
    const chosenWallet = eWallets[selectedWalletIdx] || eWallets[0];
    setSubmitting(true);
    try {
      const res = await onManualWithdraw({
        bank: chosenWallet.bank,
        accountNumber: chosenWallet.accountNumber,
        amount: amt,
      });
      if (!res.ok) {
        onToast(res.error || 'Withdrawal failed');
      } else {
        setWithdrawAmount('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const selectedBankLogoUrl = selectedBankObj?.logoUrl || selectedEntry?.company.logoUrl;
  const activeInstructions =
    selectedBankObj?.instructions?.trim() || selectedEntry?.company.instructions?.trim() || '';

  return (
    <div className="min-h-[calc(100vh-116px)] bg-[#0f1315] text-white pb-24">
      {/* Top Deposit / Withdrawal Segmented Toggle */}
      <div className="grid grid-cols-2 border-b border-white/10">
        <button
          type="button"
          onClick={() => onSwitchMode('deposit')}
          className={`h-11 text-sm font-bold cursor-pointer transition-colors ${
            mode === 'deposit'
              ? 'bg-[#0c8c84] text-white'
              : 'bg-[#090c0e] text-slate-300 hover:text-white'
          }`}
        >
          Deposit
        </button>
        <button
          type="button"
          onClick={() => onSwitchMode('withdraw')}
          className={`h-11 text-sm font-bold cursor-pointer transition-colors ${
            mode === 'withdraw'
              ? 'bg-[#0c8c84] text-white'
              : 'bg-[#090c0e] text-slate-300 hover:text-white'
          }`}
        >
          Withdrawal
        </button>
      </div>

      <div className="max-w-3xl mx-auto p-3.5 sm:p-5 space-y-4">
        {mode === 'deposit' ? (
          <>
            {/* Wallet Header */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-300">Total Wallet Balance</p>
              <p className="text-2xl font-extrabold text-white tabular-nums">
                BDT {Number.isInteger(balance) ? balance : balance.toFixed(1)}
              </p>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-xs text-slate-300 tabular-nums">
                  Main Wallet: BDT {Number.isInteger(balance) ? balance : balance.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() => onSwitchMode('deposit-history')}
                  className="px-3 py-1.5 rounded bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer transition-colors"
                >
                  Deposit transaction history
                </button>
              </div>
            </div>

            {/* Step 1: Select Payment Company */}
            <div className="bg-[#181e22] border border-white/10 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">
                  1. Select Payment Method <span className="text-red-500">*</span>
                </p>
                <span className="text-[11px] text-slate-400">
                  {depositCompanyEntries.length} Available
                </span>
              </div>

              {depositCompanyEntries.length === 0 ? (
                <p className="text-xs text-amber-400 py-2">
                  No active deposit methods configured by Admin yet. Please check back shortly.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {depositCompanyEntries.map(({ company, personalAccounts, agentAccounts }) => {
                    const isSelected = selectedEntry?.company.id === company.id;
                    const modeParts: string[] = [];
                    if (personalAccounts.length > 0) modeParts.push('Personal');
                    if (agentAccounts.length > 0) modeParts.push('Agent');
                    return (
                      <button
                        key={company.id}
                        type="button"
                        onClick={() => {
                          setSelectedCompanyId(company.id);
                          if (personalAccounts.length > 0 && effectiveChannel === 'Agent' && agentAccounts.length === 0) {
                            setSelectedChannel('Personal');
                          } else if (agentAccounts.length > 0 && personalAccounts.length === 0) {
                            setSelectedChannel('Agent');
                          }
                        }}
                        className={`relative min-h-[56px] px-3 py-2.5 rounded-lg border flex items-center gap-2.5 cursor-pointer transition-colors text-left ${
                          isSelected
                            ? 'border-[#14b8a6] bg-[#0c8c84]/20 text-white shadow-sm'
                            : 'border-white/10 bg-[#101417] text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <PaymentCompanyLogo
                          name={company.name}
                          logoUrl={company.logoUrl}
                          accentColor={company.accentColor}
                          className="w-8 h-8"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-sm font-bold leading-tight truncate">
                            {company.name}
                          </span>
                          <span className="block text-[10px] text-slate-400 truncate mt-0.5">
                            {modeParts.join(' · ')}
                          </span>
                        </div>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-[#14b8a6] text-slate-950 flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 2: Personal vs Agent Selector + Live Account Box */}
            {selectedEntry && selectedBankObj && (
              <div className="bg-[#181e22] border border-white/10 rounded-lg p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white">
                    2. Payment Type (Personal / Agent) <span className="text-red-500">*</span>
                  </p>
                  <span className="text-[11px] text-[#14b8a6] font-semibold">
                    {selectedEntry.company.name}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {(['Personal', 'Agent'] as const).map((ch) => {
                    const count =
                      ch === 'Personal'
                        ? selectedEntry.personalAccounts.length
                        : selectedEntry.agentAccounts.length;
                    const enabled = count > 0;
                    const isSelected = effectiveChannel === ch && enabled;
                    const sub =
                      selectedEntry.company.categoryType === 'Bank Transfer'
                        ? ch === 'Personal'
                          ? 'Personal Account'
                          : 'Agent / Corporate'
                        : ch === 'Personal'
                        ? 'Send Money'
                        : 'Cash Out';
                    return (
                      <button
                        key={ch}
                        type="button"
                        disabled={!enabled}
                        onClick={() => setSelectedChannel(ch)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors ${
                          !enabled
                            ? 'border-white/5 bg-[#101417]/50 text-slate-600 cursor-not-allowed opacity-55'
                            : isSelected
                            ? 'border-[#14b8a6] bg-[#0c8c84]/25 text-white cursor-pointer'
                            : 'border-white/10 bg-[#101417] text-slate-300 hover:border-white/30 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold">{ch}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-[#14b8a6]" />}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {enabled ? sub : 'Disabled by Admin'}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Multiple accounts selector for chosen channel (if > 1 active account) */}
                {channelAccounts.length > 1 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold text-slate-400">
                      Select {effectiveChannel} Account ({channelAccounts.length}):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {channelAccounts.map((acc) => {
                        const active = selectedBankObj.id === acc.id;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => setSelectedBankId(acc.id)}
                            className={`px-3 py-2 rounded-md border text-left text-xs cursor-pointer transition-colors ${
                              active
                                ? 'border-[#14b8a6] bg-[#0a2322] text-white'
                                : 'border-white/10 bg-[#101417] text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <p className="font-bold truncate">{acc.accountName}</p>
                            <p className="font-mono text-[11px] text-amber-300 tabular-nums">
                              {acc.accountNumber}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Active Target Payment Account Details & Instructions */}
                <div className="rounded-lg bg-[#0d1215] border border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PaymentCompanyLogo
                        name={selectedEntry.company.name}
                        logoUrl={selectedBankLogoUrl}
                        accentColor={selectedEntry.company.accentColor}
                        className="w-6 h-6"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {selectedBankObj.accountName}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {selectedEntry.company.name} · {effectiveChannel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyNumber(
                          selectedBankObj.accountNumber,
                          selectedEntry.company.name,
                          'preview'
                        )
                      }
                      className="px-2.5 py-1 rounded bg-[#0c8c84]/25 hover:bg-[#0c8c84]/40 border border-[#14b8a6]/40 text-[11px] font-bold text-[#14b8a6] flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedId === 'preview' ? (
                        <>
                          <Check className="w-3 h-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <div className="px-3 py-2 rounded bg-[#151c20] border border-white/5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Account Number</span>
                    <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
                      {selectedBankObj.accountNumber}
                    </span>
                  </div>
                  {activeInstructions && (
                    <div className="flex items-start gap-2 text-[11px] text-slate-300 leading-relaxed pt-0.5">
                      <Info className="w-3.5 h-3.5 text-[#14b8a6] shrink-0 mt-0.5" />
                      <span>{activeInstructions}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Amount */}
            <div className="bg-[#181e22] border border-white/10 rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white">
                  3. Amount <span className="text-red-500">*</span>
                </p>
                <span className="text-[11px] font-mono text-slate-300 tabular-nums">
                  ৳ {minDep.toFixed(2)} - ৳ {maxDep.toLocaleString()}.00
                </span>
              </div>

              <input
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-11 px-3.5 rounded-md bg-[#f1f5f9] text-slate-900 font-bold text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#14b8a6]"
              />

              <div className="grid grid-cols-4 gap-2">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDepositAmount(String(amt))}
                    className={`h-9 rounded text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                      Number(depositAmount) === amt
                        ? 'bg-[#0c8c84] text-white'
                        : 'bg-[#2a3035] hover:bg-[#353d44] text-slate-200'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Promotion Selector */}
            <div className="bg-[#181e22] border border-white/10 rounded-lg p-3">
              <label className="sr-only" htmlFor="promo-select">
                Select Promotion
              </label>
              <div className="flex items-center gap-2.5">
                <span className="w-4 h-4 rounded-full border-4 border-amber-400 shrink-0" />
                <select
                  id="promo-select"
                  value={promoOption}
                  onChange={(e) => setPromoOption(e.target.value)}
                  className="w-full bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
                >
                  <option value="No Promotion" className="bg-[#181e22]">
                    No Promotion
                  </option>
                  <option value="6% Wallet Bonus" className="bg-[#181e22]">
                    +6% Wallet Bonus (Every Deposit)
                  </option>
                  <option value="100% First Deposit Bonus" className="bg-[#181e22]">
                    100% First Deposit Bonus (New Member)
                  </option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenManualDeposit}
              disabled={!selectedBankObj}
              className="w-full h-11 rounded-md bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-50 text-white font-bold text-sm cursor-pointer transition-colors"
            >
              Submit Deposit
            </button>
          </>
        ) : (
          /* WITHDRAWAL TAB */
          <>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-300">Main Wallet</p>
                  <p className="text-2xl font-extrabold text-white tabular-nums">
                    BDT {Number.isInteger(balance) ? balance : balance.toFixed(1)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSwitchMode('withdraw-history')}
                  className="px-3 py-1.5 rounded bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer"
                >
                  Withdraw history
                </button>
              </div>

              <div className="space-y-1 text-xs pt-1">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Available Amount</span>
                  <span className="font-bold text-white tabular-nums">
                    BDT {Number.isInteger(balance) ? balance : balance.toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>Daily Withdrawal</span>
                  <span className="font-bold text-white tabular-nums">10 (Times)</span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span>Remaining Withdrawal</span>
                  <span className="font-bold text-white tabular-nums">
                    {remainingWithdrawals} (Times)
                  </span>
                </div>
              </div>
            </div>

            {/* E_wallet Card Box */}
            <div className="bg-[#181e22] border border-white/10 rounded-xl p-3.5 space-y-3">
              <div>
                <p className="text-sm font-bold text-white">E_wallet</p>
                <p className="text-[11px] text-slate-400">
                  Bound E-wallet ({eWallets.length}/3)
                </p>
              </div>

              {eWallets.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-white/15 rounded-lg">
                  No e-wallet bound yet
                </div>
              ) : (
                <div className="space-y-2">
                  {eWallets.map((ew, idx) => {
                    const isSelected = idx === selectedWalletIdx;
                    const logoMeta = findCompanyLogoProps(ew.bank);
                    return (
                      <div
                        key={ew.id}
                        onClick={() => setSelectedWalletIdx(idx)}
                        className={`rounded-xl p-4 bg-gradient-to-r from-[#b5bd1c] via-[#7ca832] to-[#0c8c84] text-white cursor-pointer border-2 transition-all ${
                          isSelected ? 'border-white' : 'border-transparent opacity-85'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2">
                            <PaymentCompanyLogo
                              name={ew.bank}
                              logoUrl={logoMeta.logoUrl}
                              accentColor={logoMeta.accentColor}
                              className="w-6 h-6"
                            />
                            <span className="text-sm font-bold">
                              {ew.bank} ***{ew.accountNumber.slice(-3)}
                            </span>
                          </div>
                          <span className="w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-bold tracking-wider">
                            {ew.accountNumber}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteWallet(ew.id);
                              setSelectedWalletIdx(0);
                            }}
                            className="p-1.5 rounded bg-black/20 hover:bg-red-600/80 text-white cursor-pointer"
                            aria-label="Remove e-wallet"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {eWallets.length < 3 && (
                <button
                  type="button"
                  onClick={() => setShowAddWallet(true)}
                  className="w-full h-10 rounded-md bg-[#0b817a] hover:bg-[#14b8a6] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add E-wallet</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onRecallBalance}
              className="w-full h-10 rounded-md bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-2 hover:bg-slate-100 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recall Balance</span>
            </button>

            {activeTurnovers.length > 0 && showTurnoverNotice && (
              <div className="bg-[#181e22] border border-white/10 rounded-xl p-3.5 space-y-2.5">
                <p className="text-sm font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                  <span>Available Promotions</span>
                </p>
                <p className="text-xs text-red-400 font-medium">
                  Please complete the turnover requirements below to withdraw.
                </p>
                <div className="rounded-lg border border-white/15 overflow-hidden text-xs">
                  <div className="grid grid-cols-2 bg-black/40 px-3 py-2 font-bold text-slate-300">
                    <span>Promotion</span>
                    <span className="text-right">Amount</span>
                  </div>
                  {activeTurnovers.map((t) => (
                    <div
                      key={t.id}
                      className="grid grid-cols-2 px-3 py-2.5 border-t border-white/10 items-center"
                    >
                      <span className="text-white font-medium">{t.title}</span>
                      <span className="text-right font-bold text-red-400 tabular-nums">
                        ৳{t.targetAmount - t.completedAmount}
                      </span>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowTurnoverNotice(false)}
                  className="w-full h-9 rounded-md bg-[#0c8c84] hover:bg-[#14b8a6] text-white font-bold text-xs cursor-pointer"
                >
                  OK
                </button>
              </div>
            )}

            {/* Withdrawal Amount Input */}
            <form
              onSubmit={handleWithdrawSubmit}
              className="bg-[#181e22] border border-white/10 rounded-xl p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-white">
                  Withdrawal Amount <span className="text-red-500">*</span>
                </p>
                <span className="text-[11px] font-mono text-slate-300">
                  ৳ 200.00 - ৳ 30,000.00
                </span>
              </div>
              <input
                type="number"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="200 - 30,000"
                className="w-full h-11 px-3.5 rounded-md bg-[#101417] border border-white/15 text-white text-sm font-bold tabular-nums focus:outline-none focus:border-[#14b8a6]"
              />
              <p className="text-[11px] text-slate-400">
                Withdrawal balance is deducted once approved by Admin.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-md bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition-colors"
              >
                {submitting ? 'Submitting...' : 'Submit Withdrawal'}
              </button>
            </form>
          </>
        )}
      </div>

      {/* Manual Deposit Verification Sheet */}
      {showManualSheet && selectedEntry && selectedBankObj && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#12171a] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-[#0c8c84] px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PaymentCompanyLogo
                  name={selectedEntry.company.name}
                  logoUrl={selectedBankLogoUrl}
                  accentColor={selectedEntry.company.accentColor}
                  className="w-6 h-6"
                />
                <h3 className="text-sm font-bold text-white">
                  {selectedEntry.company.name} · {effectiveChannel} Deposit
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowManualSheet(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmManualDeposit} className="p-4 space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-[#090d0f] border border-white/10 space-y-2">
                <p className="text-slate-300 leading-relaxed">
                  1. {effectiveChannel === 'Agent' ? 'Cash Out' : 'Send Money'}{' '}
                  <strong className="text-white">৳{depositAmount}</strong> to{' '}
                  <strong className="text-[#14b8a6]">
                    {selectedBankObj.accountName} ({effectiveChannel})
                  </strong>
                  :
                </p>
                <div className="flex items-center justify-between bg-[#151c20] px-3 py-2 rounded-lg">
                  <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                    {selectedBankObj.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyNumber(
                        selectedBankObj.accountNumber,
                        selectedEntry.company.name,
                        'modal'
                      )
                    }
                    className="flex items-center gap-1 text-[#14b8a6] font-bold cursor-pointer"
                  >
                    {copiedId === 'modal' ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
                {activeInstructions && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">{activeInstructions}</p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Your {selectedEntry.company.name} Account / Sender Number
                </label>
                <input
                  type="tel"
                  value={senderInput}
                  onChange={(e) => setSenderInput(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white focus:outline-none focus:border-[#14b8a6]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-300 mb-1">
                  Transaction ID (TrxID) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={trxIdInput}
                  onChange={(e) => setTrxIdInput(e.target.value)}
                  placeholder="e.g. DJV6RHDATO"
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white font-mono uppercase focus:outline-none focus:border-[#14b8a6]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Confirm Deposit'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add E-Wallet Modal */}
      {showAddWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[#12171a] border border-white/15 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-[#0c8c84] px-4 py-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Add E-wallet</h3>
              <button
                type="button"
                onClick={() => setShowAddWallet(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-300 mb-1.5">Select Payment Method</label>
                <div className="grid grid-cols-2 gap-2">
                  {availableWithdrawOptions.map((opt) => (
                    <button
                      key={opt.name}
                      type="button"
                      onClick={() => setNewWalletBank(opt.name)}
                      className={`h-10 px-2.5 rounded-lg border font-bold flex items-center gap-2 cursor-pointer ${
                        newWalletBank === opt.name
                          ? 'border-[#14b8a6] bg-[#0c8c84]/25 text-white'
                          : 'border-white/10 text-slate-400'
                      }`}
                    >
                      <PaymentCompanyLogo
                        name={opt.name}
                        logoUrl={opt.logoUrl}
                        accentColor={opt.accentColor}
                        className="w-5 h-5"
                      />
                      <span className="truncate">{opt.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-300 mb-1.5">
                  Wallet / Account Number
                </label>
                <input
                  type="tel"
                  value={newWalletNum}
                  onChange={(e) => setNewWalletNum(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-10 px-3 rounded-lg bg-[#090d0f] border border-white/15 text-white font-mono focus:outline-none focus:border-[#14b8a6]"
                />
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  const clean = newWalletNum.replace(/\D/g, '');
                  if (clean.length < 8) {
                    onToast('Enter a valid wallet or account number.');
                    return;
                  }
                  setSubmitting(true);
                  try {
                    await onAddWallet(newWalletBank, clean);
                    setNewWalletNum('');
                    setShowAddWallet(false);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="w-full h-10 rounded-lg bg-[#0c8c84] disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {submitting ? 'Binding...' : 'Bind Wallet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
