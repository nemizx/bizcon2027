import React, { useMemo } from 'react';

export const OFFICIAL_MIG_LOGO_ASSET =
  '/assets/aistudio/MIG_Final_Logo_CDR_Approved_26ad45fb.png';

export const OFFICIAL_BIZCON_LOGO_ASSET =
  '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png';

export const OFFICIAL_FLAME_LOGO_ASSET =
  '/assets/aistudio/flame_885b0a8f.png';

interface BizconLockupProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  bizconLogoUrl?: string;
  className?: string;
}

/**
 * Official RR KĀBEL Presents MIG BiZCON 2027 Logo Lockup
 * Uses the attached PNG (/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png) across the entire website.
 */
export const BizconLogoLockup: React.FC<BizconLockupProps> = ({
  size = 'md',
  bizconLogoUrl,
  className = '',
}) => {
  const resolvedLogoSrc =
    bizconLogoUrl && bizconLogoUrl.trim().length > 0
      ? bizconLogoUrl.trim()
      : OFFICIAL_BIZCON_LOGO_ASSET;

  const heightMap = {
    sm: 'h-11 sm:h-12',
    md: 'h-16',
    lg: 'h-24 sm:h-28',
    xl: 'h-36 sm:h-44',
  };

  return (
    <img
      src={resolvedLogoSrc}
      alt="RR KĀBEL Presents MIG BiZCON 2027"
      referrerPolicy="no-referrer"
      className={`${heightMap[size]} w-auto object-contain select-none shrink-0 ${className}`}
    />
  );
};

interface MigCrestProps {
  migLogoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  withWhiteTab?: boolean;
  className?: string;
}

/**
 * Official Mahesh Industrial Group (MIG) Crest Emblem (SINCE 1977)
 */
export const MigOfficialCrest: React.FC<MigCrestProps> = ({
  migLogoUrl,
  size = 'md',
  className = '',
}) => {
  const dim =
    size === 'sm' ? 44 : size === 'lg' ? 110 : size === 'xl' ? 155 : 68;
  const resolvedLogoSrc =
    migLogoUrl && migLogoUrl.trim().length > 0
      ? migLogoUrl.trim()
      : OFFICIAL_MIG_LOGO_ASSET;

  return (
    <img
      src={resolvedLogoSrc}
      alt="Mahesh Industrial Group (MIG) — Since 1977"
      style={{ width: dim, height: dim }}
      className={`object-contain select-none shrink-0 ${className}`}
    />
  );
};

interface HorizontalBrandLockupProps {
  migLogoUrl?: string;
  showMigCrest?: boolean;
  size?: 'sm' | 'md';
  compactMobile?: boolean;
  className?: string;
}

/**
 * Horizontal RR KĀBEL Presents MIG BiZCON 2027 (+ optional vertical divider & MIG Crest)
 * Used in sticky header, Calendar/Awards headers, and footers (without date & venue).
 */
export const HorizontalBrandLockup: React.FC<HorizontalBrandLockupProps> = ({
  migLogoUrl,
  showMigCrest = true,
  size = 'md',
  compactMobile = false,
  className = '',
}) => {
  const isSm = size === 'sm';
  return (
    <div
      className={`inline-flex items-center ${
        isSm ? 'gap-2.5 sm:gap-3.5' : 'gap-4 sm:gap-5'
      } select-none shrink-0 ${className}`}
    >
      <div className="inline-flex items-baseline gap-2 sm:gap-2.5 whitespace-nowrap">
        <span
          className={`items-baseline gap-1.5 ${
            compactMobile ? 'hidden sm:inline-flex' : 'inline-flex'
          }`}
        >
          <span
            className={`font-display font-black uppercase tracking-tight text-white ${
              isSm ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
            }`}
          >
            RR <span className="font-sans text-[0.55em] font-bold tracking-wider">KĀBEL</span>
          </span>
          <span
            className={`font-sans font-semibold text-slate-300 ${
              isSm ? 'text-[10px]' : 'text-xs'
            }`}
          >
            Presents
          </span>
        </span>

        <span
          className={`font-display font-black uppercase tracking-tight text-white inline-flex items-center gap-1 ${
            isSm ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'
          }`}
        >
          <span>MIG BiZCON</span>
          <span className="text-[#00AEEF]">2027</span>
        </span>
      </div>

      {showMigCrest && (
        <>
          <div className={`${isSm ? 'h-7' : 'h-10'} w-px bg-white/25 shrink-0`} />
          <MigOfficialCrest
            size={isSm ? 'sm' : 'md'}
            migLogoUrl={migLogoUrl}
          />
        </>
      )}
    </div>
  );
};

