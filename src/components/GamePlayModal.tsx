import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, Play, ShieldCheck, Sparkles, X } from 'lucide-react';
import { GameItem, GameProviderConfig } from '../types';
import { GameTileArt } from './BrandLogo';

interface GamePlayModalProps {
  game: GameItem | null;
  providerConfig?: GameProviderConfig;
  isLoggedIn: boolean;
  balance: number;
  onClose: () => void;
  onOpenLogin: () => void;
  onOpenDeposit: () => void;
  onPlaceBet: (
    game: GameItem,
    stake: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onOfficialLaunch?: (
    game: GameItem,
    providerConfig?: GameProviderConfig
  ) => Promise<{
    ok: boolean;
    launchBlocked?: boolean;
    errorCode?: string;
    reason: string;
    gameUrl?: string;
    expireTime?: number;
  }>;
}

export function GamePlayModal({
  game,
  providerConfig,
  isLoggedIn,
  balance,
  onClose,
  onOpenLogin,
  onOpenDeposit,
  onPlaceBet,
  onOfficialLaunch,
}: GamePlayModalProps) {
  const [stake, setStake] = useState(50);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [launchInfo, setLaunchInfo] = useState<{
    blocked: boolean;
    code?: string;
    reason: string;
    gameUrl?: string;
    expireTime?: number;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (game) {
      setStake(game.price > 0 ? game.price : 50);
      setSubmitted(null);
      setErrorMsg(null);
      setLaunchInfo(null);
    }
  }, [game]);

  if (!game) return null;

  const isOfficialApi = game.launchMode === 'Official API';
  const hasLiveIframe = Boolean(launchInfo && !launchInfo.blocked && launchInfo.gameUrl);

