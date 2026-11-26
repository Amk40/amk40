import React, { useMemo, useState } from 'react';
import { SITE_CONFIG } from '../data/siteData';
import { GameItem } from '../types';

export function BrandLogo({
  size = 'md',
  siteName,
  logoUrl,
}: {
  size?: 'sm' | 'md' | 'lg';
  siteName?: string;
  logoUrl?: string;
}) {
  const sizes = {
    sm: 'text-xl',
    md: 'text-2xl',
    lg: 'text-4xl',
  };
  const imgSizes = {
    sm: 'h-6 w-6',
    md: 'h-7 w-7',
    lg: 'h-10 w-10',
  };

  const name = (siteName || SITE_CONFIG.fullName).trim() || 'AMK40';
  const splitAt = name === 'AMK40' ? 3 : Math.max(2, Math.ceil(name.length / 2));
  const prefix = name.slice(0, splitAt);
  const suffix = name.slice(splitAt);

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-extrabold italic tracking-tight select-none whitespace-nowrap shrink-0 ${sizes[size]}`}
      style={{ fontFamily: 'var(--font-display)' }}
    >
      {logoUrl && (logoUrl.startsWith('https://') || logoUrl.startsWith('http://')) && (
        <img
          src={logoUrl}
          alt={name}
          className={`${imgSizes[size]} rounded object-cover border border-white/15 shrink-0`}
        />
      )}
      <span className="inline-flex items-baseline">
        <span className="text-white">{prefix}</span>
        {suffix && <span className="text-[#14b8a6]">{suffix}</span>}
      </span>
    </span>
  );
}

export function BkashIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#E2136E" />
      <path d="M10 11l9 7-4 8-5-15z" fill="#ffffff" />
      <path d="M19 18l8-4-7 11-1-7z" fill="#F9A8D4" />
      <path d="M15 26l4-8 6 4-10 4z" fill="#ffffff" opacity="0.9" />
    </svg>
  );
}

export function NagadIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#F25C19" />
      <circle cx="18" cy="18" r="10" fill="#FFD166" opacity="0.22" />
      <path
        d="M12 24c0-5.5 4-10.5 9.5-12-1.5 3.5-1 7 2 9.5-3.2 2.4-7.5 3-11.5 2.5z"
        fill="#ffffff"
      />
      <circle cx="21" cy="14" r="2.2" fill="#F25C19" />
    </svg>
  );
}

export function RocketIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#8C3494" />
      <path d="M18 7l5 10-5 12-5-12 5-10z" fill="#ffffff" />
      <circle cx="18" cy="16" r="2.3" fill="#8C3494" />
    </svg>
  );
}

export function UpayIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#0066B3" />
      <path d="M11 12v8a7 7 0 0014 0v-8h-3.5v8a3.5 3.5 0 01-7 0v-8H11z" fill="#FACC15" />
    </svg>
  );
}

export function BankTransferIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="8" fill="#0F766E" />
      <path d="M18 7l10 5.5v2H8v-2L18 7z" fill="#FDE047" />
      <rect x="10.5" y="16" width="3" height="9" rx="1" fill="#ffffff" />
      <rect x="16.5" y="16" width="3" height="9" rx="1" fill="#ffffff" />
      <rect x="22.5" y="16" width="3" height="9" rx="1" fill="#ffffff" />
      <rect x="8" y="26.5" width="20" height="2.5" rx="1" fill="#99F6E4" />
    </svg>
  );
}

export function PaymentCompanyLogo({
  name,
  logoUrl,
  accentColor,
  className = 'w-6 h-6',
}: {
  name: string;
  logoUrl?: string;
  accentColor?: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl =
    logoUrl && (logoUrl.startsWith('https://') || logoUrl.startsWith('http://'))
      ? logoUrl.trim()
      : '';

  if (safeUrl && !imgFailed) {
    return (
      <img
        src={safeUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} rounded-lg object-cover bg-white/95 p-0.5 border border-black/10 shrink-0`}
      />
    );
  }

  const norm = name.trim().toLowerCase();
  if (norm === 'bkash' || norm.includes('bkash')) return <BkashIcon className={className} />;
  if (norm === 'nagad' || norm.includes('nagad')) return <NagadIcon className={className} />;
  if (norm === 'rocket' || norm.includes('rocket')) return <RocketIcon className={className} />;
  if (norm === 'upay' || norm.includes('upay')) return <UpayIcon className={className} />;
  if (norm === 'bank transfer' || norm === 'bank' || norm.includes('bank')) {
    return <BankTransferIcon className={className} />;
  }

  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'PM';

  return (
    <span
      className={`${className} rounded-lg inline-flex items-center justify-center font-extrabold text-[11px] text-white tracking-tight shrink-0 shadow-xs`}
      style={{ backgroundColor: accentColor || '#0F766E' }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function BankIcon({
  bank,
  logoUrl,
  accentColor,
  className = 'w-6 h-6',
}: {
  bank: string;
  logoUrl?: string;
  accentColor?: string;
  className?: string;
}) {
  return (
    <PaymentCompanyLogo
      name={bank}
      logoUrl={logoUrl}
      accentColor={accentColor}
      className={className}
    />
  );
}

export function QRCodeSvg({ value, size = 132 }: { value: string; size?: number }) {
  const modules = useMemo(() => {
    const grid = 21;
    const matrix: boolean[][] = Array.from({ length: grid }, () =>
      Array(grid).fill(false)
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[r0 + r][c0 + c] = isBorder || isCenter;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, grid - 7);
    drawFinder(grid - 7, 0);

    // Timing lines
    for (let i = 8; i < grid - 8; i++) {
      matrix[6][i] = i % 2 === 0;
      matrix[i][6] = i % 2 === 0;
    }

    // Deterministic data fill from value
    let seed = 0;
    for (let i = 0; i < value.length; i++) {
      seed = (seed * 31 + value.charCodeAt(i)) % 1000003;
    }
    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const inFinder =
          (r < 8 && c < 8) ||
          (r < 8 && c >= grid - 8) ||
          (r >= grid - 8 && c < 8);
        if (inFinder || r === 6 || c === 6) continue;
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        matrix[r][c] = (seed % 100) < 48;
      }
    }
    return matrix;
  }, [value]);

  const cell = size / 21;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="bg-white p-1.5 rounded-md block"
      aria-label={`QR Code for ${value}`}
    >
      <rect width={size} height={size} fill="#ffffff" />
      {modules.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c * cell}
              y={r * cell}
              width={cell + 0.25}
              height={cell + 0.25}
              fill="#0b0f12"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function GameTileArt({
  artType,
  title,
  provider,
  accentFrom,
  accentTo,
  imageUrl,
}: {
  artType: GameItem['artType'];
  title: string;
  provider: string;
  accentFrom: string;
  accentTo: string;
  imageUrl?: string;
}) {
  const renderSymbol = () => {
    switch (artType) {
      case 'money':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-12 h-8 rounded bg-emerald-400 border-2 border-yellow-300 flex items-center justify-center shadow-md -rotate-6">
              <span className="text-emerald-950 font-black text-base">$100</span>
            </div>
            <span className="mt-1.5 text-[11px] font-extrabold uppercase tracking-tight text-yellow-300 drop-shadow">
              Money Coming
            </span>
          </div>
        );
      case 'ace':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="flex -space-x-2">
              <div className="w-9 h-12 rounded bg-white text-slate-900 font-black flex flex-col items-center justify-center shadow -rotate-6 border border-amber-400">
                <span className="text-xs leading-none">A</span>
                <span className="text-sm leading-none">♠</span>
              </div>
              <div className="w-9 h-12 rounded bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 font-black flex flex-col items-center justify-center shadow rotate-6 border border-white">
                <span className="text-xs leading-none">K</span>
                <span className="text-sm leading-none text-red-700">♥</span>
              </div>
            </div>
            <span className="mt-1 text-[11px] font-extrabold uppercase text-amber-300 drop-shadow">
              Super Ace
            </span>
          </div>
        );
      case 'gems':
      case 'gems2':
        return (
          <div className="flex flex-col items-center justify-center">
            <svg viewBox="0 0 48 48" className="w-11 h-11 drop-shadow">
              <polygon points="14,8 34,8 42,20 24,42 6,20" fill="#ef4444" stroke="#fde047" strokeWidth="2" />
              <polygon points="14,8 34,8 24,20" fill="#fca5a5" opacity="0.7" />
              <polygon points="24,20 42,20 24,42" fill="#b91c1c" opacity="0.8" />
            </svg>
            <span className="mt-0.5 text-[10px] font-extrabold uppercase text-yellow-300 text-center leading-tight">
              {title}
            </span>
          </div>
        );
      case 'aviator':
        return (
          <div className="flex flex-col items-center justify-center w-full">
            <svg viewBox="0 0 64 40" className="w-14 h-9">
              <path d="M6 34 Q 28 32 56 8" stroke="#ef4444" strokeWidth="2.5" fill="none" />
              <path d="M36 16 L58 10 L48 22 L44 18 Z" fill="#ef4444" />
              <circle cx="52" cy="12" r="2" fill="#ffffff" />
            </svg>
            <span className="text-sm font-black italic tracking-tight text-red-400 drop-shadow">
              Aviator
            </span>
          </div>
        );
      case 'boxing':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-full bg-red-600/90 border-2 border-amber-400 flex items-center justify-center text-lg font-black text-white shadow">
              KO
            </div>
            <span className="mt-1 text-[10px] font-extrabold uppercase text-amber-300">
              Boxing King
            </span>
          </div>
        );
      case 'crazy777':
        return (
          <div className="flex flex-col items-center justify-center">
            <span className="text-2xl font-black italic tracking-tighter text-yellow-300 drop-shadow-[0_2px_0_#b91c1c]">
              777
            </span>
            <span className="text-[10px] font-extrabold uppercase text-white">
              Crazy777
            </span>
          </div>
        );
      case 'updown':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="flex items-center gap-1">
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-black text-xs">7</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-900 font-black text-xs">UP</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white font-black text-xs">7</span>
            </div>
            <span className="mt-1.5 text-[10px] font-extrabold uppercase text-amber-200">
              7UP7DOWN
            </span>
          </div>
        );
      case 'sicbo':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="flex gap-1.5">
              <div className="w-6 h-6 rounded bg-white text-slate-900 font-black text-xs flex items-center justify-center shadow">
                ⚄
              </div>
              <div className="w-6 h-6 rounded bg-white text-red-600 font-black text-xs flex items-center justify-center shadow">
                ⚀
              </div>
            </div>
            <span className="mt-1.5 text-[10px] font-extrabold uppercase text-amber-300">
              SIC BO
            </span>
          </div>
        );
      case 'megawheel':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-full border-4 border-amber-400 bg-gradient-to-tr from-blue-600 via-pink-500 to-yellow-400 flex items-center justify-center shadow">
              <div className="w-3 h-3 rounded-full bg-white" />
            </div>
            <span className="mt-1 text-[10px] font-extrabold uppercase text-white">
              Mega Wheel
            </span>
          </div>
        );
      case 'cricket':
        return (
          <div className="flex flex-col items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/60 flex items-center justify-center">
              <span className="text-lg font-black text-emerald-300">CRK</span>
            </div>
            <span className="mt-1 text-[10px] font-bold uppercase text-white text-center leading-tight px-1">
              {title}
            </span>
          </div>
        );
      case 'fishing':
        return (
          <div className="flex flex-col items-center justify-center">
            <svg viewBox="0 0 48 36" className="w-12 h-9">
              <ellipse cx="22" cy="18" rx="14" ry="9" fill="#38bdf8" />
              <polygon points="34,18 44,10 44,26" fill="#0284c7" />
              <circle cx="14" cy="16" r="2" fill="#0f172a" />
            </svg>
            <span className="text-[10px] font-extrabold uppercase text-cyan-200 text-center leading-tight px-1">
              {title}
            </span>
          </div>
        );
      case 'provider':
        return (
          <div className="flex flex-col items-center justify-center">
            <span
              className="text-2xl font-black tracking-tight text-white drop-shadow"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {title}
            </span>
            <span className="text-[9px] uppercase tracking-wider text-white/75 mt-0.5">
              {provider}
            </span>
          </div>
        );
      default:
        return (
          <div className="flex flex-col items-center justify-center text-center px-1">
            <div className="w-10 h-10 rounded-full bg-white/15 border border-white/30 flex items-center justify-center mb-1">
              <span className="text-xs font-black text-amber-300">
                {provider.slice(0, 3)}
              </span>
            </div>
            <span className="text-[11px] font-extrabold uppercase text-white leading-tight line-clamp-2">
              {title}
            </span>
          </div>
        );
    }
  };

  const hasSafeImg =
    Boolean(imageUrl) &&
    (imageUrl!.startsWith('https://') || imageUrl!.startsWith('http://'));

  if (hasSafeImg) {
    return (
      <div className="w-full h-full relative overflow-hidden bg-[#0e1518]">
        <img
          src={imageUrl}
          alt={title}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="w-full h-full flex items-center justify-center relative overflow-hidden p-2"
      style={{
        background: `radial-gradient(circle at 30% 25%, ${accentFrom}, ${accentTo})`,
      }}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_85%,rgba(255,255,255,0.12),transparent_60%)] pointer-events-none" />
      <div className="relative z-10 w-full flex flex-col items-center justify-center">
        {renderSymbol()}
      </div>
    </div>
  );
}
