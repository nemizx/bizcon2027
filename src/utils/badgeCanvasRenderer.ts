import { BadgeCanvasConfig } from '../types/bizcon';

export interface DelegateBadgeData {
  full_name: string;
  company: string;
  designation: string;
  city: string;
  state: string;
  category_name: string;
  registration_number: string;
  profile_image_data: string;
  qr_code_data_url?: string | null;
  event_dates?: string;
  event_title?: string;
}

const imageCache = new Map<string, HTMLImageElement>();

// Optional hook so the server (Node + @napi-rs/canvas) can supply images without a DOM.
let customImageLoader: ((src: string) => Promise<any | null>) | null = null;
export function setBadgeImageLoader(fn: ((src: string) => Promise<any | null>) | null) {
  customImageLoader = fn;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  if (customImageLoader) return customImageLoader(src);
  if (imageCache.has(src)) {
    return Promise.resolve(imageCache.get(src)!);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawProceduralPixelChevrons(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  opacity = 0.9
) {
  ctx.save();
  ctx.globalAlpha = opacity;
  const rows = 19;
  const cols = 29;
  const midRow = Math.floor(rows / 2);
  const chevronOffsets = [1, 10, 19];
  const thickness = 4;

  const cellW = width / cols;
  const cellH = height / rows;
  const tileSize = Math.min(cellW, cellH) * 0.78;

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
          inChevronIndex === 0 ? '#4B3596' : inChevronIndex === 1 ? '#5D44B3' : '#745AC9';
        let tileAlpha = 0.85;

        if (seed === 3 || seed === 17) {
          color = '#00AEEF';
          tileAlpha = 1.0;
        } else if (seed === 11) {
          color = '#CCFF00';
          tileAlpha = 0.95;
        } else if (seed === 29) {
          color = '#E11D74';
          tileAlpha = 0.95;
        } else if (seed % 5 === 0) {
          color = '#8C73DE';
          tileAlpha = 0.9;
        } else if (seed % 7 === 0) {
          tileAlpha = 0.45;
        }

        ctx.fillStyle = color;
        ctx.globalAlpha = opacity * tileAlpha;
        ctx.fillRect(x + c * cellW, y + r * cellH, tileSize, tileSize);
      }
    }
  }
  ctx.restore();
}

const DEFAULT_OFFICIAL_MIG_LOGO = '/assets/aistudio/MIG_Final_Logo_CDR_Approved_26ad45fb.png';
const DEFAULT_OFFICIAL_BIZCON_LOGO = '/assets/aistudio/RR_Kabel_Bizcon_7d5c3a0d.png';

function drawProceduralBizconLockup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  ctx.save();
  const scale = Math.min(width / 340, height / 130);
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 27px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('MIG', 2, 25);

  ctx.font = '900 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('B', 0, 86);
  ctx.fillRect(48, 39, 12, 10);
  ctx.fillRect(48, 53, 12, 33);
  ctx.fillText('ZC', 64, 86);

  ctx.save();
  ctx.translate(182, 63);
  ctx.beginPath();
  ctx.arc(0, 0, 23.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.fillStyle = '#160842';
  ctx.beginPath();
  ctx.arc(-1, 2, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#160842';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  const spokes: [number, number][] = [
    [-14, -19],
    [15, -18],
    [23, 3],
    [9, 22],
    [-22, 10],
  ];
  for (const [sx, sy] of spokes) {
    ctx.beginPath();
    ctx.moveTo(-1, 2);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('N', 210, 86);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(268, 39, 2.5, 47);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('20', 278, 60);
  ctx.fillText('27', 278, 85);

  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('FUTURE FORWARD >>', 2, 113);

  ctx.restore();
}

function drawProceduralMigCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number
) {
  ctx.save();
  const discCenterX = x + width / 2;
  const discCenterY = y + height / 2;
  const radius = Math.min(width, height) / 2;
  ctx.beginPath();
  ctx.arc(discCenterX, discCenterY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#C59B27';
  ctx.stroke();

  const cx = x + width / 2;
  const cy = y + height * 0.46;
  const r = Math.min(width, height) * 0.36;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.72);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.lineTo(cx, cy + r * 0.72);
  ctx.lineTo(cx - r * 0.72, cy);
  ctx.closePath();
  ctx.fillStyle = '#15803D';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#0F172A';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(r * 0.46)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MIG', cx, cy + 1);

  ctx.restore();
}

