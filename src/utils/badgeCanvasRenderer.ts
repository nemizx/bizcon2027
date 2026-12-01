import { BadgeCanvasConfig, BadgeLayerElement } from '../types/bizcon';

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

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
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
  const radius = Math.min(r, w / 2, h / 2);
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

  // MIG
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 27px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('MIG', 2, 25);

  // B
  ctx.font = '900 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('B', 0, 86);

  // Custom 'i' (rectangular dot + bold stem)
  ctx.fillRect(48, 39, 12, 10);
  ctx.fillRect(48, 53, 12, 33);

  // ZC
  ctx.fillText('ZC', 64, 86);

  // Signature BIZCON 'O' Wheel/Star Emblem from PDF
  ctx.save();
  ctx.translate(182, 63);
  ctx.beginPath();
  ctx.arc(0, 0, 23.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Negative-Space 5-Point Spoke Cutout radiating from hub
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

  // N
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 64px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('N', 210, 86);

  // Vertical divider
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(268, 39, 2.5, 47);

  // 20 / 27
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('20', 278, 60);
  ctx.fillText('27', 278, 85);

  // FUTURE FORWARD >>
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
  // White circular emblem container
  const discCenterX = x + width / 2;
  const discCenterY = y + height / 2;
  const radius = Math.min(width, height) / 2;
  ctx.beginPath();
  ctx.arc(discCenterX, discCenterY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#C59B27';
  ctx.stroke();

  const cx = x + width / 2;
  const cy = y + height * 0.46;
  const r = Math.min(width, height) * 0.36;

  // Outer gold ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner diamond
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

  // MIG text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(r * 0.46)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MIG', cx, cy + 1);

  // Bottom Gold Ribbon
  const ribW = width * 0.84;
  const ribH = height * 0.14;
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(cx - ribW / 2, y + height * 0.77, ribW, ribH);
  ctx.fillStyle = '#120736';
  ctx.font = `800 ${Math.max(9, Math.round(height * 0.075))}px "Big Shoulders Display", sans-serif`;
  ctx.fillText('MAHESH INDUSTRIAL GROUP', cx, y + height * 0.77 + ribH / 2 + 1);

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
    .replace(/\{\{category\}\}/g, delegate.category_name || 'Delegate')
    .replace(/\{\{registration_number\}\}/g, delegate.registration_number || 'MIG27-1001');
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

  // Optional background image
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
  ctx.fillRect(0, 0, config.width, 10);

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
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const radius = Math.min(el.width, el.height) / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#D4AF37';
        ctx.stroke();

        const pad = 8;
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
      const radius = el.borderRadius ?? 24;
      // Outer glowing frame
      drawRoundedRectPath(ctx, el.x - 4, el.y - 4, el.width + 8, el.height + 8, radius + 4);
      ctx.fillStyle = el.borderColor || '#00AEEF';
      ctx.fill();

      drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, radius);
      ctx.fillStyle = '#1E0E52';
      ctx.fill();
      ctx.save();
      ctx.clip();

      const photoImg = await loadImage(delegate.profile_image_data);
      if (photoImg) {
        // Aspect-fill (cover) without distorting the delegate's face
        const imgRatio = photoImg.width / photoImg.height;
        const boxRatio = el.width / el.height;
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
        ctx.drawImage(photoImg, sx, sy, sw, sh, el.x, el.y, el.width, el.height);
      } else {
        // Initials avatar fallback
        ctx.fillStyle = '#2B1670';
        ctx.fillRect(el.x, el.y, el.width, el.height);
        const initials = (delegate.full_name || 'MB')
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        ctx.fillStyle = '#00AEEF';
        ctx.font = `800 ${Math.round(el.width * 0.36)}px "Big Shoulders Display", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(initials, el.x + el.width / 2, el.y + el.height / 2);
      }
      ctx.restore();
    } else if (el.type === 'qr' && delegate.qr_code_data_url) {
      const qrImg = await loadImage(delegate.qr_code_data_url);
      if (qrImg) {
        drawRoundedRectPath(ctx, el.x, el.y, el.width, el.height, 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.drawImage(qrImg, el.x + 8, el.y + 8, el.width - 16, el.height - 16);
      }
    } else if (el.type === 'text') {
      const textVal = interpolateTemplate(el.textTemplate || '', delegate, {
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

        const fontSize = el.fontSize || 28;
        const fontWeight = el.fontWeight || '700';
        const fontFamily = el.fontFamily || 'Plus Jakarta Sans';
        ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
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

        // Fit text within element width cleanly
        ctx.fillText(textVal, textX, el.y + el.height / 2 + 2, el.width - (el.backgroundColor ? 24 : 4));
      }
    }

    // Highlight border if selected in Admin Visual Badge Editor
    if (options.selectedElementId && options.selectedElementId === el.id) {
      ctx.strokeStyle = '#CCFF00';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(el.x - 2, el.y - 2, el.width + 4, el.height + 4);
    }

    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
