import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Dices,
  Fish,
  Flame,
  Gamepad2,
  Landmark,
  Layers,
  Plane,
  Radio,
  Search,
  Share2,
  ShieldAlert,
  Spade,
  Sparkles,
  Ticket,
  Trophy,
  Tv,
  Volume2,
  X,
} from 'lucide-react';
import { TOP_WINNERS } from '../data/siteData';
import { INITIAL_GAME_CATEGORIES } from '../data/gamingIntegrationData';
import {
  GameCategory,
  GameCategoryConfig,
  GameItem,
  GameProviderConfig,
  InvestmentPlan,
  Language,
  NoticeItem,
  OfficialGameCategory,
  PageRoute,
  PromoBanner,
  RecentlyPlayedEntry,
  UnifiedSiteConfig,
} from '../types';
import { BkashIcon, BrandLogo, GameTileArt, NagadIcon, QRCodeSvg } from './BrandLogo';

interface HomeViewProps {
  siteConfig: UnifiedSiteConfig;
  banners: PromoBanner[];
  notices: NoticeItem[];
  products: GameItem[];
  gameProviders: GameProviderConfig[];
  gameCategories: GameCategoryConfig[];
  recentlyPlayed: RecentlyPlayedEntry[];
  investmentPlans: InvestmentPlan[];
  isLoggedIn: boolean;
  language: Language;
  activeCategory: GameCategory;
  referCode: string;
  todayCommission: number;
  onSelectCategory: (cat: GameCategory) => void;
  onLaunchGame: (game: GameItem) => void;
  onNavigate: (route: PageRoute) => void;
  onOpenLogin: () => void;
  onToast: (msg: string) => void;
}

const CATEGORY_ICON_MAP: Record<OfficialGameCategory, React.ReactNode> = {
  'Live Casino Games': <Tv className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Slot Games': <span className="text-xs sm:text-sm font-black leading-none">777</span>,
  'Sports Betting Games': <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Live Sports': <Radio className="w-4 h-4 sm:w-5 sm:h-5" />,
  Roulette: <Flame className="w-4 h-4 sm:w-5 sm:h-5" />,
  Blackjack: <Spade className="w-4 h-4 sm:w-5 sm:h-5" />,
  Baccarat: <Crown className="w-4 h-4 sm:w-5 sm:h-5" />,
  Poker: <Layers className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Fishing Games': <Fish className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Crash Games': <Plane className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Arcade Games': <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Table Games': <Dices className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Card Games': <Spade className="w-4 h-4 sm:w-5 sm:h-5" />,
  'Lottery Games': <Ticket className="w-4 h-4 sm:w-5 sm:h-5" />,
};

function matchesCategory(game: GameItem, category: GameCategory): boolean {
  if (game.category === category) return true;
  if (category === 'Live Casino Games') return game.category === 'Casino';
  if (category === 'Slot Games') return game.category === 'Slot';
  if (category === 'Sports Betting Games') return game.category === 'Cricket';
  if (category === 'Live Sports') return game.isLive === true && game.category === 'Cricket';
  if (category === 'Crash Games') return game.category === 'Crash';
  if (category === 'Table Games') return game.category === 'Table';
  if (category === 'Fishing Games') return game.category === 'Fishing';
  if (category === 'Hot Games') return Boolean(game.featured || game.badge === 'HOT');
  return false;
}

