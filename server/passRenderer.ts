import fs from 'fs';
import path from 'path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import {
  renderOfficialPassBadge,
  setBadgeImageLoader,
  type DelegateBadgeData,
} from '../src/utils/badgeCanvasRenderer.ts';

const ROOT = process.cwd();
const FONT_DIR = path.resolve(ROOT, 'assets', 'fonts');

let fontsReady = false;
function ensureFonts() {
  if (fontsReady) return;
  const fonts: [string, string][] = [
    ['PlusJakartaSans-VF.ttf', 'Plus Jakarta Sans'],
    ['BigShouldersDisplay-VF.ttf', 'Big Shoulders Display'],
    ['JetBrainsMono-VF.ttf', 'JetBrains Mono'],
  ];
  for (const [file, family] of fonts) {
    const full = path.join(FONT_DIR, file);
    if (fs.existsSync(full)) GlobalFonts.registerFromPath(full, family);
  }
  fontsReady = true;
}

const imageCache = new Map<string, any>();

function resolveLocalAsset(src: string): string | null {
  const clean = decodeURIComponent(src.split('?')[0]);
  for (const base of ['public', 'dist']) {
    const full = path.join(ROOT, base, clean);
    if (full.startsWith(path.join(ROOT, base)) && fs.existsSync(full)) return full;
  }
  return null;
}

async function serverImageLoader(src: string): Promise<any | null> {
  try {
    if (src.startsWith('data:')) {
      const b64 = src.slice(src.indexOf(',') + 1);
      return await loadImage(Buffer.from(b64, 'base64'));
    }
    if (imageCache.has(src)) return imageCache.get(src);
    let img: any = null;
    if (/^https?:\/\//i.test(src)) {
      const r = await fetch(src);
      if (r.ok) img = await loadImage(Buffer.from(await r.arrayBuffer()));
    } else {
      const local = resolveLocalAsset(src);
      if (local) img = await loadImage(fs.readFileSync(local));
    }
    if (img) imageCache.set(src, img);
    return img;
  } catch {
    return null;
  }
}

export type PassInput = DelegateBadgeData & { migLogoUrl?: string };

/** Renders the official 1080x1080 entry pass (with QR) as a PNG buffer. */
export async function renderPassPng(input: PassInput): Promise<Buffer> {
  ensureFonts();
  setBadgeImageLoader(serverImageLoader);
  const canvas = createCanvas(1080, 1080);
  await renderOfficialPassBadge(canvas as any, input, {
    includeQr: true,
    migLogoUrl: input.migLogoUrl,
  });
  return canvas.toBuffer('image/png');
}

/** Renders the pass as JPEG bytes (for PDF embedding). */
export async function renderPassJpeg(input: PassInput): Promise<Buffer> {
  ensureFonts();
  setBadgeImageLoader(serverImageLoader);
  const canvas = createCanvas(1080, 1080);
  await renderOfficialPassBadge(canvas as any, input, {
    includeQr: true,
    migLogoUrl: input.migLogoUrl,
  });
  return canvas.toBuffer('image/jpeg', 94);
}

/** Wraps a JPEG in a minimal single-page PDF 1.4 (same layout as the browser version). */
export function jpegToPdf(jpeg: Buffer, widthPx: number, heightPx: number): Buffer {
  const pw = Math.round(widthPx * 0.5);
  const ph = Math.round(heightPx * 0.5);
  const parts: Buffer[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (b: Buffer | string) => {
    const buf = typeof b === 'string' ? Buffer.from(b, 'latin1') : b;
    parts.push(buf);
    len += buf.length;
  };
  const obj = (n: number, body: Buffer | string) => {
    offsets[n] = len;
    push(`${n} 0 obj\n`);
    push(body);
    push('\nendobj\n');
  };
  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`
  );
  offsets[4] = len;
  push(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
  );
  push(jpeg);
  push('\nendstream\nendobj\n');
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let i = 1; i <= 5; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}
