import React from 'react';

interface BizconLockupProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  bizconLogoUrl?: string;
  className?: string;
}

/**
 * Official 01A Brand Lockup:
 * MIG stacked above BIZCON | 20/27 with FUTURE FORWARD >> underneath.
 * If the administrator uploads a custom BIZCON logo image URL, it displays that image cleanly.
 */
export const BizconLogoLockup: React.FC<BizconLockupProps> = ({
  size = 'md',
  bizconLogoUrl,
  className = '',
}) => {
  if (bizconLogoUrl && bizconLogoUrl.trim().length > 0) {
    const heightMap = {
      sm: 'h-9',
      md: 'h-12',
      lg: 'h-16',
      xl: 'h-24',
    };
    return (
      <img
        src={bizconLogoUrl}
        alt="MIG BIZCON 2027"
        referrerPolicy="no-referrer"
        className={`${heightMap[size]} w-auto object-contain ${className}`}
      />
    );
  }

  const scaleClasses = {
    sm: {
      mig: 'text-xs tracking-[0.14em]',
      bizcon: 'text-2xl tracking-[-0.03em]',
      year: 'text-[10px] leading-[1.05]',
      tagline: 'text-[8px] tracking-[0.22em] mt-0.5',
      divider: 'h-5',
    },
    md: {
      mig: 'text-sm tracking-[0.14em]',
      bizcon: 'text-3xl tracking-[-0.03em]',
      year: 'text-xs leading-[1.05]',
      tagline: 'text-[9px] tracking-[0.25em] mt-1',
      divider: 'h-6',
    },
    lg: {
      mig: 'text-lg tracking-[0.15em]',
      bizcon: 'text-5xl tracking-[-0.03em]',
      year: 'text-base leading-[1.02]',
      tagline: 'text-xs tracking-[0.28em] mt-1.5',
      divider: 'h-9',
    },
    xl: {
      mig: 'text-2xl tracking-[0.16em]',
      bizcon: 'text-6xl sm:text-7xl tracking-[-0.03em]',
      year: 'text-xl sm:text-2xl leading-[1.0]',
      tagline: 'text-sm sm:text-base tracking-[0.3em] mt-2',
      divider: 'h-12 sm:h-14',
    },
  }[size];

  return (
    <div className={`inline-flex flex-col select-none text-white font-sans ${className}`}>
      <span className={`font-extrabold uppercase leading-none text-white ${scaleClasses.mig}`}>
        MIG
      </span>
      <div className="flex items-center gap-2 leading-none mt-0.5">
        <span className={`font-extrabold uppercase leading-none text-white ${scaleClasses.bizcon}`}>
          BIZCON
        </span>
        <span className={`w-[1.5px] bg-white/75 ${scaleClasses.divider}`} aria-hidden="true" />
        <div className={`flex flex-col font-extrabold uppercase text-white tabular-nums ${scaleClasses.year}`}>
          <span>20</span>
          <span>27</span>
        </div>
      </div>
      <div className={`flex items-center gap-1 font-bold uppercase text-white/90 ${scaleClasses.tagline}`}>
        <span>FUTURE FORWARD</span>
        <span className="text-[#00AEEF] font-extrabold tracking-tighter">&gt;&gt;</span>
      </div>
    </div>
  );
};

interface MigCrestProps {
  migLogoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  withWhiteTab?: boolean;
  className?: string;
}

/**
 * Official Mahesh Industrial Group (MIG) Crest Emblem (Gold Laurel Wreath + Green/Black Diamond MIG Monogram)
 * Supports administrator custom logo override via migLogoUrl.
 */