export function HomeView({
  siteConfig,
  banners,
  notices,
  products,
  gameProviders,
  gameCategories,
  recentlyPlayed,
  investmentPlans,
  isLoggedIn,
  language,
  activeCategory,
  referCode,
  todayCommission,
  onSelectCategory,
  onLaunchGame,
  onNavigate,
  onOpenLogin,
  onToast,
}: HomeViewProps) {
  const [bannerIdx, setBannerIdx] = useState(0);
  const [winnerTab, setWinnerTab] = useState<'SLOTS' | 'CASINO' | 'CRASH' | 'TABLE'>('SLOTS');
  const [copied, setCopied] = useState(false);
  const [readMore, setReadMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProviderFilter, setSelectedProviderFilter] = useState<string>('ALL');
  const [showAllLobby, setShowAllLobby] = useState(false);
  const [localRecent, setLocalRecent] = useState<RecentlyPlayedEntry[]>([]);

  const activeBanners = banners.filter((b) => b.active);
  const effectiveBanners = activeBanners.length > 0 ? activeBanners : banners.slice(0, 1);
  const activeNotices = notices.filter((n) => n.active);
  const activePlans = investmentPlans.filter((p) => p.active);

  const enabledProviderMap = useMemo(() => {
    const map = new Map<string, GameProviderConfig>();
    gameProviders.forEach((p) => {
      map.set(p.id, p);
      map.set(p.name.toLowerCase(), p);
    });
    return map;
  }, [gameProviders]);

  const getProviderForGame = (game: GameItem): GameProviderConfig | undefined => {
    if (game.providerId && enabledProviderMap.has(game.providerId)) {
      return enabledProviderMap.get(game.providerId);
    }
    return enabledProviderMap.get(game.provider.toLowerCase());
  };

  // Respect Admin Provider Enable/Disable & strict AG Open Platform filter
  const activeProducts = useMemo(() => {
    return products.filter((g) => {
      if (g.active === false || g.artType === 'provider') return false;
      if (g.providerId !== 'ag-open-platform') return false;
      const prov = getProviderForGame(g);
      if (prov && !prov.enabled) return false;
      return true;
    });
  }, [products, enabledProviderMap]);

  const enabledCategories = useMemo(() => {
    const source = gameCategories.length > 0 ? gameCategories : INITIAL_GAME_CATEGORIES;
    return source
      .filter((c) => c.enabled)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [gameCategories]);

  useEffect(() => {
    if (effectiveBanners.length === 0) return;
    const timer = setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % effectiveBanners.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [effectiveBanners.length]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((g) => {
      if (selectedProviderFilter !== 'ALL') {
        const provMatch =
          g.providerId === selectedProviderFilter ||
          g.provider.toLowerCase() === selectedProviderFilter.toLowerCase();
        if (!provMatch) return false;
      }
      if (q) {
        return (
          g.title.toLowerCase().includes(q) ||
          (g.zhTitle || '').toLowerCase().includes(q) ||
          g.provider.toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          (g.gameCode || '').toLowerCase().includes(q) ||
          (g.agGameId || '').toLowerCase().includes(q) ||
          (g.officialGameId || '').toLowerCase().includes(q)
        );
      }
      if (showAllLobby) return true;
      return matchesCategory(g, activeCategory);
    });
  }, [activeProducts, activeCategory, searchQuery, selectedProviderFilter, showAllLobby]);

  const featuredGames = useMemo(
    () => activeProducts.filter((g) => g.featured).slice(0, 8),
    [activeProducts]
  );

  const liveGames = useMemo(
    () =>
      activeProducts
        .filter(
          (g) =>
            g.isLive ||
            g.category === 'Live Casino Games' ||
            g.category === 'Live Sports' ||
            g.category === 'Casino'
        )
        .slice(0, 8),
    [activeProducts]
  );

  const slotGames = useMemo(
    () =>
      activeProducts
        .filter((g) => g.category === 'Slot Games' || g.category === 'Slot')
        .slice(0, 12),
    [activeProducts]
  );

  const combinedRecent = useMemo(() => {
    const seen = new Set<string>();
    const list: RecentlyPlayedEntry[] = [];
    [...recentlyPlayed, ...localRecent].forEach((entry) => {
      if (!seen.has(entry.gameId)) {
        seen.add(entry.gameId);
        list.push(entry);
      }
    });
    return list.slice(0, 8);
  }, [recentlyPlayed, localRecent]);

  const handleGameClick = (item: GameItem) => {
    if (!item.active) {
      onToast('This game is currently disabled by Admin.');
      return;
    }
    setLocalRecent((prev) => [
      {
        id: `local-${item.id}`,
        uid: 'guest',
        gameId: item.id,
        gameTitle: item.title,
        provider: item.provider,
        providerId: item.providerId,
        category: item.category,
        artType: item.artType,
        accentFrom: item.accentFrom,
        accentTo: item.accentTo,
        playedAt: new Date().toISOString(),
      },
      ...prev.filter((r) => r.gameId !== item.id),
    ]);
    onLaunchGame(item);
  };

  const filteredWinners = TOP_WINNERS.filter((w) => w.category === winnerTab);
  const displayWinners = filteredWinners.length > 0 ? filteredWinners : TOP_WINNERS.slice(0, 4);

  const safeIdx = effectiveBanners.length > 0 ? bannerIdx % effectiveBanners.length : 0;
  const activeBanner = effectiveBanners[safeIdx] || {
    id: 'default',
    kicker: 'FIRST DEPOSIT',
    headline: siteConfig.promoBannerTitle || '100% BONUS',
    subline: 'FOR NEW MEMBER · INSTANT CREDITED',
    badge: '100% BONUS',
    theme: 'emerald' as const,
    active: true,
  };
  const bannerThemes = {
    emerald: 'from-[#062925] via-[#0b5c49] to-[#052320]',
    teal: 'from-[#06232d] via-[#0c6870] to-[#051d24]',
    gold: 'from-[#291b04] via-[#6e4707] to-[#231603]',
    crimson: 'from-[#2b090d] via-[#6b1523] to-[#1f060a]',
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(referCode);
    setCopied(true);
    onToast(`Referral code ${referCode} copied!`);
    setTimeout(() => setCopied(false), 1800);
  };

  const shareReferral = () => {
    const shareUrl = `${window.location.origin}/?ref=${referCode}`;
    if (navigator.share) {
      navigator.share({
        title: `${siteConfig.siteName} — Join & Get Bonus`,
        text: `Use my referral code ${referCode} on ${siteConfig.siteName}!`,
        url: shareUrl,
      }).catch(() => {
        navigator.clipboard?.writeText(shareUrl);
        onToast('Referral link copied!');
      });
    } else {
      navigator.clipboard?.writeText(shareUrl);
      onToast('Referral link copied!');
    }
  };

  const renderGameCard = (item: GameItem) => {
    const prov = getProviderForGame(item);
    const isOfficialApi = item.launchMode === 'Official API';
    const isProviderReady =
      prov &&
      prov.enabled &&
      prov.commercialLicenseVerified &&
      prov.officialApiApproved &&
      prov.connectionStatus === 'Connected';

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleGameClick(item)}
        className="group relative aspect-square rounded-xl overflow-hidden border border-white/10 hover:border-[#14b8a6] bg-[#13191c] shadow-sm transition-transform active:scale-[0.97] cursor-pointer text-left"
      >
        <GameTileArt
          artType={item.artType}
          title={item.title}
          provider={item.provider}
          accentFrom={item.accentFrom}
          accentTo={item.accentTo}
          imageUrl={item.imageUrl}
        />

        {item.badge && (
          <span
            className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
              item.badge === 'LIVE' ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-950'
            }`}
          >
            {item.badge}
          </span>
        )}

        {isOfficialApi ? (
          <span
            className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase tracking-wide ${
              isProviderReady
                ? 'bg-emerald-500/90 text-slate-950'
                : 'bg-black/80 text-amber-300 border border-amber-400/35'
            }`}
          >
            {isProviderReady ? 'OFFICIAL API' : 'API PENDING'}
          </span>
        ) : (
          item.price > 0 && (
            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-emerald-300 text-[9px] font-mono font-bold">
              ৳{item.price}
            </span>
          )
        )}

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2 py-1.5 flex items-center justify-between gap-1">
          <span className="text-[10px] font-bold text-white truncate">{item.title}</span>
          <span className="text-[9px] font-semibold text-teal-300 shrink-0 truncate max-w-[42%]">
            {item.provider}
          </span>
        </div>
      </button>
    );
  };

  const connectedProvidersCount = gameProviders.filter(
    (p) => p.enabled && p.connectionStatus === 'Connected'
  ).length;

  return (
    <div className="pb-20">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 pt-2 space-y-3.5">
        {/* Hero Promo Carousel */}
        <section className="relative rounded-xl overflow-hidden border border-white/10">
          <div
            className={`relative bg-gradient-to-r ${bannerThemes[activeBanner.theme || 'emerald']} px-4 sm:px-8 py-5 sm:py-8 min-h-[145px] sm:min-h-[190px] flex items-center justify-between transition-all duration-300`}
          >
            {activeBanner.imageUrl && (
              <>
                <img
                  src={activeBanner.imageUrl}
                  alt={activeBanner.headline}
                  className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/30 pointer-events-none" />
              </>
            )}
            <div className="max-w-xl z-10 relative">
              <div className="flex items-center gap-2 mb-1">
                <BrandLogo size="sm" siteName={siteConfig.siteName} logoUrl={siteConfig.logoUrl} />
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-400 text-slate-950">
                  {activeBanner.badge}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-bold uppercase tracking-wider text-teal-200">
                {activeBanner.kicker}
              </p>
              <h1
                className="text-2xl sm:text-4xl font-extrabold italic uppercase tracking-tight text-amber-300 leading-none my-1"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {safeIdx === 0 && siteConfig.promoBannerTitle && !activeBanner.imageUrl
                  ? siteConfig.promoBannerTitle
                  : activeBanner.headline}
              </h1>
              <p className="text-[11px] sm:text-xs font-semibold text-white/85">
                {activeBanner.subline}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (isLoggedIn ? onNavigate('deposit') : onOpenLogin())}
                  className="px-3.5 py-1.5 rounded bg-[#14b8a6] hover:bg-[#0ea59c] text-slate-950 font-extrabold text-xs uppercase cursor-pointer transition-colors"
                >
                  {isLoggedIn ? 'Deposit Now' : 'Claim Bonus'}
                </button>
                <div className="flex items-center gap-1.5">
                  <BkashIcon className="w-5 h-5" />
                  <NagadIcon className="w-5 h-5" />
                </div>
              </div>
            </div>

            <div className="hidden sm:flex relative z-10 items-center justify-center w-36 h-36 rounded-2xl bg-white/5 border border-white/10 shrink-0">
              <div className="text-center">
                <span
                  className="block text-4xl font-black italic text-amber-300"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  100%
                </span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-teal-200">
                  INSTANT PAY
                </span>
              </div>
            </div>
          </div>

          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
            {effectiveBanners.map((b, i) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBannerIdx(i)}
                aria-label={`Slide ${i + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === safeIdx ? 'w-5 bg-[#14b8a6]' : 'w-1.5 bg-white/40'
                }`}
              />
            ))}
          </div>
        </section>

        {/* Announcement Marquee Bar */}
        <div className="bg-[#0d1214] border border-white/10 rounded-lg px-3 py-2 flex items-center gap-2.5 overflow-hidden">
          <Volume2 className="w-4 h-4 text-[#14b8a6] shrink-0" />
          <div className="overflow-hidden flex-1">
            <p className="animate-marquee text-xs font-medium text-slate-200">
              {language === 'Bangla'
                ? siteConfig.marqueeMessageBn || siteConfig.marqueeMessage
                : siteConfig.marqueeMessage}
            </p>
          </div>
        </div>

        {/* Live Admin Notices */}
        {activeNotices.length > 0 && (
          <div className="space-y-1.5">
            {activeNotices.slice(0, 2).map((n) => (
              <div
                key={n.id}
                className={`rounded-lg px-3 py-2 border text-xs flex items-center justify-between gap-2 ${
                  n.level === 'alert'
                    ? 'bg-red-950/40 border-red-500/35 text-red-100'
                    : n.level === 'promo'
                    ? 'bg-amber-950/35 border-amber-400/35 text-amber-100'
                    : 'bg-[#082c2a] border-[#14b8a6]/35 text-teal-100'
                }`}
              >
                <div className="min-w-0">
                  <span className="font-extrabold mr-2">{n.title}:</span>
                  <span className="opacity-90">
                    {language === 'Bangla' && n.messageBn ? n.messageBn : n.message}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Game Lobby Search & Licensed Provider Filter */}
        <section className="bg-[#11171a] border border-white/10 rounded-xl p-2.5 sm:p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search official AG games, ID, or provider..."
                className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#090d0f] border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#14b8a6]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={selectedProviderFilter}
                onChange={(e) => setSelectedProviderFilter(e.target.value)}
                aria-label="Filter by Game Provider"
                className="h-9 px-2.5 rounded-lg bg-[#090d0f] border border-white/10 text-xs font-semibold text-white focus:outline-none focus:border-[#14b8a6]"
              >
                <option value="ALL">All Providers ({gameProviders.filter((p) => p.enabled).length})</option>
                {gameProviders
                  .filter((p) => p.enabled)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.connectionStatus})
                    </option>
                  ))}
              </select>

              <button
                type="button"
                onClick={() => setShowAllLobby(!showAllLobby)}
                className={`h-9 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                  showAllLobby
                    ? 'bg-[#14b8a6] text-slate-950 border-[#14b8a6]'
                    : 'bg-[#090d0f] text-slate-200 border-white/10 hover:border-white/25'
                }`}
              >
                {showAllLobby ? 'Showing All' : 'All Games'}
              </button>
            </div>
          </div>

          {/* 14 Game Categories Bar */}
          <div className="flex items-center overflow-x-auto no-scrollbar border-t border-white/10 pt-2 gap-1.5">
            {enabledCategories.map((cat) => {
              const active = !showAllLobby && activeCategory === cat.name;
              const icon = CATEGORY_ICON_MAP[cat.name] || <Gamepad2 className="w-4 h-4" />;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setShowAllLobby(false);
                    onSelectCategory(cat.name);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'border-[#14b8a6] text-[#14b8a6] bg-[#0c8c84]/15'
                      : 'border-white/5 bg-[#0a0e10] text-slate-300 hover:text-white hover:border-white/15'
                  }`}
                >
                  {icon}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Category / Search Games Grid */}
        <section aria-label={showAllLobby ? 'All Games' : activeCategory} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <span>
                {searchQuery.trim()
                  ? `Search Results (${filteredGames.length})`
                  : showAllLobby
                  ? `Full Game Lobby (${filteredGames.length})`
                  : `${activeCategory} (${filteredGames.length})`}
              </span>
            </h2>
            <span className="text-[11px] font-medium text-slate-400">
              Official Providers Connected: {connectedProvidersCount}/{gameProviders.length}
            </span>
          </div>

          {filteredGames.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#13191c] p-6 text-center space-y-2">
              <p className="text-xs text-slate-300 font-medium">
                No active games found matching your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedProviderFilter('ALL');
                  setShowAllLobby(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0c8c84] text-white text-xs font-bold cursor-pointer"
              >
                Show All Games
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
              {filteredGames.map((item) => renderGameCard(item))}
            </div>
          )}
        </section>

        {/* Recently Played Games */}
        {combinedRecent.length > 0 && (
          <section className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#14b8a6]" />
                <span>Recently Played Games</span>
              </h2>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {combinedRecent.map((recent) => {
                const fullGame = activeProducts.find((g) => g.id === recent.gameId);
                if (fullGame) return renderGameCard(fullGame);
                return null;
              })}
            </div>
          </section>
        )}

        {/* Featured Games Section */}
        {featuredGames.length > 0 && (
          <section className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Featured Games</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowAllLobby(true)}
                className="text-xs font-semibold text-[#14b8a6] hover:underline cursor-pointer"
              >
                Browse All &rarr;
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
              {featuredGames.map((item) => renderGameCard(item))}
            </div>
          </section>
        )}

        {/* Live Game Section (Honest Official API status) */}
        {liveGames.length > 0 && (
          <section className="bg-[#0e1518] border border-white/10 rounded-xl p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-red-400" />
                <h2 className="text-sm sm:text-base font-bold text-white">
                  Live Casino &amp; Live Sports Section
                </h2>
                <span className="px-2 py-0.5 rounded bg-red-600/90 text-white text-[10px] font-black tracking-wider">
                  OFFICIAL API
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAllLobby(false);
                  onSelectCategory('Live Casino Games');
                }}
                className="text-xs font-semibold text-[#14b8a6] hover:underline cursor-pointer"
              >
                Open Live Lobby &rarr;
              </button>
            </div>
            {connectedProvidersCount === 0 && (
              <div className="rounded-lg bg-amber-950/30 border border-amber-400/25 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Live streams only launch via verified Official AG Open Platform V5.0.0 APIs once
                  AG server credentials are configured in the backend environment.
                </span>
              </div>
            )}
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
              {liveGames.map((item) => renderGameCard(item))}
            </div>
          </section>
        )}

        {/* Slot Game Section + Licensed Providers Directory */}
        {slotGames.length > 0 && activeCategory !== 'Slot Games' && !showAllLobby && (
          <section className="bg-[#0e1518] border border-white/10 rounded-xl p-3 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black">
                  777
                </span>
                <h2 className="text-sm sm:text-base font-bold text-white">Slot Games Section</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAllLobby(false);
                  onSelectCategory('Slot Games');
                }}
                className="text-xs font-semibold text-[#14b8a6] hover:underline cursor-pointer"
              >
                View Slot Lobby &rarr;
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedProviderFilter('ALL')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  selectedProviderFilter === 'ALL'
                    ? 'bg-[#14b8a6] text-slate-950'
                    : 'bg-[#172125] text-slate-300 border border-white/10'
                }`}
              >
                All Studios
              </button>
              {gameProviders
                .filter((p) => p.enabled)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProviderFilter(p.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                      selectedProviderFilter === p.id
                        ? 'bg-[#14b8a6] text-slate-950'
                        : 'bg-[#172125] text-slate-200 border border-white/10'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        p.connectionStatus === 'Connected' ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
              {slotGames.map((item) => renderGameCard(item))}
            </div>
          </section>
        )}

        {/* Live Investment Plans Section */}
        {activePlans.length > 0 && (
          <section className="bg-[#082422] rounded-xl p-3.5 sm:p-5 border border-[#0f766e]/70 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white">Investment Plans</h2>
                <p className="text-[11px] text-teal-200/80">
                  Daily profit plans synced live from Admin
                </p>
              </div>
              <button
                type="button"
                onClick={() => (isLoggedIn ? onNavigate('investments') : onOpenLogin())}
                className="px-3 py-1.5 rounded-lg bg-[#0c8c84] hover:bg-[#14b8a6] text-xs font-bold text-white cursor-pointer"
              >
                View All Plans &rarr;
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activePlans.slice(0, 3).map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-lg bg-[#051817] border border-white/10 p-3 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold text-amber-300 truncate">
                        {plan.name}
                      </h3>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold shrink-0">
                        {plan.dailyReturnPct}% / day
                      </span>
                    </div>
                    {plan.description && (
                      <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
                        {plan.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/10">
                    <span className="font-mono text-teal-200">
                      ৳{plan.minAmount.toLocaleString()} - ৳{plan.maxAmount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => (isLoggedIn ? onNavigate('investments') : onOpenLogin())}
                      className="text-amber-300 font-bold hover:underline cursor-pointer"
                    >
                      Invest ({plan.durationDays}d)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Referral Program Card */}
        <section className="bg-[#064e4b] rounded-xl p-3.5 sm:p-5 border border-[#0f766e]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-white">Referral Program</h2>
            <button
              type="button"
              onClick={() => (isLoggedIn ? onNavigate('refer') : onOpenLogin())}
              className="text-xs font-semibold text-teal-200 hover:text-white cursor-pointer"
            >
              Details &rarr;
            </button>
          </div>

          <div className="bg-[#051a19] rounded-lg px-4 py-3 text-center border border-white/10 mb-3.5">
            <p className="text-sm sm:text-base font-extrabold text-amber-300 tracking-tight">
              EARN FREE UNLIMITED ৳1,000 + 2%
            </p>
            <p className="text-xs font-bold text-white uppercase tracking-wide mt-0.5">
              LIFETIME UNLIMITED DEPOSIT COMMISSION
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center">
            <div className="flex justify-center">
              <QRCodeSvg value={`${siteConfig.domain}/?ref=${referCode}`} size={136} />
            </div>

            <div className="space-y-2.5">
              <div>
                <p className="text-xs text-teal-100 mb-1 flex items-center gap-1.5">
                  <span>Referral Code</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
                </p>
                <div className="flex items-center justify-between bg-[#052927] border border-teal-500/30 rounded-lg px-3 h-10">
                  <span className="font-mono text-sm font-bold text-white">{referCode}</span>
                  <button
                    type="button"
                    onClick={copyCode}
                    className="text-teal-200 hover:text-white p-1 cursor-pointer"
                    aria-label="Copy referral code"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs text-teal-100 mb-1">Today Commission</p>
                <div className="bg-[#052927] border border-teal-500/30 rounded-lg px-3 h-10 flex items-center font-mono text-sm font-bold text-white tabular-nums">
                  {todayCommission}
                </div>
              </div>

              <button
                type="button"
                onClick={shareReferral}
                className="w-full sm:w-auto px-5 h-10 rounded-lg bg-[#0b817a] hover:bg-[#14b8a6] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4" />
                <span>Share Now</span>
              </button>
            </div>
          </div>
        </section>

        {/* Top Winners LIVE Section */}
        <section className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white">Top Winners</h2>
            <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black tracking-wider">
              LIVE
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['SLOTS', 'CASINO', 'CRASH', 'TABLE'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setWinnerTab(tab)}
                className={`px-4 py-1.5 rounded-full text-xs font-extrabold tracking-wide cursor-pointer transition-colors whitespace-nowrap ${
                  winnerTab === tab
                    ? 'bg-[#14b8a6] text-slate-950'
                    : 'bg-[#141a1d] text-slate-300 border border-white/10 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex md:grid md:grid-cols-4 gap-3 overflow-x-auto no-scrollbar pb-1">
            {displayWinners.map((w) => (
              <div
                key={w.id}
                className="min-w-[165px] sm:min-w-[190px] md:min-w-0 bg-[#07423f] border border-[#0f766e]/60 rounded-xl p-2.5 shrink-0"
              >
                <div className="aspect-[4/3] rounded-lg overflow-hidden mb-2 border border-white/10">
                  <GameTileArt
                    artType={w.artType}
                    title={w.gameTitle}
                    provider="WINNER"
                    accentFrom="#0f766e"
                    accentTo="#042f2e"
                  />
                </div>
                <p className="text-xs font-bold text-white truncate">{w.gameTitle}</p>
                <p className="text-[11px] font-semibold text-teal-200 truncate">{w.maskedUser}</p>
                <p className="text-[10px] font-mono text-teal-300/80 mt-0.5 tabular-nums">
                  {w.timestamp}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5 text-sm font-extrabold text-white tabular-nums">
                  <span className="w-4 h-4 rounded-full bg-[#14b8a6] text-slate-950 text-[10px] font-black flex items-center justify-center">
                    ৳
                  </span>
                  <span>{w.amount.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="mt-6 bg-[#064542] border-t border-[#0d736e] px-4 sm:px-6 py-6 text-white">
        <div className="max-w-7xl mx-auto space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-5">
            <div>
              <p className="text-xs font-semibold text-teal-100 mb-2">Payment Methods</p>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded bg-white/10 flex items-center justify-center">
                  <Landmark className="w-4 h-4 text-teal-200" />
                </span>
                <BkashIcon className="w-7 h-7" />
                <NagadIcon className="w-7 h-7" />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-teal-100 mb-2">Follow Us</p>
              <div className="flex items-center gap-2">
                <a
                  href={siteConfig.telegramLink || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-[10px] font-bold"
                >
                  TG
                </a>
                <a
                  href={siteConfig.facebookLink || '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-[10px] font-bold"
                >
                  FB
                </a>
                <a
                  href={`https://wa.me/${siteConfig.whatsappNumber.replace(/[^0-9]/g, '').replace(/^0/, '880')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-[10px] font-bold"
                >
                  WA
                </a>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-teal-100 mb-2">Gaming License</p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black/25 border border-white/15 text-[10px] font-bold">
                <span className="text-amber-300">GC</span>
                <span>GAMING CURACAO</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <p className="text-xs font-semibold text-teal-100 mb-1.5">Certifications</p>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold text-teal-100/90">
                <span className="px-2 py-1 rounded bg-black/25">CASINOS ANALYZER</span>
                <span className="px-2 py-1 rounded bg-black/25">iTech Labs</span>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-teal-100 mb-1.5">Community Website</p>
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="w-7 h-7 rounded-full border border-white/50 flex items-center justify-center">
                  18+
                </span>
                <span className="px-2 py-1 rounded bg-black/25">GamCare</span>
              </div>
            </div>
          </div>

          <div className="border-t border-white/15 pt-4 space-y-2">
            <h3 className="text-lg sm:text-xl font-extrabold text-amber-300 leading-snug">
              {siteConfig.siteName} - Official Licensed Gaming Integration Lobby
            </h3>
            <p className="text-xs sm:text-sm text-teal-50/90 leading-relaxed">
              {siteConfig.siteName} connects directly to the official AG Game Open Platform V5.0.0
              catalog ({activeProducts.length} active AG games) with server-side HMAC-SHA256
              request signing and atomic Single Wallet balance callbacks.
            </p>
            {readMore && (
              <p className="text-xs sm:text-sm text-teal-50/90 leading-relaxed">
                Real-money AG Open Platform games launch exclusively when official merchant
                credentials (`AG_API_BASE_URL`, `AG_MERCHANT_CODE`, `AG_SECRET_KEY`) are active on
                the backend server.
              </p>
            )}
            <button
              type="button"
              onClick={() => setReadMore(!readMore)}
              className="text-xs font-bold text-amber-300 hover:underline cursor-pointer"
            >
              {readMore ? 'Read Less' : 'Read More'}
            </button>
          </div>

          <div className="border-t border-white/15 pt-4 flex flex-col items-center text-center space-y-2">
            <BrandLogo size="lg" siteName={siteConfig.siteName} logoUrl={siteConfig.logoUrl} />
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-teal-100">
              <button
                type="button"
                onClick={() => onNavigate('refer')}
                className="hover:underline cursor-pointer"
              >
                Affiliate
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vip')}
                className="hover:underline cursor-pointer"
              >
                Responsible Gaming
              </button>
              <button
                type="button"
                onClick={() => onNavigate('promotions')}
                className="hover:underline cursor-pointer"
              >
                About us
              </button>
            </div>
            <p className="text-[11px] text-teal-200/80">
              Copyright &copy; {siteConfig.copyrightYear} {siteConfig.domain} rights are reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
