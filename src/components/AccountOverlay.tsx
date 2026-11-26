import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart3,
  FileText,
  Gift,
  History,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { PageRoute, UnifiedSiteConfig, UserProfile } from '../types';

interface AccountOverlayProps {
  isOpen: boolean;
  user: UserProfile;
  balance: number;
  siteConfig: UnifiedSiteConfig;
  onClose: () => void;
  onNavigate: (route: PageRoute) => void;
  onRefreshWallet: () => void;
  onLogout: () => void;
}

export function AccountOverlay({
  isOpen,
  user,
  balance,
  siteConfig,
  onClose,
  onNavigate,
  onRefreshWallet,
  onLogout,
}: AccountOverlayProps) {
  const [spinning, setSpinning] = useState(false);

  if (!isOpen) return null;

  const go = (route: PageRoute) => {
    onNavigate(route);
    onClose();
  };

  const handleRefresh = () => {
    setSpinning(true);
    onRefreshWallet();
    setTimeout(() => setSpinning(false), 600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0d1012]/95 backdrop-blur-sm overflow-y-auto">
      <div className="max-w-3xl mx-auto min-h-full bg-[#101417] border-x border-white/10 flex flex-col">
        {/* Top user header bar */}
        <div className="bg-[#086762] px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              User Name : {user.username}
            </p>
            <p className="text-[11px] font-mono text-teal-100/85 truncate">
              ID : {user.uid}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 bg-[#0b0e10] rounded flex items-center justify-center text-white hover:text-[#14b8a6] cursor-pointer shrink-0"
            aria-label="Close account menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main Wallet strip */}
        <div className="bg-[#0b817a] px-4 py-3 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <span>Main Wallet</span>
            <button
              type="button"
              onClick={handleRefresh}
              className="p-1.5 rounded-full hover:bg-white/15 cursor-pointer"
              aria-label="Refresh wallet balance"
            >
              <RefreshCw
                className={`w-4 h-4 transition-transform duration-500 ${
                  spinning ? 'rotate-360' : ''
                }`}
              />
            </button>
          </div>
          <span className="text-sm font-bold italic text-white tabular-nums">
            BDT {Number.isInteger(balance) ? balance : balance.toFixed(2)}
          </span>
        </div>

        <div className="p-3 sm:p-5 space-y-3 flex-1">
          {/* Funds */}
          <section className="bg-[#090c0e] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2">
              <span className="w-1 h-4 bg-[#14b8a6] rounded-full" />
              <h3 className="text-sm font-bold text-white">Funds</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3.5">
              <button
                type="button"
                onClick={() => go('deposit')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <ArrowDownToLine className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Deposit</span>
              </button>

              <button
                type="button"
                onClick={() => go('withdraw')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <ArrowUpFromLine className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Withdrawal</span>
              </button>

              <button
                type="button"
                onClick={() => go('turnover')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <RotateCcw className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Turnover</span>
              </button>

              <button
                type="button"
                onClick={() => go('bonus')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <Gift className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Bonus</span>
              </button>

              <button
                type="button"
                onClick={() => go('investments')}
                className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <TrendingUp className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Investments</span>
              </button>
            </div>
          </section>

          {/* History */}
          <section className="bg-[#090c0e] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2">
              <span className="w-1 h-4 bg-[#14b8a6] rounded-full" />
              <h3 className="text-sm font-bold text-white">History</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3.5">
              <button
                type="button"
                onClick={() => go('bets-history')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <History className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200 text-center">Bets History</span>
              </button>

              <button
                type="button"
                onClick={() => go('profit-loss')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <BarChart3 className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200 text-center">Profit &amp; Loss</span>
              </button>

              <button
                type="button"
                onClick={() => go('account-statement')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <FileText className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200 text-center">
                  Account Statement
                </span>
              </button>
            </div>
          </section>

          {/* Profile */}
          <section className="bg-[#090c0e] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2">
              <span className="w-1 h-4 bg-[#14b8a6] rounded-full" />
              <h3 className="text-sm font-bold text-white">Profile</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3.5">
              <button
                type="button"
                onClick={() => go('profile')}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <span className="w-10 h-10 rounded-lg border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <UserCheck className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Personal Info</span>
              </button>
            </div>
          </section>

          {/* Contact Us */}
          <section className="bg-[#090c0e] border border-white/10 rounded-lg overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center gap-2">
              <span className="w-1 h-4 bg-[#14b8a6] rounded-full" />
              <h3 className="text-sm font-bold text-white">Contact Us</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3.5">
              <a
                href={`https://wa.me/${siteConfig.whatsappNumber.replace(/[^0-9]/g, '').replace(/^0/, '880')}`}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Whatsapp</span>
              </a>

              <a
                href={`mailto:${siteConfig.supportEmail}`}
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5">
                  <Mail className="w-5 h-5" />
                </span>
                <span className="text-xs font-medium text-slate-200">Email</span>
              </a>

              <a
                href={siteConfig.telegramLink || siteConfig.facebookLink}
                target="_blank"
                rel="noreferrer"
                className="flex flex-col items-center justify-center py-2.5 rounded-lg hover:bg-white/5"
              >
                <span className="w-10 h-10 rounded-full border-2 border-[#14b8a6] text-[#14b8a6] flex items-center justify-center mb-1.5 font-black text-xs">
                  TG
                </span>
                <span className="text-xs font-medium text-slate-200">Telegram</span>
              </a>
            </div>
          </section>
        </div>

        {/* Bottom Logout bar */}
        <div className="p-3 sm:p-5 pt-0">
          <button
            type="button"
            onClick={() => {
              onLogout();
              onClose();
            }}
            className="w-full h-12 rounded-lg bg-[#0b817a] hover:bg-[#0d948c] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
}
