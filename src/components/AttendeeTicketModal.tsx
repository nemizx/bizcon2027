import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  AttendeeTicketPayload,
  EventSettings,
  MarketingPreferences,
  ProgramSession,
} from '../types/bizcon';
import { renderBadgeToCanvas } from '../utils/badgeCanvasRenderer';
import { DEFAULT_SQUARE_BADGE_CONFIG } from '../data/defaultBadgeTemplate';
import {
  downloadBadgeAsPdf,
  downloadCompanyGstInvoicePdf,
} from '../utils/pdfGenerator';
import {
  BizconLogoLockup,
  MigOfficialCrest,
} from './BrandGraphics';
import {
  X,
  Download,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Shield,
  Calendar,
  Mail,
  KeyRound,
  LogOut,
  Check,
  FileText,
  MessageCircle,
  Linkedin,
  Facebook,
} from 'lucide-react';

interface AttendeeTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialToken: string | null;
  settings: EventSettings;
  sessions: ProgramSession[];
  onDataUpdated: () => void;
  onSwitchToAdminLogin?: () => void;
  onUserAuthenticated?: (token: string, email: string, name: string) => void;
  onUserLogout?: () => void;
}

const DEFAULT_OTP_EMAIL = 'nladdad2003@gmail.com';

export const AttendeeTicketModal: React.FC<AttendeeTicketModalProps> = ({
  isOpen,
  onClose,
  initialToken,
  settings,
  sessions: propSessions,
  onDataUpdated,
  onSwitchToAdminLogin,
  onUserAuthenticated,
  onUserLogout,
}) => {
  const [token, setToken] = useState<string>(initialToken || '');
  const [ticket, setTicket] = useState<AttendeeTicketPayload | null>(null);
  const [sessions, setSessions] = useState<ProgramSession[]>(propSessions || []);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<string>('');

  // Portal section tabs: PASS | CALENDAR | SECURITY
  const [portalTab, setPortalTab] = useState<'PASS' | 'CALENDAR' | 'SECURITY'>('PASS');
  const [calendarDay, setCalendarDay] = useState<string>('2027-01-08');

  // E-Mail OTP Login State (wired to default email nladdad2003@gmail.com)
  const [authMode, setAuthMode] = useState<'OTP' | 'LOOKUP'>('OTP');
  const [otpEmail, setOtpEmail] = useState<string>(DEFAULT_OTP_EMAIL);
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [otpPreviewCode, setOtpPreviewCode] = useState<string>('');
  const [otpSending, setOtpSending] = useState<boolean>(false);

  // Classic Lookup Fallback
  const [lookupEmail, setLookupEmail] = useState<string>('');
  const [lookupPhoneOrId, setLookupPhoneOrId] = useState<string>('');

  // Unified Official Badge Canvas
  const badgeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [unifiedBadgeUrl, setUnifiedBadgeUrl] = useState<string>('');
  const [generatingBadges, setGeneratingBadges] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState<boolean>(false);

  // Payment & preference saving state
  const [processingPaymentAction, setProcessingPaymentAction] = useState<boolean>(false);
  const [savingSessionPref, setSavingSessionPref] = useState<boolean>(false);

  useEffect(() => {
    setSessions(propSessions || []);
  }, [propSessions]);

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
        setError(data.error || 'Pass not found.');
        setTicket(null);
      } else {
        setTicket(data);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load pass.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && token) {
      fetchTicket(token);
    }
  }, [isOpen, token, fetchTicket]);

  const generateUnifiedBadge = useCallback(
    async (currentTicket: AttendeeTicketPayload) => {
      if (
        currentTicket.registration_status !== 'CONFIRMED' ||
        currentTicket.payment_status !== 'PAID'
      ) {
        return;
      }

      const canvas = badgeCanvasRef.current || document.createElement('canvas');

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

        // Always render the single unified badge layout across the entire site
        const sqDataUrl = await renderBadgeToCanvas(
          canvas,
          DEFAULT_SQUARE_BADGE_CONFIG,
          delegateData,
          {
            showDesignation: true,
            showCity: true,
            migLogoUrl: settings.mig_logo_url,
            bizconLogoUrl: settings.bizcon_logo_url,
          }
        );

        setUnifiedBadgeUrl(sqDataUrl);

        await fetch(
          `/api/tickets/${encodeURIComponent(currentTicket.opaque_qr_token)}/save-badges`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              square_image_data: sqDataUrl,
              portrait_image_data: sqDataUrl,
              template_version: 4,
            }),
          }
        );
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
      generateUnifiedBadge(ticket);
    }
  }, [ticket, generateUnifiedBadge]);

  // Group sessions by slot_id for the selected day
  const daySlots = useMemo(() => {
    const filtered = sessions.filter((s) => s.day_date === calendarDay);
    const map = new Map<string, { slot_id: string; time_label: string; items: ProgramSession[] }>();
    for (const s of filtered) {
      if (!map.has(s.slot_id)) {
        map.set(s.slot_id, { slot_id: s.slot_id, time_label: s.time_label, items: [] });
      }
      map.get(s.slot_id)!.items.push(s);
    }
    return Array.from(map.values());
  }, [sessions, calendarDay]);

  if (!isOpen) return null;

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusBanner('');
    setOtpSending(true);
    try {
      const res = await fetch('/api/user-auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail.trim() || DEFAULT_OTP_EMAIL }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to send OTP.');
      } else {
        setOtpSent(true);
        setOtpEmail(data.email);
        if (data.otpPreview) {
          setOtpPreviewCode(data.otpPreview);
          setOtpCode(data.otpPreview);
        }
        setStatusBanner(`OTP dispatched to ${data.email}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Error requesting OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/user-auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: otpEmail.trim() || DEFAULT_OTP_EMAIL,
          otp: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid OTP.');
      } else {
        setToken(data.opaqueQrToken);
        setOtpSent(false);
        setOtpCode('');
        setOtpPreviewCode('');
        onUserAuthenticated?.(
          data.opaqueQrToken,
          data.user?.email || otpEmail,
          data.user?.fullName || 'Delegate'
        );
        onDataUpdated();
      }
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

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
        onUserAuthenticated?.(data.opaqueQrToken, lookupEmail, data.fullName || 'Delegate');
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
        setStatusBanner(data.message || 'Payment confirmed.');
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
        setStatusBanner(`Payment link created (${data.referenceId}).`);
        await fetchTicket(ticket.opaque_qr_token);
      }
    } finally {
      setProcessingPaymentAction(false);
    }
  };

  const handleToggleConcurrentSession = async (session: ProgramSession) => {
    if (!ticket) return;
    setSavingSessionPref(true);
    try {
      const currentIds = new Set(ticket.selected_sessions || []);
      for (const s of sessions) {
        if (s.slot_id === session.slot_id && s.id !== session.id) {
          currentIds.delete(s.id);
        }
      }
      if (currentIds.has(session.id)) {
        currentIds.delete(session.id);
      } else {
        currentIds.add(session.id);
      }

      const nextIds = Array.from(currentIds);
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/sessions`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionIds: nextIds }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        setTicket({ ...ticket, selected_sessions: data.selected_sessions });
        if (data.sessions) setSessions(data.sessions);
        onDataUpdated();
      }
    } finally {
      setSavingSessionPref(false);
    }
  };

  const handleSaveSecurityAndMarketing = async (
    nextPublicProfile: boolean,
    nextPublicPhoto: boolean,
    nextMarketing: MarketingPreferences
  ) => {
    if (!ticket) return;
    const res = await fetch(
      `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/security-preferences`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consent_public_profile: nextPublicProfile,
          consent_public_photo: nextPublicPhoto,
          marketing_preferences: nextMarketing,
        }),
      }
    );
    if (res.ok) {
      const updated = await res.json();
      setTicket({
        ...ticket,
        consent_public_profile: updated.consent_public_profile,
        consent_public_photo: updated.consent_public_photo,
        marketing_preferences: updated.marketing_preferences,
      });
      setStatusBanner('Security & marketing preferences updated.');
      onDataUpdated();
    }
  };

  const dispatchShareWebhook = async (platform: string, targetUrl: string) => {
    if (!ticket) return;
    try {
      await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/share-webhook`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ platform, targetUrl }),
        }
      );
    } catch {
      // Non-blocking webhook tracking
    }
  };

  const handleDownloadBadgePdf = async () => {
    if (!ticket || !unifiedBadgeUrl) return;
    setDownloadingPdf(true);
    try {
      const filename = `MIG_BIZCON_2027_${ticket.registration_number || 'Pass'}_Badge.pdf`;
      await downloadBadgeAsPdf(unifiedBadgeUrl, filename);
      await dispatchShareWebhook('PDF_DOWNLOAD', window.location.origin);
      setStatusBanner('Official Badge PDF downloaded.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadCompanyInvoice = async () => {
    if (!ticket) return;
    setDownloadingInvoice(true);
    try {
      await downloadCompanyGstInvoicePdf(ticket, settings);
      await dispatchShareWebhook('GST_INVOICE_PDF', window.location.origin);
      setStatusBanner('Company GST Tax Invoice PDF downloaded.');
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const shareBaseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ticket=${encodeURIComponent(ticket?.opaque_qr_token || '')}`
      : 'https://migindia.org';

  const shareCaption = ticket
    ? `I'm attending MIG BIZCON 2027 — FUTURE FORWARD >> (08–09 Jan 2027 at FLAME University, Pune) as a ${ticket.category_name}! Pass ID: ${ticket.registration_number || 'CONFIRMED'} #IRegistered #MIGBIZCON2027`
    : "I'm attending MIG BIZCON 2027 — FUTURE FORWARD >> #IRegistered";

  const whatsappShareHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `${shareCaption} ${shareBaseUrl}`
  )}`;
  const linkedinShareHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareBaseUrl
  )}`;
  const facebookShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareBaseUrl
  )}&quote=${encodeURIComponent(shareCaption)}`;

  const marketingPrefs: MarketingPreferences = ticket?.marketing_preferences || {
    email: true,
    whatsapp: true,
    sms: false,
    partner_updates: true,
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 overflow-y-auto">
      <canvas ref={badgeCanvasRef} className="hidden" />

      <div className="relative w-full max-w-4xl bg-[#130738] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto">
        {/* Top Header */}
        <div className="bg-[#1C0B50] px-6 py-4 border-b border-[#00AEEF]/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
            <div className="hidden sm:block border-l border-white/15 pl-4">
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                MY PASS &amp; DELEGATE PORTAL
              </div>
              <div className="text-xs text-slate-300">
                {ticket
                  ? `${ticket.full_name} (${ticket.registration_number || 'Pending'})`
                  : settings.dates_display}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {ticket && (
              <>
                <div className="inline-flex bg-[#130738] border border-[#00AEEF]/35 p-1 rounded">
                  <button
                    type="button"
                    onClick={() => setPortalTab('PASS')}
                    className={`px-3 py-1 text-xs font-bold uppercase rounded transition-colors ${
                      portalTab === 'PASS'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    My Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalTab('CALENDAR')}
                    className={`px-3 py-1 text-xs font-bold uppercase rounded transition-colors ${
                      portalTab === 'CALENDAR'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Workshop Preferences
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalTab('SECURITY')}
                    className={`px-3 py-1 text-xs font-bold uppercase rounded transition-colors ${
                      portalTab === 'SECURITY'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Security &amp; Marketing
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTicket(null);
                    setToken('');
                    setError('');
                    setStatusBanner('');
                    onUserLogout?.();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white bg-white/5 rounded"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </>
            )}

            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />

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
            <div className="mb-4 bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-2.5 rounded text-xs flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          {statusBanner && (
            <div className="mb-4 bg-[#0A2E36] border border-[#00AEEF] text-white px-4 py-2.5 rounded text-xs flex items-center justify-between">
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

          {/* VIEW 1: LOGIN PAGE (USER E-MAIL OTP OR SITE ADMIN SWITCH) */}
          {!token && !loading && (
            <div className="max-w-md mx-auto py-4 space-y-5">
              {/* Role Switcher: User vs Site Admin */}
              <div className="grid grid-cols-2 bg-[#190A47] border border-[#00AEEF]/35 p-1 rounded">
                <button
                  type="button"
                  className="py-2 text-xs font-extrabold uppercase tracking-wider rounded bg-[#00AEEF] text-[#0B0426]"
                >
                  User (E-Mail OTP)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToAdminLogin?.();
                  }}
                  className="py-2 text-xs font-extrabold uppercase tracking-wider rounded text-slate-300 hover:text-white"
                >
                  Site Admin
                </button>
              </div>

              <div className="text-center">
                <Mail className="w-10 h-10 text-[#00AEEF] mx-auto mb-2" />
                <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                  MY PASS · E-MAIL OTP SIGN IN
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Wired to default email{' '}
                  <span className="text-[#CCFF00] font-mono">{DEFAULT_OTP_EMAIL}</span>
                </p>
              </div>

              {authMode === 'OTP' ? (
                !otpSent ? (
                  <form onSubmit={handleRequestOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={otpEmail}
                        onChange={(e) => setOtpEmail(e.target.value)}
                        placeholder={DEFAULT_OTP_EMAIL}
                        className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={otpSending}
                      className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" />
                      {otpSending ? 'SENDING OTP...' : 'SEND LOGIN OTP >>'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    {otpPreviewCode && (
                      <div className="bg-[#180A44] border border-[#CCFF00]/50 p-3 rounded text-center">
                        <div className="text-[10px] font-mono uppercase text-slate-300">
                          EMAIL DISPATCHED TO {otpEmail.toUpperCase()} · INSTANT OTP
                        </div>
                        <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tracking-widest mt-0.5">
                          {otpPreviewCode}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                        6-Digit OTP Code
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full bg-[#190A47] border border-[#00AEEF] rounded px-3.5 py-2.5 text-center font-mono text-xl tracking-widest text-white focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors cursor-pointer"
                    >
                      VERIFY OTP &amp; OPEN MY PASS &gt;&gt;
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setOtpSent(false);
                        setOtpCode('');
                      }}
                      className="w-full text-xs text-slate-400 hover:text-white underline text-center"
                    >
                      Change Email / Resend OTP
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLookupSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Registered Email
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
                      Mobile or Registration ID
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
                    className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                  >
                    FIND PASS &gt;&gt;
                  </button>
                </form>
              )}

              <div className="pt-2 border-t border-white/10 text-center">
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'OTP' ? 'LOOKUP' : 'OTP')}
                  className="text-xs text-[#00AEEF] hover:underline"
                >
                  {authMode === 'OTP'
                    ? 'Or lookup by Email + Registration ID'
                    : 'Back to E-Mail OTP Sign In'}
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="py-16 text-center text-sm text-slate-300">
              Loading your pass...
            </div>
          )}

          {/* VIEW 2: PENDING OR FAILED PAYMENT */}
          {ticket &&
            (ticket.registration_status !== 'CONFIRMED' ||
              ticket.payment_status !== 'PAID') && (
              <div className="max-w-2xl mx-auto space-y-5">
                <div className="bg-[#1A0A4A] border-2 border-[#F59E0B] rounded-lg p-5">
                  <div className="flex items-start gap-3">
                    {ticket.payment_status === 'FAILED' ||
                    ticket.payment_status === 'EXPIRED' ? (
                      <AlertTriangle className="w-6 h-6 text-[#E11D74] shrink-0" />
                    ) : (
                      <Clock className="w-6 h-6 text-[#F59E0B] shrink-0" />
                    )}
                    <div className="flex-1">
                      <div className="text-xs font-mono uppercase text-[#F59E0B]">
                        {ticket.registration_status} · {ticket.payment_status}
                      </div>
                      <h3 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
                        COMPLETE PAYMENT TO UNLOCK PASS
                      </h3>
                    </div>
                  </div>

                  <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400">Delegate</div>
                      <div className="font-bold text-white">{ticket.full_name}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Category</div>
                      <div className="font-bold text-[#00AEEF]">{ticket.category_name}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Total (incl. 18% GST)</div>
                      <div className="font-mono font-bold text-[#CCFF00] tabular-nums">
                        ₹{ticket.locked_fee_inr.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    {ticket.payment_link_url &&
                      ticket.payment_link_url.startsWith('https://') && (
                        <a
                          href={ticket.payment_link_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                        >
                          OPEN RAZORPAY <ExternalLink className="w-4 h-4" />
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
                        <RefreshCw className="w-4 h-4" /> RETRY PAYMENT
                      </button>
                    )}
                  </div>
                </div>

                {ticket.is_test_payment && (
                  <div className="bg-[#15083B] border border-[#00AEEF]/40 rounded-lg p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-xl font-bold uppercase text-white">
                        SANDBOX WEBHOOK CHECKOUT
                      </h4>
                      <span className="text-xs font-mono text-[#CCFF00]">TEST MODE</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={processingPaymentAction}
                        onClick={() => handleTestWebhookCheckout('paid')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {processingPaymentAction
                          ? 'VERIFYING...'
                          : `CONFIRM PAYMENT (₹${ticket.locked_fee_inr.toLocaleString('en-IN')}) >>`}
                      </button>

                      <button
                        type="button"
                        disabled={processingPaymentAction}
                        onClick={() => handleTestWebhookCheckout('failed')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#3B0A26] hover:bg-[#520E35] text-white border border-[#E11D74] font-bold text-xs uppercase tracking-wider rounded transition-colors"
                      >
                        Simulate Failure
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* VIEW 3: CONFIRMED USER PORTAL TABS */}
          {ticket &&
            ticket.registration_status === 'CONFIRMED' &&
            ticket.payment_status === 'PAID' && (
              <>
                {/* TAB 1: UNIFIED BADGE + 4 SHARE/PDF OPTIONS + COMPANY GST INVOICE */}
                {portalTab === 'PASS' && (
                  <div className="max-w-2xl mx-auto space-y-6">
                    <div className="text-center">
                      <div className="text-xs font-mono font-bold uppercase tracking-widest text-[#00AEEF]">
                        OFFICIAL CONFIRMED DELEGATE BADGE · PASS ID: {ticket.registration_number}
                      </div>
                      <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white mt-1">
                        YOUR MIG BIZCON 2027 BADGE &gt;&gt;
                      </h3>
                    </div>

                    {/* Single Unified Official Badge Display */}
                    <div className="bg-[#0D0426] border-2 border-[#00AEEF]/50 rounded-xl p-4 sm:p-6 flex flex-col items-center justify-center shadow-2xl">
                      {generatingBadges || !unifiedBadgeUrl ? (
                        <div className="py-24 text-sm text-slate-300 flex items-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-[#00AEEF]" />
                          Generating official badge...
                        </div>
                      ) : (
                        <img
                          src={unifiedBadgeUrl}
                          alt={`${ticket.full_name} — MIG BIZCON 2027 Badge`}
                          className="w-full max-w-[460px] aspect-square object-contain rounded-lg shadow-2xl border border-white/15"
                        />
                      )}
                    </div>

                    {/* 4 Required Badge Options with Proper Webhooks & Hyperlinks */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 1. Share on WhatsApp */}
                      <a
                        href={whatsappShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('WHATSAPP', whatsappShareHref)}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#25D366] hover:bg-[#20bd5a] text-[#071A0E] font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <MessageCircle className="w-5 h-5 stroke-[2.5]" />
                        Share on WhatsApp
                      </a>

                      {/* 2. Share on LinkedIn */}
                      <a
                        href={linkedinShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('LINKEDIN', linkedinShareHref)}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#0A66C2] hover:bg-[#0958a8] text-white font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <Linkedin className="w-5 h-5" />
                        Share on LinkedIn
                      </a>

                      {/* 3. Download PDF */}
                      <button
                        type="button"
                        disabled={downloadingPdf || !unifiedBadgeUrl}
                        onClick={handleDownloadBadgePdf}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors cursor-pointer"
                      >
                        <Download className="w-5 h-5 stroke-[2.5]" />
                        {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
                      </button>

                      {/* 4. Share on Facebook */}
                      <a
                        href={facebookShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('FACEBOOK', facebookShareHref)}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#1877F2] hover:bg-[#1567d3] text-white font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <Facebook className="w-5 h-5" />
                        Share on Facebook
                      </a>
                    </div>

                    {/* Company GST Tax Invoice Download (When GSTIN is provided or for company billing) */}
                    {ticket.gstin && ticket.gstin.trim().length > 0 && (
                      <div className="bg-[#180A44] border-2 border-[#CCFF00]/60 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-[11px] font-mono font-bold uppercase text-[#CCFF00]">
                            COMPANY GST TAX INVOICE READY · GSTIN: {ticket.gstin}
                          </div>
                          <div className="text-sm font-bold text-white mt-0.5">
                            {ticket.company} — Official Tax Invoice with BIZCON &amp; MIG Logos
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={downloadingInvoice}
                          onClick={handleDownloadCompanyInvoice}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#d8ff33] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded-lg shrink-0 transition-colors cursor-pointer"
                        >
                          <FileText className="w-4 h-4 stroke-[2.5]" />
                          {downloadingInvoice
                            ? 'GENERATING INVOICE...'
                            : 'DOWNLOAD COMPANY INVOICE (PDF)'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: DYNAMIC CALENDAR & CONCURRENT SESSION PREFERENCES */}
                {portalTab === 'CALENDAR' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <div>
                        <div className="text-xs font-mono uppercase text-[#00AEEF]">
                          SELECT YOUR CONCURRENT WORKSHOPS &amp; MASTERCLASSES
                        </div>
                        <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                          {settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM'}
                        </h3>
                      </div>

                      <div className="inline-flex bg-[#180A44] border border-[#00AEEF]/35 p-1 rounded">
                        <button
                          type="button"
                          onClick={() => setCalendarDay('2027-01-08')}
                          className={`px-4 py-1.5 text-xs font-bold uppercase rounded transition-colors ${
                            calendarDay === '2027-01-08'
                              ? 'bg-[#00AEEF] text-[#0B0426]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Day 1 · 08 Jan
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarDay('2027-01-09')}
                          className={`px-4 py-1.5 text-xs font-bold uppercase rounded transition-colors ${
                            calendarDay === '2027-01-09'
                              ? 'bg-[#00AEEF] text-[#0B0426]'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          Day 2 · 09 Jan
                        </button>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {daySlots.map((slot) => {
                        const isConcurrent = slot.items.length > 1;
                        return (
                          <div
                            key={slot.slot_id}
                            className="bg-[#180A44] border border-white/15 rounded-lg p-4"
                          >
                            <div className="flex items-center justify-between mb-3">
                              <span className="font-mono text-xs font-bold text-[#CCFF00]">
                                <Calendar className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
                                {slot.time_label}
                              </span>
                              {isConcurrent && (
                                <span className="text-[11px] font-mono uppercase text-[#00AEEF]">
                                  {slot.items.length} Concurrent Tracks · Pick 1
                                </span>
                              )}
                            </div>

                            <div
                              className={`grid grid-cols-1 ${
                                isConcurrent ? 'md:grid-cols-2 lg:grid-cols-3' : ''
                              } gap-3`}
                            >
                              {slot.items.map((ses) => {
                                const isChosen = (ticket.selected_sessions || []).includes(ses.id);

                                return (
                                  <div
                                    key={ses.id}
                                    onClick={() => {
                                      if (!savingSessionPref) {
                                        handleToggleConcurrentSession(ses);
                                      }
                                    }}
                                    className={`cursor-pointer rounded p-3.5 border transition-all flex flex-col justify-between ${
                                      isChosen
                                        ? 'bg-[#231060] border-[#CCFF00]'
                                        : 'bg-[#120636] border-white/10 hover:border-[#00AEEF]/60'
                                    }`}
                                  >
                                    <div>
                                      <div className="flex items-center justify-between gap-2 mb-1">
                                        <span className="text-[10px] font-mono uppercase text-[#00AEEF] font-bold">
                                          {ses.track_name}
                                        </span>
                                        {isChosen && (
                                          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase font-bold text-[#CCFF00]">
                                            <Check className="w-3 h-3" /> Selected
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-sm font-bold text-white leading-snug">
                                        {ses.title}
                                      </div>
                                      {(ses.speaker || ses.venue_room) && (
                                        <div className="text-[11px] text-slate-400 mt-1">
                                          {[ses.speaker, ses.venue_room].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 3: SECURITY & MARKETING PREFERENCES */}
                {portalTab === 'SECURITY' && (
                  <div className="max-w-2xl mx-auto space-y-6">
                    {/* Marketing Channels */}
                    <div className="bg-[#180A44] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#00AEEF]">
                        <Mail className="w-4 h-4" /> MARKETING &amp; COMMUNICATION CHANNELS
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer">
                          <div>
                            <div className="text-xs font-bold text-white">E-Mail Updates</div>
                            <div className="text-[11px] text-slate-400">
                              Keynotes &amp; speaker briefs
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={marketingPrefs.email}
                            onChange={(e) =>
                              handleSaveSecurityAndMarketing(
                                ticket.consent_public_profile,
                                ticket.consent_public_photo,
                                { ...marketingPrefs, email: e.target.checked }
                              )
                            }
                            className="w-4 h-4 accent-[#00AEEF]"
                          />
                        </label>

                        <label className="flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer">
                          <div>
                            <div className="text-xs font-bold text-white">WhatsApp Alerts</div>
                            <div className="text-[11px] text-slate-400">
                              Instant schedule &amp; gate alerts
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={marketingPrefs.whatsapp}
                            onChange={(e) =>
                              handleSaveSecurityAndMarketing(
                                ticket.consent_public_profile,
                                ticket.consent_public_photo,
                                { ...marketingPrefs, whatsapp: e.target.checked }
                              )
                            }
                            className="w-4 h-4 accent-[#00AEEF]"
                          />
                        </label>

                        <label className="flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer">
                          <div>
                            <div className="text-xs font-bold text-white">SMS Notifications</div>
                            <div className="text-[11px] text-slate-400">
                              Urgent venue dispatches
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={marketingPrefs.sms}
                            onChange={(e) =>
                              handleSaveSecurityAndMarketing(
                                ticket.consent_public_profile,
                                ticket.consent_public_photo,
                                { ...marketingPrefs, sms: e.target.checked }
                              )
                            }
                            className="w-4 h-4 accent-[#00AEEF]"
                          />
                        </label>

                        <label className="flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer">
                          <div>
                            <div className="text-xs font-bold text-white">
                              Partner &amp; Expo Offers
                            </div>
                            <div className="text-[11px] text-slate-400">
                              MIG ecosystem showcases
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={marketingPrefs.partner_updates}
                            onChange={(e) =>
                              handleSaveSecurityAndMarketing(
                                ticket.consent_public_profile,
                                ticket.consent_public_photo,
                                { ...marketingPrefs, partner_updates: e.target.checked }
                              )
                            }
                            className="w-4 h-4 accent-[#00AEEF]"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Public Wall & Map Visibility */}
                    <div className="bg-[#180A44] border border-white/15 rounded-lg p-5 space-y-4">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#00AEEF]">
                        <Shield className="w-4 h-4" /> PUBLIC VISIBILITY &amp; PRIVACY
                      </div>

                      <label className="flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer">
                        <span className="text-xs font-bold text-white">
                          Display Name &amp; Company on Public Wall &amp; India Map
                        </span>
                        <input
                          type="checkbox"
                          checked={ticket.consent_public_profile}
                          onChange={(e) =>
                            handleSaveSecurityAndMarketing(
                              e.target.checked,
                              e.target.checked ? ticket.consent_public_photo : false,
                              marketingPrefs
                            )
                          }
                          className="w-4 h-4 accent-[#00AEEF]"
                        />
                      </label>

                      <label
                        className={`flex items-center justify-between bg-[#120636] p-3.5 rounded border border-white/10 cursor-pointer ${
                          !ticket.consent_public_profile ? 'opacity-50' : ''
                        }`}
                      >
                        <span className="text-xs font-bold text-white">
                          Display Photograph on Public Wall
                        </span>
                        <input
                          type="checkbox"
                          disabled={!ticket.consent_public_profile}
                          checked={ticket.consent_public_profile && ticket.consent_public_photo}
                          onChange={(e) =>
                            handleSaveSecurityAndMarketing(
                              ticket.consent_public_profile,
                              e.target.checked,
                              marketingPrefs
                            )
                          }
                          className="w-4 h-4 accent-[#00AEEF]"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </>
            )}
        </div>
      </div>
    </div>
  );
};