/**
 * Official Attached FLAME University Logo (/assets/aistudio/flame_885b0a8f.png)
 */
export const FlameUniversityLogo: React.FC<{
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  withWhiteBadge?: boolean;
}> = ({
  size = 'md',
  className,
  withWhiteBadge = true,
}) => {
  const sizeClass =
    className ||
    (size === 'sm' ? 'h-8 w-auto' : size === 'lg' ? 'h-12 w-auto' : 'h-10 w-auto');

  if (withWhiteBadge) {
    return (
      <div className="inline-flex items-center justify-center bg-white px-3 py-1.5 rounded-lg shadow-sm border border-white/80 shrink-0">
        <img
          src={OFFICIAL_FLAME_LOGO_ASSET}
          alt="FLAME University"
          className={`object-contain select-none ${sizeClass}`}
        />
      </div>
    );
  }

  return (
    <img
      src={OFFICIAL_FLAME_LOGO_ASSET}
      alt="FLAME University"
      className={`object-contain select-none shrink-0 ${sizeClass}`}
    />
  );
};

/**
 * Official Partner & Initiative Strip:
 * - AN MIG INITIATIVE
 * - POWERED BY : FLAME UNIVERSITY (Official Attached Logo)
 */
export const PartnerSponsorStrip: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  return (
    <div
      className={`flex flex-wrap items-center gap-8 sm:gap-12 pt-2 ${className}`}
    >
      {/* AN MIG INITIATIVE */}
      <div className="text-xs font-mono font-extrabold uppercase tracking-[0.18em] text-[#00AEEF] leading-tight">
        <div>AN MIG</div>
        <div>INITIATIVE</div>
      </div>

      {/* Divider */}
      <div className="h-10 w-px bg-white/20" />

      {/* POWERED BY : FLAME UNIVERSITY (Attached Official Logo) */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[10px] font-mono font-extrabold uppercase tracking-[0.18em] text-[#00AEEF]">
          POWERED BY :
        </span>
        <FlameUniversityLogo className="h-9 sm:h-11 w-auto" withWhiteBadge />
      </div>
    </div>
  );
};

const PIXEL_PALETTE = [
  '#00AEEF', // Electric Cyan
  '#CCFF00', // Signal Lime
  '#E11D74', // Magenta Accent
  '#745AC9', // Royal Violet
  '#38BDF8', // Sky Cyan
];

interface PixelDisplayTextProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'span' | 'div';
  className?: string;
  pixelCount?: number;
  pixelSize?: number;
  seed?: number;
}

/**
 * Renders Big Shoulders Display typography with randomized colourful square pixels
 * embedded along the middle band of the letterforms. Used exclusively for FUTURE FORWARD.
 */
