import React from 'react';
import {
  ArrowRight,
  ChevronRight,
  Crown,
  Dices,
  Fish,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Home,
  Layers,
  LogIn,
  LogOut,
  Percent,
  Plane,
  Radio,
  Spade,
  Ticket,
  TrendingUp,
  Trophy,
  Tv,
  Users,
  X,
} from 'lucide-react';
import { OFFICIAL_CATEGORIES } from '../data/gamingIntegrationData';
import {
  GameCategory,
  GameCategoryConfig,
  Language,
  OfficialGameCategory,
  PageRoute,
} from '../types';
import { BrandLogo } from './BrandLogo';

interface SideDrawerProps {
  siteName: string;
  logoUrl?: string;
  isOpen: boolean;
  isLoggedIn: boolean;
  language: Language;
  gameCategories?: GameCategoryConfig[];
  onClose: () => void;
  onNavigate: (route: PageRoute) => void;
  onSelectCategory: (cat: GameCategory) => void;
  onToggleLanguage: () => void;
  onLogout: () => void;
  onOpenLogin: () => void;
}

const DRAWER_ICON_MAP: Record<OfficialGameCategory, React.ReactNode> = {
  'Live Casino Games': <Tv className="w-5 h-5 text-[#14b8a6]" />,
  'Slot Games': <span className="text-sm font-black text-[#14b8a6]">777</span>,
  'Sports Betting Games': <Trophy className="w-5 h-5 text-[#14b8a6]" />,
  'Live Sports': <Radio className="w-5 h-5 text-[#14b8a6]" />,
  Roulette: <Flame className="w-5 h-5 text-[#14b8a6]" />,
  Blackjack: <Spade className="w-5 h-5 text-[#14b8a6]" />,
  Baccarat: <Crown className="w-5 h-5 text-[#14b8a6]" />,
  Poker: <Layers className="w-5 h-5 text-[#14b8a6]" />,
  'Fishing Games': <Fish className="w-5 h-5 text-[#14b8a6]" />,
  'Crash Games': <Plane className="w-5 h-5 text-[#14b8a6]" />,
  'Arcade Games': <Gamepad2 className="w-5 h-5 text-[#14b8a6]" />,
  'Table Games': <Dices className="w-5 h-5 text-[#14b8a6]" />,
  'Card Games': <Spade className="w-5 h-5 text-[#14b8a6]" />,
  'Lottery Games': <Ticket className="w-5 h-5 text-[#14b8a6]" />,
};

export function SideDrawer({
  siteName,
  logoUrl,
  isOpen,
  isLoggedIn,
  language,
  gameCategories,
  onClose,
  onNavigate,
  onSelectCategory,
  onToggleLanguage,
  onLogout,
  onOpenLogin,
}: SideDrawerProps) {
  if (!isOpen) return null;

  const handleNav = (route: PageRoute) => {
    onNavigate(route);
    onClose();
  };

  const handleCategory = (cat: GameCategory) => {
    onSelectCategory(cat);
    onNavigate('home');
    onClose();
  };

  const enabledCats: OfficialGameCategory[] =
    gameCategories && gameCategories.length > 0
      ? gameCategories
          .filter((c) => c.enabled)
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((c) => c.name)
      : OFFICIAL_CATEGORIES;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-[275px] max-w-[82vw] h-full bg-[#090c0e] border-r border-white/10 flex flex-col overflow-y-auto no-scrollbar">
        <div className="h-14 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="cursor-pointer"
          >
            <BrandLogo size="sm" siteName={siteName} logoUrl={logoUrl} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-white hover:text-[#14b8a6] cursor-pointer"
            aria-label="Collapse drawer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          {[
            { label: 'Home Lobby', route: 'home' as PageRoute, icon: <Home className="w-4 h-4" /> },
            { label: 'Promotions', route: 'promotions' as PageRoute, icon: <Percent className="w-4 h-4" /> },
            { label: 'Investment Plans', route: 'investments' as PageRoute, icon: <TrendingUp className="w-4 h-4" /> },
            { label: 'VIP', route: 'vip' as PageRoute, icon: <Crown className="w-4 h-4" /> },
            { label: 'Refer Code', route: 'refer' as PageRoute, icon: <Users className="w-4 h-4" /> },
            { label: 'Bonus', route: 'bonus' as PageRoute, icon: <Gift className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.route)}
              className="w-full min-h-[42px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 flex items-center justify-between text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#0c8c84]/25 text-[#14b8a6] flex items-center justify-center">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </span>
              <span className="w-6 h-6 rounded-full bg-white text-[#090c0e] flex items-center justify-center">
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          ))}
        </div>

        <div className="px-3 py-3 border-t border-white/10">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 mb-2">
            Game Categories ({enabledCats.length})
          </p>
          <div className="grid grid-cols-2 gap-2">
            {enabledCats.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategory(cat)}
                className="flex flex-col items-center justify-center py-2 px-1 rounded-lg bg-white/[0.03] hover:bg-white/10 border border-white/5 cursor-pointer transition-colors"
              >
                <div className="h-6 flex items-center justify-center">
                  {DRAWER_ICON_MAP[cat] || <Gamepad2 className="w-5 h-5 text-[#14b8a6]" />}
                </div>
                <span className="text-[11px] font-medium text-slate-200 mt-1 text-center leading-tight line-clamp-1">
                  {cat}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-auto p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg hover:bg-white/5 flex items-center gap-3 text-sm font-semibold text-white cursor-pointer"
          >
            <Globe className="w-6 h-6 text-[#14b8a6]" />
            <span>Language</span>
            <span className="text-[#14b8a6] font-bold">{language}</span>
          </button>

          {isLoggedIn ? (
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="w-full min-h-[44px] px-2.5 py-2 rounded-lg hover:bg-red-500/10 flex items-center gap-3 text-sm font-semibold text-white cursor-pointer"
            >
              <LogOut className="w-6 h-6 text-[#14b8a6]" />
              <span>Logout</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="w-full min-h-[44px] px-2.5 py-2 rounded-lg hover:bg-white/5 flex items-center gap-3 text-sm font-semibold text-white cursor-pointer"
            >
              <LogIn className="w-6 h-6 text-[#14b8a6]" />
              <span>Login</span>
            </button>
          )}
        </div>
      </aside>

      <button
        type="button"
        onClick={onClose}
        className="relative z-10 ml-auto mr-3 mt-3 w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 cursor-pointer self-start"
        aria-label="Close drawer"
      >
        <X className="w-6 h-6" />
      </button>
    </div>
  );
}