  const handleLaunchOfficial = async () => {
    setErrorMsg(null);
    setLaunchInfo(null);
    if (!game.active) {
      setErrorMsg('This game is currently unavailable or delisted.');
      return;
    }
    if (!isLoggedIn) {
      onClose();
      onOpenLogin();
      return;
    }
    if (!onOfficialLaunch) {
      setLaunchInfo({
        blocked: true,
        code: 'API_NOT_CONFIGURED',
        reason: 'Official AG Game Launch endpoint is not connected.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await onOfficialLaunch(game, providerConfig);
      setLaunchInfo({
        blocked: !res.ok || Boolean(res.launchBlocked),
        code: res.errorCode,
        reason: res.reason,
        gameUrl: res.gameUrl,
        expireTime: res.expireTime,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlayCatalog = async () => {
    setErrorMsg(null);
    if (!game.active) {
      setErrorMsg('This product is disabled by Admin.');
      return;
    }
    if (!isLoggedIn) {
      onClose();
      onOpenLogin();
      return;
    }
    if (balance < stake) {
      onClose();
      onOpenDeposit();
      return;
    }
    setSubmitting(true);
    try {
      const res = await onPlaceBet(game, stake);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not place bet.');
      } else {
        setSubmitted(`ORDER / BET SUBMITTED (৳${stake})`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const quickStakes = Array.from(
    new Set([game.price > 0 ? game.price : 50, 50, 100, 500])
  ).slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xs">
      <div
        className={`w-full ${
          hasLiveIframe ? 'max-w-5xl' : 'max-w-md'
        } bg-[#111619] border border-white/15 rounded-2xl overflow-hidden shadow-2xl max-h-[94vh] overflow-y-auto transition-all`}
      >
        <div className="bg-[#0b817a] px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-white truncate">
              {game.title}
              {game.zhTitle ? ` (${game.zhTitle})` : ''}
            </h3>
            <p className="text-[11px] text-teal-100 truncate">
              {game.provider} &middot; {game.category}
              {game.agGameId ? ` · ${game.agGameId}` : ''}
              {game.officialGameId ? ` · ID ${game.officialGameId}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasLiveIframe && (
              <button
                type="button"
                onClick={() => {
                  setLaunchInfo(null);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-black/35 hover:bg-black/55 text-xs font-bold text-white cursor-pointer"
              >
                Exit Game
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setErrorMsg(null);
                setLaunchInfo(null);
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-black/25 flex items-center justify-center text-white cursor-pointer"
              aria-label="Close game"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {hasLiveIframe && launchInfo?.gameUrl ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 bg-[#0b1012] border border-white/10 rounded-xl px-3.5 py-2">
                <span className="flex items-center gap-1.5 text-emerald-300 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  Live AG Game Session Active
                </span>
                <span className="font-mono text-white">
                  Wallet: BDT {balance.toFixed(2)}
                </span>
              </div>
              <iframe
                src={launchInfo.gameUrl}
                title={game.title}
                allow="autoplay; fullscreen"
                className="w-full h-[68vh] min-h-[420px] rounded-xl border border-white/15 bg-black"
              />
            </div>
          ) : (
            <>
              <div className="h-40 rounded-xl overflow-hidden border border-white/10 relative">
                <GameTileArt
                  artType={game.artType}
                  title={game.title}
                  provider={game.provider}
                  accentFrom={game.accentFrom}
                  accentTo={game.accentTo}
                  imageUrl={game.imageUrl}
                />
                {submitted && (
                  <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center text-center p-4">
                    <Sparkles className="w-7 h-7 mb-1 text-teal-300" />
                    <p className="text-base font-black text-teal-300">{submitted}</p>
                    <p className="text-[11px] text-slate-300 mt-1">
                      Recorded in Database &middot; Settles via Admin Panel
                    </p>
                  </div>
                )}
              </div>

              {game.description && (
                <p className="text-xs text-slate-300 leading-relaxed bg-[#0c1012] border border-white/10 rounded-lg px-3 py-2">
                  {game.description}
                </p>
              )}

              {/* AG Open Platform Integration Summary */}
              <div className="rounded-xl bg-[#0b1012] border border-white/10 p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Integration Protocol</span>
                  <span className="font-bold text-teal-300">AG Open Platform V5.0.0</span>
                </div>
                {game.agGameId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">AG Game Code</span>
                    <span className="font-mono text-white truncate">{game.agGameId}</span>
                  </div>
                )}
                {game.officialGameId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">Official Game ID</span>
                    <span className="font-mono text-white">{game.officialGameId}</span>
                  </div>
                )}
                {providerConfig && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">AG API Status</span>
                    <span
                      className={`font-bold ${
                        providerConfig.connectionStatus === 'Connected'
                          ? 'text-emerald-400'
                          : providerConfig.connectionStatus === 'Disconnected'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                      }`}
                    >
                      {providerConfig.connectionStatus}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Wallet Balance</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {isLoggedIn ? `BDT ${balance.toFixed(2)}` : 'Sign in required'}
                </span>
              </div>
            </>
          )}

          {isOfficialApi ? (
            !hasLiveIframe && (
              <>
                {launchInfo && (
                  <div
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                      launchInfo.blocked
                        ? 'bg-amber-950/40 border-amber-400/40 text-amber-100'
                        : 'bg-emerald-950/40 border-emerald-400/40 text-emerald-100'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-extrabold">
                      {launchInfo.blocked ? (
                        <>
                          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>Launch Blocked ({launchInfo.code || 'AG_API_REQUIRED'})</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                          <span>Official AG Session Ready</span>
                        </>
                      )}
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-95">{launchInfo.reason}</p>
                    {launchInfo.blocked && (
                      <p className="text-[10px] text-slate-300 pt-1 border-t border-white/10">
                        Required server environment variables: AG_API_BASE_URL, AG_MERCHANT_CODE,
                        and AG_SECRET_KEY.
                      </p>
                    )}
                  </div>
                )}

                {errorMsg && <p className="text-xs text-red-400 font-semibold">{errorMsg}</p>}

                <button
                  type="button"
                  onClick={handleLaunchOfficial}
                  disabled={submitting || !game.active}
                  className="w-full h-11 rounded-xl bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {isLoggedIn ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {!game.active
                      ? 'Unavailable / Delisted'
                      : !isLoggedIn
                      ? 'Sign In to Launch Game'
                      : submitting
                      ? 'Connecting to AG Game API...'
                      : 'Launch Official AG Game'}
                  </span>
                </button>
              </>
            )
          ) : (
            <>
              <div>
                <p className="text-xs font-semibold text-slate-300 mb-1.5">
                  Select Stake / Price
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {quickStakes.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setStake(amt)}
                      className={`h-9 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors ${
                        stake === amt
                          ? 'bg-[#14b8a6] text-slate-950'
                          : 'bg-[#1a2226] text-white border border-white/10'
                      }`}
                    >
                      ৳{amt}
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && <p className="text-xs text-red-400 font-semibold">{errorMsg}</p>}

              <button
                type="button"
                onClick={handlePlayCatalog}
                disabled={submitting || !game.active}
                className="w-full h-11 rounded-xl bg-[#0c8c84] hover:bg-[#14b8a6] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {!game.active
                    ? 'Disabled by Admin'
                    : !isLoggedIn
                    ? 'Sign In to Play'
                    : balance < stake
                    ? 'Deposit Funds to Play'
                    : submitting
                    ? 'Submitting...'
                    : `Confirm Bet / Order (৳${stake})`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
