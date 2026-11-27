import React, { useEffect, useRef, useState, useCallback } from 'react';
import { AttendeeTicketPayload, EventSettings } from '../types/bizcon';
import { renderBadgeToCanvas } from '../utils/badgeCanvasRenderer';
import {
  BizconLogoLockup,
  MigOfficialCrest,
  PixelChevronMatrix,
} from './BrandGraphics';
import {
  X,
  Download,
  Share2,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Shield,
  QrCode,
  Search,
  Sparkles,
} from 'lucide-react';

interface AttendeeTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialToken: string | null;
  settings: EventSettings;
  onDataUpdated: () => void;
}

export const AttendeeTicketModal: React.FC<AttendeeTicketModalProps> = ({
  isOpen,
  onClose,
  initialToken,
  settings,
  onDataUpdated,
}) => {
  const [token, setToken] = useState<string>(initialToken || '');
  const [ticket, setTicket] = useState<AttendeeTicketPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<string>('');

  // Lookup Form State (when user opens "My Ticket" without a token)
  const [lookupEmail, setLookupEmail] = useState<string>('');
  const [lookupPhoneOrId, setLookupPhoneOrId] = useState<string>('');

  // Canvas refs for 1080x1080 Square & 1080x1920 Portrait #IRegistered Badges
  const squareCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const portraitCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [squareBadgeUrl, setSquareBadgeUrl] = useState<string>('');
  const [portraitBadgeUrl, setPortraitBadgeUrl] = useState<string>('');
  const [activeBadgeTab, setActiveBadgeTab] = useState<'SQUARE' | 'PORTRAIT'>('SQUARE');
  const [generatingBadges, setGeneratingBadges] = useState<boolean>(false);

  // Payment processing state
  const [processingPaymentAction, setProcessingPaymentAction] = useState<boolean>(false);

  useEffect(() => {
    if (initialToken) {
      setToken(initialToken);
    }
  }, [initialToken]);

  const fetchTicket = useCallback(async (targetToken: string) => {
    if (!targetToken) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(targetToken)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Ticket not found.');
        setTicket(null);
      } else {
        setTicket(data);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load registration record.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && token) {
      fetchTicket(token);
    }
  }, [isOpen, token, fetchTicket]);

  // Automatically generate 1080x1080 Square and 1080x1920 Portrait badges once CONFIRMED & PAID
  const generateAndSaveBadges = useCallback(
    async (currentTicket: AttendeeTicketPayload, forceRegenerate = false) => {
      if (
        currentTicket.registration_status !== 'CONFIRMED' ||
        currentTicket.payment_status !== 'PAID'
      ) {
        return;
      }

      if (
        !forceRegenerate &&
        currentTicket.generated_badge?.square_image_data &&
        currentTicket.generated_badge?.portrait_image_data &&
        currentTicket.generated_badge?.template_version ===
          currentTicket.badge_template.version
      ) {
        setSquareBadgeUrl(currentTicket.generated_badge.square_image_data);
        setPortraitBadgeUrl(currentTicket.generated_badge.portrait_image_data);
        return;
      }

      const sqCanvas = squareCanvasRef.current || document.createElement('canvas');
      const ptCanvas = portraitCanvasRef.current || document.createElement('canvas');

      setGeneratingBadges(true);
      try {
        const delegateData = {
          full_name: currentTicket.full_name,
          company: currentTicket.company,
          designation: currentTicket.designation,
          city: currentTicket.city,
          state: currentTicket.state,
          category_name: currentTicket.category_name,
          registration_number: currentTicket.registration_number || 'MIG27-1001',
          profile_image_data: currentTicket.profile_image_data,
          qr_code_data_url: currentTicket.qr_code_data_url,
          event_dates: settings.dates_display,
          event_title: settings.event_title,
        };

        const sqDataUrl = await renderBadgeToCanvas(
          sqCanvas,
          currentTicket.badge_template.square_config,
          delegateData,
          {
            showDesignation: currentTicket.badge_template.show_designation,
            showCity: currentTicket.badge_template.show_city,
            migLogoUrl:
              currentTicket.badge_template.mig_logo_url || settings.mig_logo_url,
            bizconLogoUrl:
              currentTicket.badge_template.bizcon_logo_url || settings.bizcon_logo_url,
          }
        );

        const ptDataUrl = await renderBadgeToCanvas(
          ptCanvas,
          currentTicket.badge_template.portrait_config,
          delegateData,
          {
            showDesignation: currentTicket.badge_template.show_designation,
            showCity: currentTicket.badge_template.show_city,
            migLogoUrl:
              currentTicket.badge_template.mig_logo_url || settings.mig_logo_url,
            bizconLogoUrl:
              currentTicket.badge_template.bizcon_logo_url || settings.bizcon_logo_url,
          }
        );

        setSquareBadgeUrl(sqDataUrl);
        setPortraitBadgeUrl(ptDataUrl);

        await fetch(`/api/tickets/${encodeURIComponent(currentTicket.opaque_qr_token)}/save-badges`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            square_image_data: sqDataUrl,
            portrait_image_data: ptDataUrl,
            template_version: currentTicket.badge_template.version,
          }),
        });
      } finally {
        setGeneratingBadges(false);
      }
    },
    [settings]
  );

  useEffect(() => {
    if (
      ticket &&
      ticket.registration_status === 'CONFIRMED' &&
      ticket.payment_status === 'PAID'
    ) {
      generateAndSaveBadges(ticket, false);
    }
  }, [ticket, generateAndSaveBadges]);

  if (!isOpen) return null;

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/public/lookup-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: lookupEmail,
          phoneOrRef: lookupPhoneOrId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No matching registration found.');
      } else {
        setToken(data.opaqueQrToken);
      }
    } catch (err: any) {
      setError(err?.message || 'Lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleTestWebhookCheckout = async (outcome: 'paid' | 'failed') => {
    if (!ticket) return;
    setProcessingPaymentAction(true);
    setError('');
    setStatusBanner('');
    try {
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/test-webhook-checkout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ outcome }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || data.message || 'Webhook verification failed.');
      } else {
        setStatusBanner(data.message || 'Webhook processed.');
        await fetchTicket(ticket.opaque_qr_token);
        onDataUpdated();
      }
    } catch (err: any) {
      setError(err?.message || 'Error processing test webhook.');
    } finally {
      setProcessingPaymentAction(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!ticket) return;
    setProcessingPaymentAction(true);
    setError('');
    try {
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/retry-payment`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to generate new payment link.');
      } else {
        setStatusBanner(`New Razorpay Payment Link created (Ref: ${data.referenceId}).`);
        await fetchTicket(ticket.opaque_qr_token);
      }
    } finally {
      setProcessingPaymentAction(false);
    }
  };

  const handlePrivacyToggle = async (
    nextPublicProfile: boolean,
    nextPublicPhoto: boolean
  ) => {
    if (!ticket) return;
    const res = await fetch(
      `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/privacy`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consent_public_profile: nextPublicProfile,
          consent_public_photo: nextPublicPhoto,
        }),
      }
    );
    if (res.ok) {
      const updated = await res.json();
      setTicket({
        ...ticket,
        consent_public_profile: updated.consent_public_profile,
        consent_public_photo: updated.consent_public_photo,
      });
      setStatusBanner('Your public visibility preferences have been updated on the live wall and map.');
      onDataUpdated();
    }
  };

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareBadge = async (format: 'SQUARE' | 'PORTRAIT') => {
    const dataUrl = format === 'SQUARE' ? squareBadgeUrl : portraitBadgeUrl;
    const fileName = `MIG_BIZCON_2027_${ticket?.registration_number || 'Badge'}_${format}.png`;
    if (!dataUrl) return;

    try {
      if (navigator.share) {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "I'm attending MIG BIZCON 2027 — FUTURE FORWARD >>",
            text: `I just registered for MIG BIZCON 2027 (6–8 Jan 2027 at FLAME University, Pune)! #IRegistered #MIGBIZCON2027`,
            files: [file],
          });
          return;
        }
      }
    } catch {
      // Fallback to direct download if user cancels or share fails
    }
    downloadDataUrl(dataUrl, fileName);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 overflow-y-auto">
      <canvas ref={squareCanvasRef} className="hidden" />
      <canvas ref={portraitCanvasRef} className="hidden" />

      <div className="relative w-full max-w-5xl bg-[#130738] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto">
        {/* Top Bar */}
        <div className="bg-[#1C0B50] px-6 py-4 border-b border-[#00AEEF]/30 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
            <div className="hidden sm:block border-l border-white/15 pl-4">
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                DELEGATE PORTAL · QR PASS &amp; #IREGISTERED BADGES
              </div>
              <div className="text-xs text-slate-300">
                {settings.dates_display} · {settings.venue_name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {ticket && (
              <button
                type="button"
                onClick={() => {
                  setTicket(null);
                  setToken('');
                  setError('');
                  setStatusBanner('');
                }}
                className="text-xs text-[#00AEEF] hover:underline font-semibold"
              >
                Lookup Another Ticket
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded bg-white/5"
              aria-label="Close portal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 sm:p-8 max-h-[84vh] overflow-y-auto">
          {error && (
            <div className="mb-5 bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-3 rounded text-xs flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {statusBanner && (
            <div className="mb-5 bg-[#0A2E36] border border-[#00AEEF] text-white px-4 py-3 rounded text-xs flex items-center justify-between">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner('')}
                className="text-xs underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* VIEW 1: LOOKUP EXISTING TICKET / REGISTRATION */}
          {!token && !loading && (
            <div className="max-w-md mx-auto py-6 space-y-5">
              <div className="text-center">
                <QrCode className="w-12 h-12 text-[#00AEEF] mx-auto mb-2" />
                <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                  RETRIEVE YOUR TICKET &amp; #IREGISTERED BADGE
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Enter your registered email address and mobile number (or Registration ID) to
                  download your QR ticket, generate your badges, retry a pending payment, or manage
                  your privacy settings.
                </p>
              </div>

              <form onSubmit={handleLookupSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                    Registered Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={lookupEmail}
                    onChange={(e) => setLookupEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                    Mobile Number or Registration ID (e.g. MIG27-1001) *
                  </label>
                  <input
                    type="text"
                    required
                    value={lookupPhoneOrId}
                    onChange={(e) => setLookupPhoneOrId(e.target.value)}
                    placeholder="98220XXXXX or MIG27-1001"
                    className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2"
                >
                  <Search className="w-4 h-4" /> FIND MY REGISTRATION &gt;&gt;
                </button>
              </form>
            </div>
          )}

          {loading && (
            <div className="py-16 text-center text-sm text-slate-300">
              Loading your MIG BIZCON 2027 registration record...
            </div>
          )}

          {/* VIEW 2: PENDING OR FAILED PAYMENT (NO CONFIRMED TICKET ISSUED YET) */}
          {ticket &&
            (ticket.registration_status !== 'CONFIRMED' ||
              ticket.payment_status !== 'PAID') && (
              <div className="max-w-2xl mx-auto space-y-6">
                <div className="bg-[#1A0A4A] border-2 border-[#F59E0B] rounded-lg p-6">
                  <div className="flex items-start gap-3">
                    {ticket.payment_status === 'FAILED' ||
                    ticket.payment_status === 'EXPIRED' ? (
                      <AlertTriangle className="w-7 h-7 text-[#E11D74] shrink-0" />
                    ) : (
                      <Clock className="w-7 h-7 text-[#F59E0B] shrink-0" />
                    )}
                    <div className="flex-1">
                      <div className="text-xs font-mono uppercase text-[#F59E0B]">
                        REGISTRATION STATUS: {ticket.registration_status} · PAYMENT:{' '}
                        {ticket.payment_status}
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-1">
                        {ticket.payment_status === 'FAILED'
                          ? 'PAYMENT UNSUCCESSFUL — RETRY AVAILABLE'
                          : 'COMPLETE YOUR PAYMENT TO CONFIRM REGISTRATION'}
                      </h3>
                      <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                        Per MIG BIZCON 2027 security protocol, confirmed registration numbers, QR
                        check-in passes, and personalised <strong>#IRegistered</strong> badges are
                        issued exclusively after payment verification via our server-side Razorpay
                        webhook.
                      </p>
                    </div>
                  </div>

                  {/* Summary Table */}
                  <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400">Delegate</div>
                      <div className="font-bold text-white">{ticket.full_name}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Category</div>
                      <div className="font-bold text-[#00AEEF]">{ticket.category_name}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Locked Fee</div>
                      <div className="font-mono font-bold text-[#CCFF00] tabular-nums">
                        ₹{ticket.locked_fee_inr.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Payment Reference</div>
                      <div className="font-mono text-white truncate">
                        {ticket.payment_reference_id || 'Pending'}
                      </div>
                    </div>
                  </div>

                  {/* Hosted Razorpay Link or Retry Button */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {ticket.payment_link_url &&
                      ticket.payment_link_url.startsWith('https://') && (
                        <a
                          href={ticket.payment_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                        >
                          OPEN RAZORPAY PAYMENT PAGE <ExternalLink className="w-4 h-4" />
                        </a>
                      )}

                    {(ticket.payment_status === 'FAILED' ||
                      ticket.payment_status === 'EXPIRED' ||
                      ticket.payment_status === 'CANCELLED') && (
                      <button
                        type="button"
                        disabled={processingPaymentAction}
                        onClick={handleRetryPayment}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                      >
                        <RefreshCw className="w-4 h-4" /> GENERATE NEW PAYMENT LINK (RETRY)
                      </button>
                    )}
                  </div>
                </div>

                {/* Sandbox / Test Mode Webhook Verification Console */}
                {ticket.is_test_payment && (
                  <div className="bg-[#15083B] border border-[#00AEEF]/40 rounded-lg p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                          RAZORPAY TEST MODE SANDBOX · SERVER-SIDE HMAC-SHA256 WEBHOOK
                        </div>
                        <h4 className="font-display text-2xl font-bold uppercase text-white">
                          VERIFY PAYMENT VIA SIGNED RAZORPAY WEBHOOK
                        </h4>
                      </div>
                      <span className="text-xs font-mono text-[#CCFF00] bg-[#1F0E54] px-2.5 py-1 rounded border border-[#CCFF00]/30">
                        TEST MODE
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      In Test Mode, clicking below dispatches a cryptographically signed{' '}
                      <code className="text-[#00AEEF]">payment_link.paid</code> or{' '}
                      <code className="text-[#E11D74]">payment.failed</code> webhook event to{' '}
                      <code>POST /api/webhooks/razorpay</code> with an HMAC-SHA256{' '}
                      <code>X-Razorpay-Signature</code> header to verify the end-to-end payment,
                      QR ticket, and #IRegistered badge pipeline.
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={processingPaymentAction}
                        onClick={() => handleTestWebhookCheckout('paid')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {processingPaymentAction
                          ? 'VERIFYING WEBHOOK...'
                          : `COMPLETE TEST PAYMENT (₹${ticket.locked_fee_inr.toLocaleString('en-IN')}) >>`}
                      </button>

                      <button
                        type="button"
                        disabled={processingPaymentAction}
                        onClick={() => handleTestWebhookCheckout('failed')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#3B0A26] hover:bg-[#520E35] text-white border border-[#E11D74] font-bold text-xs uppercase tracking-wider rounded transition-colors"
                      >
                        Simulate Failed Payment
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* VIEW 3: CONFIRMED REGISTRATION — OFFICIAL 01A QR TICKET + #IREGISTERED BADGES */}
          {ticket &&
            ticket.registration_status === 'CONFIRMED' &&
            ticket.payment_status === 'PAID' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* LEFT COLUMN (5 Cols): OFFICIAL 01A FUTURE FORWARD LANYARD PASS & QR TICKET */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="relative rounded-xl overflow-hidden border-2 border-[#00AEEF] bizcon-scanlines p-6 shadow-2xl">
                    {/* Top Lanyard Slot Graphic matching 01A Badge */}
                    <div className="flex items-center justify-between mb-5">
                      <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
                      <MigOfficialCrest
                        size="sm"
                        migLogoUrl={settings.mig_logo_url}
                        withWhiteTab
                      />
                    </div>

                    <div className="font-display text-5xl font-extrabold uppercase tracking-tight text-[#00AEEF] leading-none">
                      DELEGATE
                    </div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-[#CCFF00] mt-1">
                      CONFIRMED PASS · {ticket.category_name.toUpperCase()}
                    </div>

                    <div className="mt-5 flex items-center gap-4">
                      <img
                        src={ticket.profile_image_data}
                        alt={ticket.full_name}
                        className="w-20 h-20 rounded-lg object-cover border-2 border-[#00AEEF] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-display text-3xl font-extrabold uppercase text-white leading-tight truncate">
                          {ticket.full_name}
                        </div>
                        <div className="text-xs font-bold text-[#00AEEF] truncate mt-0.5">
                          {ticket.designation}
                        </div>
                        <div className="text-xs text-slate-200 truncate">{ticket.company}</div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {ticket.city}, {ticket.state}
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          REGISTRATION ID
                        </div>
                        <div className="font-mono text-base font-bold text-[#CCFF00] tabular-nums">
                          {ticket.registration_number}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          EVENT DATES
                        </div>
                        <div className="font-mono text-xs font-bold text-white">
                          6–8 JAN 2027
                        </div>
                      </div>
                      <div className="col-span-2">
                        <div className="text-[10px] font-mono uppercase text-slate-400">
                          VENUE
                        </div>
                        <div className="text-xs font-semibold text-white">
                          {settings.venue_name} · Lavale, Pune
                        </div>
                      </div>
                    </div>

                    {/* Bottom 01A Pixel Chevrons + Opaque QR Code */}
                    <div className="mt-6 pt-4 border-t border-white/15 flex items-end justify-between gap-4">
                      <div className="flex-1">
                        <PixelChevronMatrix compact className="max-w-[170px]" />
                        <div className="text-[10px] font-mono uppercase text-slate-300 mt-2">
                          PRESENT FOR DAILY GATE CHECK-IN (6, 7 &amp; 8 JAN)
                        </div>
                      </div>

                      {ticket.qr_code_data_url && (
                        <div className="bg-white p-2 rounded-lg shadow-lg shrink-0 border-2 border-[#00AEEF]">
                          <img
                            src={ticket.qr_code_data_url}
                            alt="Opaque Registration QR Ticket"
                            className="w-28 h-28 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Self-Service Privacy Controls */}
                  <div className="bg-[#180A44] border border-white/15 rounded-lg p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#00AEEF]">
                      <Shield className="w-4 h-4" /> MANAGE YOUR PUBLIC PRIVACY PREFERENCES
                    </div>
                    <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                      <span>Show my Name &amp; Company on Public Wall &amp; Map</span>
                      <input
                        type="checkbox"
                        checked={ticket.consent_public_profile}
                        onChange={(e) =>
                          handlePrivacyToggle(
                            e.target.checked,
                            e.target.checked ? ticket.consent_public_photo : false
                          )
                        }
                        className="w-4 h-4 accent-[#00AEEF]"
                      />
                    </label>
                    <label
                      className={`flex items-center justify-between text-xs text-slate-200 cursor-pointer ${
                        !ticket.consent_public_profile ? 'opacity-50' : ''
                      }`}
                    >
                      <span>Show my Photograph on Public Registration Wall</span>
                      <input
                        type="checkbox"
                        disabled={!ticket.consent_public_profile}
                        checked={ticket.consent_public_profile && ticket.consent_public_photo}
                        onChange={(e) =>
                          handlePrivacyToggle(ticket.consent_public_profile, e.target.checked)
                        }
                        className="w-4 h-4 accent-[#00AEEF]"
                      />
                    </label>
                  </div>
                </div>

                {/* RIGHT COLUMN (7 Cols): PERSONALISED #IREGISTERED SOCIAL BADGE GENERATOR */}
                <div className="lg:col-span-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono uppercase text-[#00AEEF]">
                        PERSONALISED SOCIAL MEDIA GRAPHICS · HIGH-RES PNG
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                        YOUR #IREGISTERED SOCIAL BADGES &gt;&gt;
                      </h3>
                    </div>

                    <div className="inline-flex bg-[#180A44] border border-[#00AEEF]/35 p-1 rounded">
                      <button
                        type="button"
                        onClick={() => setActiveBadgeTab('SQUARE')}
                        className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition-colors ${
                          activeBadgeTab === 'SQUARE'
                            ? 'bg-[#00AEEF] text-[#0B0426]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Square (1080×1080)
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveBadgeTab('PORTRAIT')}
                        className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition-colors ${
                          activeBadgeTab === 'PORTRAIT'
                            ? 'bg-[#00AEEF] text-[#0B0426]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        Story (1080×1920)
                      </button>
                    </div>
                  </div>

                  {/* Badge Preview Viewport */}
                  <div className="bg-[#0D0426] border border-[#00AEEF]/30 rounded-lg p-5 flex flex-col items-center justify-center min-h-[420px]">
                    {generatingBadges ? (
                      <div className="text-sm text-slate-300 flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-[#00AEEF]" />
                        Rendering high-resolution 1080p #IRegistered badges...
                      </div>
                    ) : activeBadgeTab === 'SQUARE' ? (
                      squareBadgeUrl && (
                        <img
                          src={squareBadgeUrl}
                          alt="1080x1080 Square #IRegistered Badge"
                          className="w-full max-w-[390px] aspect-square object-contain rounded shadow-2xl border border-white/15"
                        />
                      )
                    ) : (
                      portraitBadgeUrl && (
                        <img
                          src={portraitBadgeUrl}
                          alt="1080x1920 Story #IRegistered Badge"
                          className="h-[420px] w-auto object-contain rounded shadow-2xl border border-white/15"
                        />
                      )
                    )}
                  </div>

                  {/* Action Buttons: Download Square, Download Story, Share, Regenerate */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          squareBadgeUrl,
                          `MIG_BIZCON_2027_${ticket.registration_number}_Square_1080x1080.png`
                        )
                      }
                      className="flex items-center justify-center gap-2 px-4 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded transition-colors"
                    >
                      <Download className="w-4 h-4" /> Download Square Badge (1080×1080)
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          portraitBadgeUrl,
                          `MIG_BIZCON_2027_${ticket.registration_number}_Story_1080x1920.png`
                        )
                      }
                      className="flex items-center justify-center gap-2 px-4 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded transition-colors"
                    >
                      <Download className="w-4 h-4" /> Download Story Badge (1080×1920)
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShareBadge(activeBadgeTab)}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#210E5E] hover:bg-[#2B1478] text-white border border-[#00AEEF]/40 font-bold text-xs uppercase tracking-wider rounded transition-colors"
                    >
                      <Share2 className="w-4 h-4 text-[#00AEEF]" /> Share Active Badge (LinkedIn / WhatsApp)
                    </button>

                    <button
                      type="button"
                      disabled={generatingBadges}
                      onClick={() => generateAndSaveBadges(ticket, true)}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1B0A4E] hover:bg-[#251068] text-slate-200 border border-white/15 font-bold text-xs uppercase tracking-wider rounded transition-colors"
                    >
                      <Sparkles className="w-4 h-4 text-[#CCFF00]" /> Regenerate Badges from Latest Template
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
};
