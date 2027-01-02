import { AttendeeTicketPayload, EventSettings, VmApplicationRecord } from '../types/bizcon';
import {
  OFFICIAL_BIZCON_LOGO_ASSET,
  OFFICIAL_MIG_LOGO_ASSET,
} from '../components/BrandGraphics';

/**
 * Loads an image safely for offscreen canvas drawing
 */
function loadImageForPdf(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Converts a JPEG data URL and pixel dimensions into a valid single-page PDF 1.4 Blob
 */
export function jpegDataUrlToPdfBlob(
  jpegDataUrl: string,
  widthPx: number,
  heightPx: number
): Blob {
  const base64Data = jpegDataUrl.split(',')[1] || '';
  const binaryStr = atob(base64Data);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  // Scale pixel dimensions to PDF points (72 dpi base, scaled cleanly to fit standard page proportions)
  const pdfWidth = Math.round(widthPx * 0.5);
  const pdfHeight = Math.round(heightPx * 0.5);

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  const pushText = (txt: string) => {
    const arr = encoder.encode(txt);
    chunks.push(arr);
    byteLength += arr.byteLength;
  };

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    byteLength += arr.byteLength;
  };

  const markObj = () => {
    offsets.push(byteLength);
  };

  pushText('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object 1: Catalog
  markObj();
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  markObj();
  pushText('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // Object 3: Page
  markObj();
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im0 4 0 R >> >> /MediaBox [0 0 ${pdfWidth} ${pdfHeight}] /Contents 5 0 R >>\nendobj\n`
  );

  // Object 4: JPEG XObject
  markObj();
  pushText(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushText('\nendstream\nendobj\n');

  // Object 5: Content Stream
  const contentStream = `q\n${pdfWidth} 0 0 ${pdfHeight} 0 0 cm\n/Im0 Do\nQ\n`;
  markObj();
  pushText(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
  );

  const xrefOffset = byteLength;
  pushText(`xref\n0 ${offsets.length}\n`);
  pushText('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    const offStr = String(offsets[i]).padStart(10, '0');
    pushText(`${offStr} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  return new Blob(chunks as unknown as BlobPart[], { type: 'application/pdf' });
}

/**
 * Triggers a browser file download for a Blob
 */
function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Converts a rendered badge PNG/JPEG DataURL into a base64-encoded PDF string (no data: prefix)
 */
export async function badgeDataUrlToPdfBase64(
  badgeImageDataUrl: string
): Promise<string> {
  const img = await loadImageForPdf(badgeImageDataUrl);
  const width = img?.naturalWidth || 1080;
  const height = img?.naturalHeight || 1350;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#120636';
  ctx.fillRect(0, 0, width, height);
  if (img) {
    ctx.drawImage(img, 0, 0, width, height);
  }

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = jpegDataUrlToPdfBlob(jpegUrl, width, height);
  const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Converts a rendered badge PNG/JPEG DataURL into a downloadable PDF document
 */
export async function downloadBadgeAsPdf(
  badgeImageDataUrl: string,
  filename: string
): Promise<void> {
  const img = await loadImageForPdf(badgeImageDataUrl);
  const width = img?.naturalWidth || 1080;
  const height = img?.naturalHeight || 1350;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#120636';
  ctx.fillRect(0, 0, width, height);
  if (img) {
    ctx.drawImage(img, 0, 0, width, height);
  }

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.96);
  const pdfBlob = jpegDataUrlToPdfBlob(jpegUrl, width, height);
  triggerBlobDownload(pdfBlob, filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

/**
 * Generates and downloads an official Company GST Tax Invoice PDF containing both the
 * BIZCON Logo and MIG Crest Logo, Company Name, GSTIN, Delegate Details, and 18% GST Breakdown.
 */
export async function downloadCompanyGstInvoicePdf(
  ticket: AttendeeTicketPayload,
  settings: EventSettings | null
): Promise<void> {
  const width = 1240;
  const height = 1754; // A4 @ 150 DPI
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Crisp White Page Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Deep Royal Indigo Top Banner Header
  const headerGrad = ctx.createLinearGradient(0, 0, width, 240);
  headerGrad.addColorStop(0, '#130738');
  headerGrad.addColorStop(1, '#1E0D54');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(0, 0, width, 240);

  // Cyan Bottom Rule on Header
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(0, 240, width, 6);

  // Load Official BIZCON and MIG Logos
  const bizconLogoUrl = settings?.bizcon_logo_url || OFFICIAL_BIZCON_LOGO_ASSET;
  const migLogoUrl = settings?.mig_logo_url || OFFICIAL_MIG_LOGO_ASSET;
  const [bizconImg, migImg] = await Promise.all([
    loadImageForPdf(bizconLogoUrl),
    loadImageForPdf(migLogoUrl),
  ]);

  // Draw BIZCON Logo on Left of Header
  if (bizconImg) {
    const targetH = 115;
    const ratio = bizconImg.width / Math.max(1, bizconImg.height);
    const targetW = Math.min(360, targetH * ratio);
    ctx.drawImage(bizconImg, 64, 62, targetW, targetH);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 44px "Big Shoulders Display", sans-serif';
    ctx.fillText('MIG BIZCON 2027', 64, 130);
  }

  // Draw Clean MIG Logo on Right of Header (no circular frame)
  if (migImg) {
    const dim = 132;
    const ratio = Math.min(dim / migImg.width, dim / migImg.height);
    const dw = migImg.width * ratio;
    const dh = migImg.height * ratio;
    ctx.drawImage(migImg, width - 64 - dim + (dim - dw) / 2, 54 + (dim - dh) / 2, dw, dh);
  }

  // Center-Right Title in Header
  ctx.textAlign = 'right';
  ctx.fillStyle = '#00AEEF';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText('TAX INVOICE / OFFICIAL RECEIPT', width - 225, 108);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 42px "Big Shoulders Display", sans-serif';
  ctx.fillText('MIG BIZCON 2027', width - 225, 152);
  ctx.fillStyle = '#C4B8F0';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('08–09 Jan 2027 • FLAME University, Pune', width - 225, 180);

  ctx.textAlign = 'left';

  // Invoice Metadata Strip
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(64, 280, width - 128, 110);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 280, width - 128, 110);

  const invoiceNo = `INV-${ticket.registration_number || ticket.id.slice(0, 8).toUpperCase()}`;
  const invoiceDate = ticket.confirmed_at
    ? new Date(ticket.confirmed_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  const metaCols = [
    { label: 'INVOICE NUMBER', value: invoiceNo, x: 92 },
    { label: 'INVOICE DATE', value: invoiceDate, x: 390 },
    {
      label: 'REGISTRATION NO.',
      value: ticket.registration_number || 'CONFIRMED',
      x: 660,
    },
    {
      label: 'PAYMENT STATUS',
      value: ticket.payment_status === 'PAID' ? 'PAID (CONFIRMED)' : ticket.payment_status,
      x: 940,
    },
  ];

  metaCols.forEach((col) => {
    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(col.label, col.x, 322);
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(col.value, col.x, 356);
  });

  // Two-Column Organiser vs Billed To Box
  const colW = (width - 156) / 2;
  const boxY = 420;
  const boxH = 285;

  // Left Box: Organiser Details
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(64, boxY, colW, boxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(64, boxY, colW, boxH);

  ctx.fillStyle = '#0284C7';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText('ISSUED BY (SUPPLIER / ORGANISER)', 90, boxY + 34);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MAHESH INDUSTRIAL GROUP', 90, boxY + 68);

  ctx.fillStyle = '#334155';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('CTS No. 3201B, Bldg No. A Symphony,', 90, boxY + 98);
  ctx.fillText('Range Hills Road, Ashok Nagar, PUNE - 411020', 90, boxY + 124);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('GSTIN/UIN: 27AADTM7954N1ZS', 90, boxY + 156);
  ctx.fillStyle = '#334155';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('State Name : Maharashtra, Code : 27', 90, boxY + 184);
  ctx.fillText('E-Mail : president@migindia.org', 90, boxY + 212);
  ctx.fillStyle = '#475569';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('SAC Code: 998596 (Convention & Event Services)', 90, boxY + 244);

  // Right Box: Billed To Company / Delegate
  const rightX = 64 + colW + 28;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rightX, boxY, colW, boxH);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(rightX, boxY, colW, boxH);

  ctx.fillStyle = '#0284C7';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText('BILLED TO (COMPANY / DELEGATE)', rightX + 26, boxY + 40);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((ticket.company_legal_name || ticket.company || ticket.full_name).slice(0, 34), rightX + 26, boxY + 78);

  ctx.fillStyle = '#1E293B';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillText(
    `COMPANY GSTIN: ${ticket.gstin && ticket.gstin.trim() ? ticket.gstin.trim().toUpperCase() : 'NOT PROVIDED'}`,
    rightX + 26,
    boxY + 114
  );

  ctx.fillStyle = '#334155';
  ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Delegate: ${ticket.full_name} (${ticket.designation})`, rightX + 26, boxY + 148);
  const addrLine = ticket.billing_address && ticket.billing_address.trim()
    ? ticket.billing_address.trim().slice(0, 48)
    : `${ticket.city}, ${ticket.state}`;
  ctx.fillText(`Address: ${addrLine}`, rightX + 26, boxY + 176);
  if (ticket.mig_member_number && ticket.mig_member_number.trim()) {
    ctx.fillText(`MIG Member No: ${ticket.mig_member_number.trim()}`, rightX + 26, boxY + 204);
  }
  ctx.fillText(
    `Contact: ${ticket.phone || ''} ${ticket.email ? `• ${ticket.email}` : ''}`.slice(0, 48),
    rightX + 26,
    boxY + 234
  );

  // Itemized Fee Table
  const tableY = 735;
  ctx.fillStyle = '#130738';
  ctx.fillRect(64, tableY, width - 128, 56);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('DESCRIPTION OF SERVICE', 92, tableY + 34);
  ctx.fillText('SAC', 740, tableY + 34);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT (INR)', width - 92, tableY + 34);
  ctx.textAlign = 'left';

  const baseFee =
    typeof ticket.base_fee_inr === 'number' && ticket.base_fee_inr > 0
      ? ticket.base_fee_inr
      : Math.round(ticket.locked_fee_inr / 1.18);
  const membershipFee = Math.min(100, Math.max(0, baseFee));
  const adjustedDelegateFee = Math.max(0, baseFee - membershipFee);
  const stayFee = typeof ticket.stay_fee_inr === 'number' ? ticket.stay_fee_inr : 0;
  const subtotal =
    typeof ticket.subtotal_fee_inr === 'number' && ticket.subtotal_fee_inr > 0
      ? ticket.subtotal_fee_inr
      : baseFee + stayFee;
  const gstAmount =
    typeof ticket.gst_amount_inr === 'number' && ticket.gst_amount_inr > 0
      ? ticket.gst_amount_inr
      : Math.round(subtotal * 0.18);
  const totalAmount = ticket.locked_fee_inr || subtotal + gstAmount;

  let curRowY = tableY + 56;

  // Row 1: Delegate Pass Category (less ₹100 membership split)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(64, curRowY, width - 128, 86);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(64, curRowY, width - 128, 86);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`MIG BIZCON 2027 Delegate Registration — ${ticket.category_name}`, 92, curRowY + 36);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Access to Summit Sessions, Keynotes, Expo & Networking Dinner', 92, curRowY + 64);
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('998596', 740, curRowY + 48);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(`INR ${adjustedDelegateFee.toLocaleString('en-IN')}.00`, width - 92, curRowY + 48);
  ctx.textAlign = 'left';
  curRowY += 86;

  // Row 2: MIG BiZCON 2027 Membership (+100 INR, carved out of delegate fee)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(64, curRowY, width - 128, 68);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(64, curRowY, width - 128, 68);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MIG BiZCON 2027 Membership', 92, curRowY + 40);
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('998596', 740, curRowY + 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(`INR ${membershipFee.toLocaleString('en-IN')}.00`, width - 92, curRowY + 40);
  ctx.textAlign = 'left';
  curRowY += 68;

  // Row 2: Optional Accommodation Add-on
  const stayLabel =
    ticket.stay_option === 'FLAME_UNIVERSITY'
      ? 'Accommodation Add-On: FLAME University Campus Stay'
      : ticket.stay_option === 'OXFORD_GOLF_CLUB'
      ? 'Accommodation Add-On: Oxford Golf Resort Executive Stay'
      : 'Accommodation Add-On: None Selected (Event Pass Only)';

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(64, curRowY, width - 128, 76);
  ctx.strokeStyle = '#E2E8F0';
  ctx.strokeRect(64, curRowY, width - 128, 76);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(stayLabel, 92, curRowY + 44);
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('996311', 740, curRowY + 44);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText(`INR ${stayFee.toLocaleString('en-IN')}.00`, width - 92, curRowY + 44);
  ctx.textAlign = 'left';
  curRowY += 76;

  // Totals & GST Summary Box
  const sumX = 640;
  const sumW = width - 64 - sumX;
  let sumY = curRowY + 32;

  const drawSummaryLine = (label: string, val: string, bold = false, highlight = false) => {
    ctx.fillStyle = highlight ? '#130738' : '#F8FAFC';
    ctx.fillRect(sumX, sumY, sumW, 54);
    ctx.strokeStyle = '#CBD5E1';
    ctx.strokeRect(sumX, sumY, sumW, 54);

    ctx.fillStyle = highlight ? '#FFFFFF' : bold ? '#0F172A' : '#475569';
    ctx.font = `${bold || highlight ? '800' : '600'} 17px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(label, sumX + 24, sumY + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = highlight ? '#00AEEF' : '#0F172A';
    ctx.font = `${bold || highlight ? '800' : '700'} 19px "JetBrains Mono", monospace`;
    ctx.fillText(val, sumX + sumW - 24, sumY + 34);
    ctx.textAlign = 'left';
    sumY += 54;
  };

  drawSummaryLine('Taxable Subtotal', `INR ${subtotal.toLocaleString('en-IN')}.00`, true, false);
  drawSummaryLine(
    'CGST (9%) + SGST (9%) / IGST (18%)',
    `INR ${gstAmount.toLocaleString('en-IN')}.00`,
    false,
    false
  );
  drawSummaryLine(
    'TOTAL AMOUNT PAID (INCL. 18% GST)',
    `INR ${totalAmount.toLocaleString('en-IN')}.00`,
    true,
    true
  );

  // Payment Transaction Reference Box on Left of Summary
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(64, curRowY + 32, 540, 162);
  ctx.strokeStyle = '#CBD5E1';
  ctx.strokeRect(64, curRowY + 32, 540, 162);

  ctx.fillStyle = '#0284C7';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText('PAYMENT & VERIFICATION DETAILS', 90, curRowY + 68);

  ctx.fillStyle = '#334155';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `Gateway Reference: ${ticket.payment_reference_id || 'CCAVENUE_VERIFIED'}`,
    90,
    curRowY + 104
  );
  ctx.fillText(
    `Pass Token: ${ticket.opaque_qr_token}`,
    90,
    curRowY + 134
  );
  ctx.fillText('Reverse Charge Applicable: No', 90, curRowY + 164);

  // Footer Authorization Note
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(64, height - 180, width - 128, 2);

  ctx.fillStyle = '#475569';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'This is a computer-generated official GST Tax Invoice & Receipt for MIG BIZCON 2027 and does not require a physical signature.',
    64,
    height - 135
  );
  ctx.fillStyle = '#130738';
  ctx.font = '800 16px "JetBrains Mono", monospace';
  ctx.fillText(
    'MAHESH INDUSTRIAL GROUP (MIG) • +91 849 898 0000 • register@migindia.org',
    64,
    height - 95
  );

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.95);
  const pdfBlob = jpegDataUrlToPdfBlob(jpegUrl, width, height);
  const regSlug = ticket.registration_number || ticket.id.slice(0, 8);
  triggerBlobDownload(pdfBlob, `MIG_BIZCON_2027_GST_Invoice_${regSlug}.pdf`);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export function downloadVmApplicationPdf(app: VmApplicationRecord): void {
  const width = 1240;
  const margin = 64;
  const contentWidth = width - margin * 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return;

  const qaBlocks = (app.answers || []).map((qa, idx) => {
    mctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    const qLines = wrapCanvasText(mctx, `${idx + 1}. ${qa.question}`, contentWidth - 28);
    mctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    const aLines = wrapCanvasText(mctx, qa.answer || '—', contentWidth - 28);
    const blockHeight = 24 + qLines.length * 25 + 10 + aLines.length * 24 + 18;
    return { qLines, aLines, blockHeight };
  });

  const headerHeight = 320;
  const footerHeight = 90;
  const totalQaHeight = qaBlocks.reduce((sum, b) => sum + b.blockHeight + 14, 0);
  const height = Math.max(1754, headerHeight + totalQaHeight + footerHeight + 60);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header band
  ctx.fillStyle = '#130738';
  ctx.fillRect(0, 0, width, 165);
  ctx.fillStyle = '#00AEEF';
  ctx.fillRect(0, 165, width, 6);

  ctx.fillStyle = '#CCFF00';
  ctx.font = '800 18px "JetBrains Mono", monospace';
  ctx.fillText(`VENTURES & MENTORS · ${app.application_ref}`, margin, 54);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${app.full_name} — ${app.venture_name}`.slice(0, 56), margin, 108);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(
    `${app.city} · ${app.phone} · ${app.email} · Status: ${app.screening_status}`,
    margin,
    144
  );

  // Meta bar
  let y = 205;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(margin, y, contentWidth, 90);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(margin, y, contentWidth, 90);

  ctx.fillStyle = '#130738';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Track: ${app.section_label || 'Startup Pitch Session'}`, margin + 18, y + 32);
  ctx.fillText(
    `Submitted: ${new Date(app.created_at).toLocaleString('en-IN')}`,
    margin + 18,
    y + 62
  );
  if (app.media_link) {
    ctx.fillStyle = '#0284C7';
    ctx.fillText(`Pitch / Video Link: ${app.media_link.slice(0, 65)}`, margin + 470, y + 32);
  }
  if (app.website_or_linkedin) {
    ctx.fillStyle = '#334155';
    ctx.fillText(`Website: ${app.website_or_linkedin.slice(0, 65)}`, margin + 470, y + 62);
  }

  y = headerHeight;

  for (const block of qaBlocks) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(margin, y, contentWidth, block.blockHeight);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(margin, y, contentWidth, block.blockHeight);

    let ty = y + 28;
    ctx.fillStyle = '#130738';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    for (const line of block.qLines) {
      ctx.fillText(line, margin + 14, ty);
      ty += 25;
    }

    ty += 8;
    ctx.fillStyle = '#334155';
    ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
    for (const line of block.aLines) {
      ctx.fillText(line, margin + 14, ty);
      ty += 24;
    }

    y += block.blockHeight + 14;
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText(
    'MIG BIZCON 2027 · VENTURES & MENTORS APPLICATION · register@migindia.org',
    margin,
    height - 36
  );

  const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
  const pdfBlob = jpegDataUrlToPdfBlob(jpegUrl, width, height);
  triggerBlobDownload(pdfBlob, `VM_Application_${app.application_ref}.pdf`);
}