export const PixelDisplayText: React.FC<PixelDisplayTextProps> = ({
  text,
  as: Tag = 'span',
  className = '',
  pixelCount = 8,
  pixelSize = 7,
  seed = 1,
}) => {
  const pixels = useMemo(() => {
    let hash = 2166136261 ^ seed;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = () => {
      hash ^= hash << 13;
      hash ^= hash >>> 17;
      hash ^= hash << 5;
      return ((hash >>> 0) % 10000) / 10000;
    };

    const count = Math.max(3, Math.min(12, pixelCount));
    const list: { leftPct: number; topPct: number; color: string; size: number }[] = [];
    for (let i = 0; i < count; i++) {
      const slotWidth = 88 / count;
      const leftPct = 5 + i * slotWidth + rand() * (slotWidth * 0.72);
      const topPct = 36 + rand() * 24;
      const color = PIXEL_PALETTE[Math.floor(rand() * PIXEL_PALETTE.length)];
      const size = pixelSize + (rand() > 0.6 ? 1 : 0);
      list.push({ leftPct, topPct, color, size });
    }
    return list;
  }, [text, pixelCount, pixelSize, seed]);

  return (
    <Tag className={`relative inline-block font-display ${className}`}>
      <span className="relative z-10">{text}</span>
      <span
        className="pointer-events-none select-none absolute inset-0 z-20"
        aria-hidden="true"
      >
        {pixels.map((p, idx) => (
          <span
            key={idx}
            style={{
              left: `${p.leftPct.toFixed(1)}%`,
              top: `${p.topPct.toFixed(1)}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
            }}
            className="absolute block shadow-xs"
          />
        ))}
      </span>
    </Tag>
  );
};

/**
 * Hero Stacked "FUTURE / FORWARD" Headline in Big Shoulders Display
 * with randomized colourful square pixels in the middle of the letterforms.
 */
export const FutureForwardHeroHeadline: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  return (
    <h1
      className={`font-display font-black uppercase leading-[0.86] tracking-wide select-none ${className}`}
      style={{ fontSize: 'clamp(4.4rem, 9.5vw, 8.2rem)' }}
    >
      <div className="block text-white">
        <PixelDisplayText text="FUTURE" pixelCount={8} pixelSize={7} seed={101} />
      </div>
      <div className="block text-[#00AEEF]">
        <PixelDisplayText text="FORWARD" pixelCount={9} pixelSize={7} seed={202} />
      </div>
    </h1>
  );
};

interface PixelChevronMatrixProps {
  className?: string;
  columns?: number;
  rows?: number;
  compact?: boolean;
}

/**
 * Signature 01A Pixel-Matrix Triple Forward Chevron (>>>) Mosaic
 */
export const PixelChevronMatrix: React.FC<PixelChevronMatrixProps> = ({
  className = '',
  compact = false,
}) => {
  const rows = compact ? 15 : 21;
  const cols = compact ? 24 : 33;
  const midRow = Math.floor(rows / 2);

  const chevronOffsets = compact ? [1, 8, 15] : [1, 11, 21];
  const thickness = compact ? 3 : 4;

  const tiles: { r: number; c: number; color: string; opacity: number }[] = [];

  for (let r = 0; r < rows; r++) {
    const distFromMid = Math.abs(r - midRow);
    const shift = midRow - distFromMid;

    for (let c = 0; c < cols; c++) {
      let inChevronIndex = -1;
      for (let i = 0; i < chevronOffsets.length; i++) {
        const startCol = chevronOffsets[i] + Math.floor(shift * 0.72);
        if (c >= startCol && c < startCol + thickness) {
          inChevronIndex = i;
          break;
        }
      }

      if (inChevronIndex !== -1) {
        const seed = (r * 37 + c * 19 + inChevronIndex * 11) % 47;
        let color =
          inChevronIndex === 0
            ? '#4B3596'
            : inChevronIndex === 1
            ? '#5D44B3'
            : '#745AC9';
        let opacity = 0.85;

        if (seed === 3 || seed === 17) {
          color = '#00AEEF';
          opacity = 1;
        } else if (seed === 11) {
          color = '#CCFF00';
          opacity = 0.95;
        } else if (seed === 29) {
          color = '#E11D74';
          opacity = 0.95;
        } else if (seed % 5 === 0) {
          color = '#8C73DE';
          opacity = 0.92;
        } else if (seed % 7 === 0) {
          opacity = 0.45;
        }

        tiles.push({ r, c, color, opacity });
      }
    }
  }

  const cellSize = 10;
  const gap = 2.5;
  const svgWidth = cols * (cellSize + gap);
  const svgHeight = rows * (cellSize + gap);

  return (
    <svg
      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
      className={`w-full h-auto select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      {tiles.map((t) => (
        <rect
          key={`${t.r}-${t.c}`}
          x={t.c * (cellSize + gap)}
          y={t.r * (cellSize + gap)}
          width={cellSize}
          height={cellSize}
          rx={1}
          fill={t.color}
          fillOpacity={t.opacity}
        />
      ))}
    </svg>
  );
};
