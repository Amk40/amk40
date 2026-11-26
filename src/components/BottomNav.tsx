import React from 'react';
import { Home, Wallet, ArrowUpDown, RefreshCw, User } from 'lucide-react';
import { Language, PageRoute } from '../types';

interface BottomNavProps {
  isLoggedIn: boolean;
  activeRoute: PageRoute;
  language: Language;
  onToggleLanguage: () => void;
  onNavigate: (route: PageRoute) => void;
  onOpenLogin: () => void;
  onOpenAccount: () => void;
}

export function BottomNav({
  isLoggedIn,
  activeRoute,
  language,
  onToggleLanguage,
  onNavigate,
  onOpenLogin,
  onOpenAccount,
}: BottomNavProps) {
  if (!isLoggedIn) {
    return (
      <nav
        aria-label="Guest action bar"
        className="fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0d1012] border-t border-white/10"
      >
        <div className="max-w-7xl mx-auto h-full grid grid-cols-3">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex items-center justify-center gap-2 bg-[#14191c] hover:bg-[#1a2024] text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
              style={{
                background: language === 'Bangla' ? '#006a4e' : '#1e3a8a',
              }}
            >
              {language === 'Bangla' ? (
                <span className="w-2.5 h-2.5 rounded-full bg-[#f42a41]" />
              ) : (
                'EN'
              )}
            </span>
            <span className="whitespace-nowrap">{language}</span>
          </button>

          <button
            type="button"
            onClick={onOpenLogin}
            className="flex items-center justify-center bg-[#064e4b] hover:bg-[#08635f] text-white text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
          >
            {language === 'Bangla' ? 'লগইন' : 'Login'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('signup')}
            className="flex items-center justify-center bg-[#0ea59c] hover:bg-[#14b8a6] text-white text-sm font-bold cursor-pointer transition-colors whitespace-nowrap"
          >
            {language === 'Bangla' ? 'সাইন আপ' : 'Sign up'}
          </button>
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Primary bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 h-15 bg-[#063f3d] border-t border-[#0d6c67]"
    >
      <div className="max-w-7xl mx-auto h-full grid grid-cols-5 items-center relative">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors ${
            activeRoute === 'home' ? 'text-white' : 'text-teal-200/75 hover:text-white'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
            {language === 'Bangla' ? 'হোম' : 'Home'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('withdraw')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors ${
            activeRoute === 'withdraw' ? 'text-white' : 'text-teal-200/75 hover:text-white'
          }`}
        >
          <Wallet className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
            {language === 'Bangla' ? 'উইথড্র' : 'Withdraw'}
          </span>
        </button>

        <div className="flex flex-col items-center justify-center relative">
          <button
            type="button"
            onClick={() => onNavigate('deposit')}
            className="-mt-6 w-12 h-12 rounded-full bg-white text-[#064e4b] border-4 border-[#0c8c84] shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            aria-label="Deposit"
          >
            <ArrowUpDown className="w-5 h-5" />
          </button>
          <span
            className={`text-[11px] font-semibold mt-0.5 whitespace-nowrap ${
              activeRoute === 'deposit' ? 'text-white' : 'text-teal-100'
            }`}
          >
            {language === 'Bangla' ? 'ডিপোজিট' : 'Deposit'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('refer')}
          className={`flex flex-col items-center justify-center min-h-[44px] cursor-pointer transition-colors ${
            activeRoute === 'refer' ? 'text-white' : 'text-teal-200/75 hover:text-white'
          }`}
        >
          <RefreshCw className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
            {language === 'Bangla' ? 'রেফার' : 'Refer'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAccount}
          className="flex flex-col items-center justify-center min-h-[44px] text-teal-200/75 hover:text-white cursor-pointer transition-colors"
        >
          <User className="w-5 h-5" />
          <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
            {language === 'Bangla' ? 'একাউন্ট' : 'Account'}
          </span>
        </button>
      </div>
    </nav>
  );
}