export const MigOfficialCrest: React.FC<MigCrestProps> = ({
  migLogoUrl,
  size = 'md',
  withWhiteTab = false,
  className = '',
}) => {
  const dim = size === 'sm' ? 38 : size === 'lg' ? 76 : 54;

  const content = migLogoUrl && migLogoUrl.trim().length > 0 ? (
    <img
      src={migLogoUrl}
      alt="Mahesh Industrial Group (MIG)"
      referrerPolicy="no-referrer"
      style={{ width: dim, height: dim }}
      className="object-contain"
    />
  ) : (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Mahesh Industrial Group Official Emblem"
    >
      {/* Outer Gold Wreath Circle */}
      <circle cx="50" cy="48" r="40" stroke="#C59B27" strokeWidth="2.5" strokeDasharray="4 2" fill="#FFFDF7" />
      <circle cx="50" cy="48" r="35" stroke="#D4AF37" strokeWidth="1.5" fill="#FFFFFF" />
      {/* Gold Wreath Leaves Left & Right */}
      <path
        d="M22 65 C12 48, 16 25, 36 14"
        stroke="#C59B27"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M78 65 C88 48, 84 25, 64 14"
        stroke="#C59B27"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
      />
      {/* Top Crown Emblem */}
      <rect x="44" y="9" width="12" height="7" rx="1.5" fill="#C59B27" />
      {/* Inner Green & Obsidian Diamond */}
      <polygon points="50,20 76,46 50,72 24,46" fill="#15803D" stroke="#0F172A" strokeWidth="2.5" />
      <polygon points="50,25 71,46 50,67 29,46" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
      {/* MIG Monogram Inside Diamond */}
      <text
        x="50"
        y="52"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="800"
        fontSize="17"
        letterSpacing="1"
      >
        MIG
      </text>
      {/* Bottom Gold Ribbon Banner */}
      <path
        d="M15 76 L85 76 L80 88 L20 88 Z"
        fill="#C59B27"
        stroke="#9A7414"
        strokeWidth="1.2"
      />
      <text
        x="50"
        y="84.5"
        textAnchor="middle"
        fill="#120736"
        fontFamily="Barlow Condensed, sans-serif"
        fontWeight="800"
        fontSize="7.2"
        letterSpacing="0.8"
      >
        MAHESH INDUSTRIAL GROUP
      </text>
    </svg>
  );

  if (withWhiteTab) {
    return (
      <div
        className={`inline-flex items-center justify-center bg-white px-3.5 py-2.5 shadow-lg border-b-2 border-[#C59B27] ${className}`}
      >
        {content}
      </div>
    );
  }

  return <div className={`inline-flex items-center justify-center ${className}`}>{content}</div>;
};

interface PixelChevronMatrixProps {
  className?: string;
  columns?: number;
  rows?: number;
  compact?: boolean;
}

/**
 * Signature 01A Pixel-Matrix Triple Forward Chevron (>>>) Mosaic
 * Renders the exact geometric square-tile triple chevron pattern from the 01A Future Forward brand board,
 * with lavender/indigo base tiles and Electric Cyan (#00AEEF), Acid Lime (#CCFF00), and Signal Magenta (#E11D74) accent pixels.
 */
export const PixelChevronMatrix: React.FC<PixelChevronMatrixProps> = ({
  className = '',
  compact = false,
}) => {
  const rows = compact ? 15 : 21;
  const cols = compact ? 24 : 33;
  const midRow = Math.floor(rows / 2);

  // Define 3 chevron bands along columns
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
        // Deterministic pseudo-random accent selection matching 01A poster
        const seed = (r * 37 + c * 19 + inChevronIndex * 11) % 47;
        let color = inChevronIndex === 0 ? '#4B3596' : inChevronIndex === 1 ? '#5D44B3' : '#745AC9';
        let opacity = 0.85;

        if (seed === 3 || seed === 17) {
          color = '#00AEEF'; // Electric Cyan pixel
          opacity = 1;
        } else if (seed === 11) {
          color = '#CCFF00'; // Acid Lime pixel
          opacity = 0.95;
        } else if (seed === 29) {
          color = '#E11D74'; // Signal Magenta pixel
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