function interpolateTemplate(
  raw: string,
  delegate: DelegateBadgeData,
  opts: { showDesignation: boolean; showCity: boolean }
): string {
  if (!raw) return '';
  if (raw.includes('{{designation}}') && !opts.showDesignation) return '';
  if ((raw.includes('{{city}}') || raw.includes('{{state}}')) && !opts.showCity) return '';

  return raw
    .replace(/\{\{full_name\}\}/g, (delegate.full_name || 'DELEGATE NAME').toUpperCase())
    .replace(/\{\{company\}\}/g, delegate.company || 'COMPANY NAME')
    .replace(/\{\{designation\}\}/g, delegate.designation || 'Entrepreneur')
    .replace(/\{\{city\}\}/g, delegate.city || 'Pune')
    .replace(/\{\{state\}\}/g, delegate.state || 'Maharashtra')
    .replace(/\{\{category\}\}/g, (delegate.category_name || 'DELEGATE').toUpperCase())
    .replace(/\{\{registration_number\}\}/g, delegate.registration_number || 'MIG27-1001');
}

/**
 * Splits a delegate's name cleanly across up to 2 lines if it exceeds maxWidth
 * or contains multiple words that look better balanced on 2 lines.
 */
function splitTextIntoTwoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  const words = clean.split(/\s+/);
  if (words.length === 1) {
    return [clean];
  }

  // If single-line fits comfortably within 78% of maxWidth, keep on 1 line; otherwise split into 2 balanced lines
  const singleWidth = ctx.measureText(clean).width;
  if (singleWidth <= maxWidth * 0.82 && words.length <= 2) {
    return [clean];
  }

  // Find the split point that balances line 1 and line 2 widths best
  let bestSplit = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const l1 = words.slice(0, i).join(' ');
    const l2 = words.slice(i).join(' ');
    const diff = Math.abs(ctx.measureText(l1).width - ctx.measureText(l2).width);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }

  return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
}

