import React from 'react';
import { Menu } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface TopBarProps {
  siteName: string;
  logoUrl?: string;
  isLoggedIn: boolean;
  balance: number;
  exp: number;
  onOpenDrawer: () => void;
  onGoHome: () => void;
  onOpenAccount: () => void;
  onOpenLogin: () => void;
}

export function TopBar({
  siteName,
  logoUrl,
  isLoggedIn,
  balance,
  exp,
  onOpenDrawer,
  onGoHome,
  onOpenAccount,
  onOpenLogin,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 h-14 bg-[#0b0e10]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onOpenDrawer}
          className="min-h-[44px] min-w-[44px] flex items-center justify-start text-white hover:text-[#14b8a6] transition-colors cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={onGoHome}
          className="min-h-[44px] flex items-center justify-center cursor-pointer"
          aria-label="Go to home"
        >
          <BrandLogo size="md" siteName={siteName} logoUrl={logoUrl} />
        </button>

        <div className="min-w-[44px] flex items-center justify-end">
          {isLoggedIn ? (
            <button
              type="button"
              onClick={onOpenAccount}
              className="flex items-center overflow-hidden rounded border border-white/15 bg-[#151a1d] text-xs font-bold tabular-nums cursor-pointer hover:border-[#14b8a6] transition-colors"
            >
              <span className="px-2 py-1 text-white whitespace-nowrap">
                BDT {Number.isInteger(balance) ? balance : balance.toFixed(1)}
              </span>
              <span className="px-1.5 py-1 bg-[#dc2626] text-white whitespace-nowrap">
                EXP ({exp})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden sm:inline-flex px-3 py-1.5 rounded bg-[#0c8c84] hover:bg-[#0ea59c] text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
            >
              Login
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