export async function renderBadgeToCanvas(
  canvas: HTMLCanvasElement,
  config: BadgeCanvasConfig,
  delegate: DelegateBadgeData,
  options: {
    showDesignation: boolean;
    showCity: boolean;
    migLogoUrl?: string;
    bizconLogoUrl?: string;
    selectedElementId?: string | null;
  }
): Promise<string> {
  canvas.width = config.width;
  canvas.height = config.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Background gradient
  const grad = ctx.createLinearGradient(0, 0, config.width * 0.85, config.height);
  grad.addColorStop(0, config.backgroundColor || '#160842');
  grad.addColorStop(0.55, '#220D61');
  grad.addColorStop(1, config.backgroundGradientEnd || '#09031E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, config.width, config.height);

  if (config.backgroundImageUrl) {
    const bgImg = await loadImage(config.backgroundImageUrl);
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(bgImg, 0, 0, config.width, config.height);
      ctx.restore();
    }
  }

  // 2. Signature 01A Horizontal Scanline Texture
  if (config.showScanlines !== false) {
    ctx.save();
    ctx.fillStyle = 'rgba(130, 102, 255, 0.08)';
    for (let y = 0; y < config.height; y += 6) {
      ctx.fillRect(0, y, config.width, 1.5);
    }
    ctx.restore();
  }

  // Top Electric Cyan accent bar
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(0, 0, config.width, 12);

  // 3. Sort elements by zIndex
  const sortedElements = [...config.elements]
    .filter((el) => el.visible !== false)
    .sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

  for (const el of sortedElements) {
    ctx.save();
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    if (el.rotation) {
      ctx.translate(cx, cy);
      ctx.rotate((el.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }
    if (typeof el.opacity === 'number') {
      ctx.globalAlpha = el.opacity;
    }

    if (el.type === 'chevron_motif') {
      drawProceduralPixelChevrons(ctx, el.x, el.y, el.width, el.height, el.opacity ?? 0.9);
    } else if (el.type === 'logo_bizcon') {
      const bizconSrc =
        options.bizconLogoUrl && options.bizconLogoUrl.trim().length > 0
          ? options.bizconLogoUrl.trim()
          : DEFAULT_OFFICIAL_BIZCON_LOGO;
      const customLogo = await loadImage(bizconSrc);
      if (customLogo) {
        const ratio = Math.min(el.width / customLogo.width, el.height / customLogo.height);
        const drawW = customLogo.width * ratio;
        const drawH = customLogo.height * ratio;
        ctx.drawImage(customLogo, el.x, el.y + (el.height - drawH) / 2, drawW, drawH);
      } else {
        drawProceduralBizconLockup(ctx, el.x, el.y, el.width, el.height);
      }
    } else if (el.type === 'logo_mig') {
      const migSrc =
        options.migLogoUrl && options.migLogoUrl.trim().length > 0
          ? options.migLogoUrl.trim()
          : DEFAULT_OFFICIAL_MIG_LOGO;
      const customMig = await loadImage(migSrc);
      if (customMig) {
        const centerX = el.x + el.width / 2;
        const centerY = el.y + el.height / 2;
        const radius = Math.min(el.width, el.height) / 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#D4AF37';
        ctx.stroke();

        const pad = 10;
        const availW = el.width - pad * 2;
        const availH = el.height - pad * 2;
        const ratio = Math.min(availW / customMig.width, availH / customMig.height);
        const drawW = customMig.width * ratio;
        const drawH = customMig.height * ratio;
        ctx.drawImage(
          customMig,
          el.x + (el.width - drawW) / 2,
          el.y + (el.height - drawH) / 2,
          drawW,
          drawH
        );
      } else {
        drawProceduralMigCrest(ctx, el.x, el.y, el.width, el.height);
      }
    } else if (el.type === 'photo') {
      const radius = el.borderRadius ?? 28;
      const borderW = 8;
      const innerX = el.x + borderW / 2;
      const innerY = el.y + borderW / 2;
      const innerW = el.width - borderW;
      const innerH = el.height - borderW;
      const innerRadius = Math.max(8, radius - borderW / 2);

      // 1. Subtle drop shadow behind photo frame
      ctx.save();
      ctx.shadowColor = 'rgba(0, 174, 239, 0.35)';
      ctx.shadowBlur = 24;
      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      ctx.fillStyle = '#120636';
      ctx.fill();
      ctx.restore();

      // 2. Clip strictly to inner rounded rect so photo pixels never bleed outside the border
      ctx.save();
      drawRoundedRectPath(ctx, innerX, innerY, innerW, innerH, innerRadius);
      ctx.clip();

      ctx.fillStyle = '#1E0E52';
      ctx.fillRect(innerX, innerY, innerW, innerH);

      const photoImg = await loadImage(delegate.profile_image_data);
      if (photoImg) {
        const imgRatio = photoImg.width / Math.max(1, photoImg.height);
        const boxRatio = innerW / Math.max(1, innerH);
        let sx = 0;
        let sy = 0;
        let sw = photoImg.width;
        let sh = photoImg.height;

        if (imgRatio > boxRatio) {
          sw = photoImg.height * boxRatio;
          sx = (photoImg.width - sw) / 2;
        } else {
          sh = photoImg.width / boxRatio;
          sy = (photoImg.height - sh) / 2;
        }
        ctx.drawImage(photoImg, sx, sy, sw, sh, innerX, innerY, innerW, innerH);
      } else {
        ctx.fillStyle = '#2B1670';
        ctx.fillRect(innerX, innerY, innerW, innerH);
        const initials = (delegate.full_name || 'MB')
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        ctx.fillStyle = '#00AEEF';
        ctx.font = `800 ${Math.round(innerW * 0.36)}px "Big Shoulders Display", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, innerX + innerW / 2, innerY + innerH / 2);
      }
      ctx.restore();

      // 3. Draw crisp outer cyan border + inner white matte framing line ON TOP of the clipped photo
      ctx.save();
      drawRoundedRectPath(ctx, innerX, innerY, innerW, innerH, innerRadius);
      ctx.lineWidth = borderW;
      ctx.strokeStyle = el.borderColor || '#00AEEF';
      ctx.stroke();

      drawRoundedRectPath(
        ctx,
        innerX + borderW / 2 + 2,
        innerY + borderW / 2 + 2,
        innerW - borderW - 4,
        innerH - borderW - 4,
        Math.max(4, innerRadius - 4)
      );
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.stroke();
      ctx.restore();
    } else if (el.type === 'qr' && delegate.qr_code_data_url) {
      const qrImg = await loadImage(delegate.qr_code_data_url);
      if (qrImg) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, 12);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#00AEEF';
        ctx.stroke();
        ctx.drawImage(qrImg, el.x + 10, el.y + 10, el.width - 20, el.height - 20);
      }
    } else if (el.type === 'text') {
      const rawTemplate =
        el.id === 'el_attending_line' || el.id === 'el_p_attending_role'
          ? '{{category}}'
          : el.textTemplate || '';

      const textVal = interpolateTemplate(rawTemplate, delegate, {
        showDesignation: options.showDesignation,
        showCity: options.showCity,
      });

      if (textVal) {
        if (el.backgroundColor) {
          drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 6);
          ctx.fillStyle = el.backgroundColor;
          ctx.fill();
        }
        if (el.borderColor) {
          drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 6);
          ctx.strokeStyle = el.borderColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const isNameField =
          el.id === 'el_name' ||
          el.id === 'el_p_name' ||
          (el.textTemplate || '').includes('{{full_name}}');

        const baseFontSize = isNameField ? Math.max(el.fontSize || 82, 82) : el.fontSize || 28;
        const fontWeight = el.fontWeight || '700';
        const fontFamily = el.fontFamily || 'Plus Jakarta Sans';
        ctx.font = `${fontWeight} ${baseFontSize}px "${fontFamily}", sans-serif`;
        ctx.fillStyle = el.color || '#FFFFFF';
        ctx.textBaseline = 'middle';

        let textX = el.x;
        if (el.textAlign === 'center') {
          ctx.textAlign = 'center';
          textX = el.x + el.width / 2;
        } else if (el.textAlign === 'right') {
          ctx.textAlign = 'right';
          textX = el.x + el.width - 12;
        } else {
          ctx.textAlign = 'left';
          textX = el.x + (el.backgroundColor ? 16 : 0);
        }

        const maxTextW = el.width - (el.backgroundColor ? 24 : 4);

        if (isNameField) {
          const lines = splitTextIntoTwoLines(ctx, textVal, maxTextW);
          if (lines.length === 1) {
            ctx.fillText(lines[0], textX, el.y + el.height / 2, maxTextW);
          } else {
            const lineFontSize = Math.round(baseFontSize * 0.9);
            ctx.font = `${fontWeight} ${lineFontSize}px "${fontFamily}", sans-serif`;
            const lineHeight = Math.round(lineFontSize * 0.96);
            const midY = el.y + el.height / 2;
            ctx.fillText(lines[0], textX, midY - lineHeight / 2, maxTextW);
            ctx.fillText(lines[1], textX, midY + lineHeight / 2, maxTextW);
          }
        } else {
          ctx.fillText(textVal, textX, el.y + el.height / 2 + 2, maxTextW);
        }
      }
    }

    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

/**
 * Official Unified MIG BIZCON 2027 Pass & Shareable Badge Renderer (1080x1080)
 * Matches the official layout:
 * - Top: RR KĀBEL Presents MIG BiZCON 2027 | MIG Crest
 * - Left: Category, Name, Designation, Company, City & State, PASS ID pill
 * - Right: Demarcated rounded photo box
 * - Bottom: FUTURE FORWARD + >>> Pixel Chevrons + (Optional QR Code) + Powered By FLAME University
 * - Footer: 8–9 JANUARY 2027 | FLAME UNIVERSITY, PUNE | AN MIG INITIATIVE
 */
export async function renderOfficialPassBadge(
  canvas: HTMLCanvasElement,
  delegate: DelegateBadgeData,
  options: {
    includeQr: boolean;
    migLogoUrl?: string;
    flameLogoUrl?: string;
  }
): Promise<string> {
  const W = 1080;
  const H = 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Deep Royal Indigo background
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#1B0A4C');
  grad.addColorStop(0.55, '#160840');
  grad.addColorStop(1, '#100430');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle pixel grid mosaic background
  ctx.save();
  const tile = 34;
  for (let gx = 0; gx < W; gx += tile) {
    for (let gy = 0; gy < H; gy += tile) {
      const hash = ((gx / tile) * 31 + (gy / tile) * 17) % 23;
      if (hash < 5) {
        ctx.fillStyle =
          hash === 0
            ? 'rgba(0, 174, 239, 0.07)'
            : hash === 1
            ? 'rgba(123, 97, 255, 0.09)'
            : 'rgba(255, 255, 255, 0.03)';
        ctx.fillRect(gx + 2, gy + 2, tile - 4, tile - 4);
      }
    }
  }
  ctx.restore();

  // 2. Top Header: Official Horizontal RR KĀBEL Presents MIG BiZCON 2027 | MIG Crest
  ctx.save();
  const horizImg = await loadImage('/assets/aistudio/RR_Kabel_Bizcon_Horizontal.png');
  if (horizImg) {
    const maxW = 660;
    const maxH = 148;
    const ratio = Math.min(maxW / horizImg.width, maxH / horizImg.height);
    const dw = horizImg.width * ratio;
    const dh = horizImg.height * ratio;
    ctx.drawImage(horizImg, 48, 44 + (maxH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = '900 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MIG BiZCON 2027', 48, 130);
  }

  // Divider before MIG Crest
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(745, 76, 2.5, 86);

  // MIG Crest (no circular frame, clean logo)
  const migSrc =
    options.migLogoUrl && options.migLogoUrl.trim().length > 0
      ? options.migLogoUrl.trim()
      : DEFAULT_OFFICIAL_MIG_LOGO;
  const migImg = await loadImage(migSrc);
  if (migImg) {
    const dim = 112;
    const ratio = Math.min(dim / migImg.width, dim / migImg.height);
    const dw = migImg.width * ratio;
    const dh = migImg.height * ratio;
    ctx.drawImage(migImg, 785 + (dim - dw) / 2, 62 + (dim - dh) / 2, dw, dh);
  } else {
    drawProceduralMigCrest(ctx, 785, 62, 112, 112);
  }
  ctx.restore();

  // 3. Left Info Column
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const leftX = 52;
  const maxInfoW = 650;

  // Category (what they booked as)
  ctx.fillStyle = '#00AEEF';
  ctx.font = '900 50px "Big Shoulders Display", sans-serif';
  ctx.fillText((delegate.category_name || 'DELEGATE').toUpperCase(), leftX, 255, maxInfoW);

  // Name
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 46px "Plus Jakarta Sans", sans-serif';
  const nameText = (delegate.full_name || 'DELEGATE NAME').toUpperCase();
  const nameLines = splitTextIntoTwoLines(ctx, nameText, maxInfoW);
  if (nameLines.length === 1) {
    ctx.fillText(nameLines[0], leftX, 345, maxInfoW);
  } else {
    ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(nameLines[0], leftX, 328, maxInfoW);
    ctx.fillText(nameLines[1], leftX, 370, maxInfoW);
  }

  // Designation
  ctx.fillStyle = '#00AEEF';
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(delegate.designation || 'Entrepreneur', leftX, 420, maxInfoW);

  // Company Name
  ctx.fillStyle = '#00AEEF';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(delegate.company || '', leftX, 472, maxInfoW);

  // City and State
  const cityState = [delegate.city, delegate.state]
    .filter((v) => v && v.trim().length > 0)
    .join(', ')
    .toUpperCase();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(cityState || 'PUNE, MAHARASHTRA', leftX, 532, maxInfoW);

  // PASS ID Pill
  const passIdText = `PASS ID : ${delegate.registration_number || 'PENDING'}`;
  ctx.font = '800 22px "JetBrains Mono", monospace';
  const pillW = Math.max(320, Math.min(540, ctx.measureText(passIdText).width + 44));
  drawRoundedRectPath(ctx, leftX, 582, pillW, 48, 10);
  ctx.fillStyle = '#CCFF00';
  ctx.fill();
  ctx.fillStyle = '#0B0426';
  ctx.fillText(passIdText, leftX + 22, 607, pillW - 44);
  ctx.restore();

  // 4. Right Photo Box (Demarcated Picture Area)
  const photoX = 745;
  const photoY = 308;
  const photoW = 280;
  const photoH = 280;
  const photoRadius = 22;

  ctx.save();
  drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  const photoImg = await loadImage(delegate.profile_image_data);
  if (photoImg) {
    const imgRatio = photoImg.width / Math.max(1, photoImg.height);
    const boxRatio = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = photoImg.width;
    let sh = photoImg.height;
    if (imgRatio > boxRatio) {
      sw = photoImg.height * boxRatio;
      sx = (photoImg.width - sw) / 2;
    } else {
      sh = photoImg.width / boxRatio;
      sy = (photoImg.height - sh) / 2;
    }
    ctx.drawImage(photoImg, sx, sy, sw, sh, photoX, photoY, photoW, photoH);
  } else {
    ctx.fillStyle = '#1E0E52';
    ctx.fillRect(photoX, photoY, photoW, photoH);
    const initials = (delegate.full_name || 'MB')
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = '#00AEEF';
    ctx.font = '900 96px "Big Shoulders Display", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, photoX + photoW / 2, photoY + photoH / 2);
  }
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, photoX, photoY, photoW, photoH, photoRadius);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#00AEEF';
  ctx.stroke();
  ctx.restore();

  // 5. Bottom Row: FUTURE FORWARD Logo + >>> Pixel Chevrons + QR Code (optional) + Powered By FLAME (full color)
  const ffImg = await loadImage('/assets/pass/future-forward-logo.png');
  if (ffImg) {
    const ffW = 325;
    const ffH = (ffImg.height / Math.max(1, ffImg.width)) * ffW;
    ctx.drawImage(ffImg, 52, 756, ffW, ffH);
  } else {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '900 92px "Big Shoulders Display", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('FUTURE', 52, 828);
    ctx.fillStyle = '#00AEEF';
    ctx.fillText('FORWARD', 52, 912);
    ctx.restore();
  }

  // Triple Pixel Chevron (>>>)
  drawProceduralPixelChevrons(ctx, 405, 742, 295, 178, 0.92);

  // QR Code Box (included in PDF / pass view, omitted in shareable image)
  if (options.includeQr && delegate.qr_code_data_url) {
    const qrImg = await loadImage(delegate.qr_code_data_url);
    if (qrImg) {
      const qrX = 730;
      const qrY = 762;
      const qrSize = 148;
      drawRoundedRectPath(ctx, qrX, qrY, qrSize, qrSize, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.drawImage(qrImg, qrX + 10, qrY + 10, qrSize - 20, qrSize - 20);
    }
  }

  // Powered By FLAME University (Full-color logo on crisp white pill for navy text legibility)
  const flameX = options.includeQr ? 892 : 805;
  ctx.save();
  ctx.fillStyle = '#00AEEF';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Powered By', flameX, 804);
  const flameImg = await loadImage(options.flameLogoUrl || '/assets/pass/flame-university-color.png');
  if (flameImg) {
    const fw = 148;
    const fh = (flameImg.height / Math.max(1, flameImg.width)) * fw;
    drawRoundedRectPath(ctx, flameX - 6, 816, fw + 12, fh + 14, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.drawImage(flameImg, flameX, 823, fw, fh);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('FLAME', flameX, 846);
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('UNIVERSITY', flameX, 864);
  }
  ctx.restore();

  // 6. Bottom Footer Bar
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(52, 962, W - 104, 1.5);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('8–9 JANUARY 2027', 52, 1004);

  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(326, 990, 2, 28);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('FLAME UNIVERSITY, PUNE', 350, 1004);

  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(722, 990, 2, 28);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('AN MIG INITIATIVE', 746, 1004);

  // Tiny 4-color accent squares at bottom right
  const sqColors = ['#FFFFFF', '#00AEEF', '#CCFF00', '#E11D74'];
  sqColors.forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.fillRect(948 + idx * 14, 1040, 8, 8);
  });
  ctx.restore();

  return canvas.toDataURL('image/png');
}
