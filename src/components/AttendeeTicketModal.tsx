import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  AttendeeTicketPayload,
  EventSettings,
  MarketingPreferences,
  ProgramSession,
  VmConfig,
} from '../types/bizcon';
import { VmApplicationForm } from './VmApplicationForm';
import { renderOfficialPassBadge } from '../utils/badgeCanvasRenderer';
import {
  badgeDataUrlToPdfBase64,
  downloadBadgeAsPdf,
  downloadCompanyGstInvoicePdf,
} from '../utils/pdfGenerator';
import { downloadExcelXlsx, parseSpreadsheetFile } from '../utils/xlsxExporter';
import {
  BizconLogoLockup,
  MigOfficialCrest,
} from './BrandGraphics';
import { notifyHelpWidgetError } from './HelpMeWidget';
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
  Users,
  Upload,
  Plus,
  Trash2,
  Building2,
  ArrowLeft,
} from 'lucide-react';

interface AttendeeTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  asPage?: boolean;
  initialToken: string | null;
  initialAuthMode?: 'LOOKUP' | 'OTP' | 'GROUP';
  settings: EventSettings;
  sessions: ProgramSession[];
  onDataUpdated: () => void;
  onSwitchToAdminLogin?: () => void;
  onUserAuthenticated?: (token: string, email: string, name: string) => void;
  onUserLogout?: () => void;
  onEditPendingRegistration?: (ticket: AttendeeTicketPayload) => void;
}

const DEFAULT_OTP_EMAIL = 'nladdad2003@gmail.com';

export const AttendeeTicketModal: React.FC<AttendeeTicketModalProps> = ({
  isOpen,
  onClose,
  asPage = false,
  initialToken,
  initialAuthMode,
  settings,
  sessions: propSessions,
  onDataUpdated,
  onSwitchToAdminLogin,
  onUserAuthenticated,
  onUserLogout,
  onEditPendingRegistration,
}) => {
  const [token, setToken] = useState<string>(initialToken || '');
  const [ticket, setTicket] = useState<AttendeeTicketPayload | null>(null);
  const [sessions, setSessions] = useState<ProgramSession[]>(propSessions || []);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [statusBanner, setStatusBanner] = useState<string>('');
  const bodyRef = useRef<HTMLDivElement>(null);
  const passEmailTriggeredRef = useRef<Set<string>>(new Set());

  // Portal section tabs: PASS | DETAILS | ACCOMMODATION | EXPO | VM | CALENDAR | SECURITY
  const [portalTab, setPortalTab] = useState<
    'PASS' | 'DETAILS' | 'ACCOMMODATION' | 'EXPO' | 'VM' | 'CALENDAR' | 'SECURITY'
  >('PASS');
  const [requestingExpo, setRequestingExpo] = useState<boolean>(false);
  const [vmConfig, setVmConfig] = useState<VmConfig | null>(null);
  const [calendarDay, setCalendarDay] = useState<string>('2027-01-08');

  // Post-payment GST Prompt & My Details State
  const [gstPromptMode, setGstPromptMode] = useState<'ASK' | 'ENTER_NOW'>('ASK');
  const [savingDetails, setSavingDetails] = useState<boolean>(false);
  const [detailFirstName, setDetailFirstName] = useState<string>('');
  const [detailMiddleName, setDetailMiddleName] = useState<string>('');
  const [detailLastName, setDetailLastName] = useState<string>('');
  const [detailEmail, setDetailEmail] = useState<string>('');
  const [detailPhoto, setDetailPhoto] = useState<string>('');
  const [detailGstin, setDetailGstin] = useState<string>('');
  const [detailCompanyLegalName, setDetailCompanyLegalName] = useState<string>('');
  const [detailBillingAddress, setDetailBillingAddress] = useState<string>('');

  // Sign-In State: Email + Registration ID / Mobile (primary), Email OTP, or Group Booking
  const [authMode, setAuthMode] = useState<'LOOKUP' | 'OTP' | 'GROUP'>(
    initialAuthMode || 'LOOKUP'
  );
  const [otpEmail, setOtpEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [otpSent, setOtpSent] = useState<boolean>(false);
  const [sendingOtp, setSendingOtp] = useState<boolean>(false);

  // Group Booking Portal State
  const [groupUsername, setGroupUsername] = useState<string>('');
  const [groupPassword, setGroupPassword] = useState<string>('');
  const [groupSession, setGroupSession] = useState<any>(null);
  const [groupMembers, setGroupMembers] = useState<any[]>([]);
  const [groupRemainingSeats, setGroupRemainingSeats] = useState<number>(0);
  const [groupInputMode, setGroupInputMode] = useState<'MANUAL' | 'EXCEL'>('MANUAL');
  const [groupStep, setGroupStep] = useState<1 | 2>(1);
  const [groupDraftRows, setGroupDraftRows] = useState<
    {
      first_name: string;
      middle_name: string;
      last_name: string;
      phone: string;
      email: string;
      company: string;
      designation: string;
    }[]
  >([
    {
      first_name: '',
      middle_name: '',
      last_name: '',
      phone: '',
      email: '',
      company: '',
      designation: '',
    },
  ]);
  const [groupSubmitting, setGroupSubmitting] = useState<boolean>(false);

  // Individual Stay Add-On Checkout State (for group delegates or NONE stay)
  const [selectedAddOnStay, setSelectedAddOnStay] = useState<string>('');
  const [payingAddOnStay, setPayingAddOnStay] = useState<boolean>(false);

  // Primary Lookup State (Email + Registration Number or Mobile Phone)
  const [lookupEmail, setLookupEmail] = useState<string>('');
  const [lookupPhoneOrId, setLookupPhoneOrId] = useState<string>('');

  // Unified Official Badge Canvas
  const badgeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [unifiedBadgeUrl, setUnifiedBadgeUrl] = useState<string>('');
  const [generatingBadges, setGeneratingBadges] = useState<boolean>(false);
  const [shareableBadgeUrl, setShareableBadgeUrl] = useState<string>('');
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState<boolean>(false);

  // Payment & preference saving state
  const [processingPaymentAction, setProcessingPaymentAction] = useState<boolean>(false);
  const [savingSessionPref, setSavingSessionPref] = useState<boolean>(false);

  useEffect(() => {
    setSessions(propSessions || []);
  }, [propSessions]);

  useEffect(() => {
    if (portalTab === 'VM' && !vmConfig) {
      fetch('/api/public/vm-config')
        .then((r) => r.json())
        .then((d) => {
          if (d.config) setVmConfig(d.config);
        })
        .catch(() => {});
    }
  }, [portalTab, vmConfig]);

  useEffect(() => {
    if (isOpen && initialAuthMode) {
      setAuthMode(initialAuthMode);
    }
  }, [isOpen, initialAuthMode]);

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

        // Render the single unified pass/badge (with QR for PDF & pass view, and without QR for image download)
        const withQrDataUrl = await renderOfficialPassBadge(
          canvas,
          delegateData,
          {
            includeQr: true,
            migLogoUrl: settings.mig_logo_url,
          }
        );

        const noQrDataUrl = await renderOfficialPassBadge(
          canvas,
          delegateData,
          {
            includeQr: false,
            migLogoUrl: settings.mig_logo_url,
          }
        );

        setUnifiedBadgeUrl(withQrDataUrl);
        setShareableBadgeUrl(noQrDataUrl);

        await fetch(
          `/api/tickets/${encodeURIComponent(currentTicket.opaque_qr_token)}/save-badges`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              square_image_data: noQrDataUrl,
              portrait_image_data: withQrDataUrl,
              template_version: 5,
            }),
          }
        );

        if (
          !currentTicket.pass_email_sent &&
          !passEmailTriggeredRef.current.has(currentTicket.opaque_qr_token)
        ) {
          passEmailTriggeredRef.current.add(currentTicket.opaque_qr_token);
          try {
            const pdfBase64 = await badgeDataUrlToPdfBase64(withQrDataUrl);
            await fetch(
              `/api/tickets/${encodeURIComponent(currentTicket.opaque_qr_token)}/send-pass-email`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pdfBase64 }),
              }
            );
          } catch {
            // Non-blocking: pass email dispatch will retry on next portal load if not marked sent
          }
        }
      } finally {
        setGeneratingBadges(false);
      }
    },
    [settings]
  );

  useEffect(() => {
    if (!asPage) return;
    const onPop = () => {
      const path = window.location.pathname.toLowerCase();
      if (path.startsWith('/group-portal')) {
        setAuthMode('GROUP');
        if (path.includes('/confirm')) {
          setGroupStep(2);
        } else {
          setGroupStep(1);
        }
      } else if (path.startsWith('/mypass')) {
        if (path.includes('/otp')) {
          setAuthMode('OTP');
        } else {
          setAuthMode('LOOKUP');
        }
        if (path.includes('/details')) setPortalTab('DETAILS');
        else if (path.includes('/accommodation')) setPortalTab('ACCOMMODATION');
        else if (path.includes('/expo')) setPortalTab('EXPO');
        else if (path.includes('/vm')) setPortalTab('VM');
        else if (path.includes('/workshops')) setPortalTab('CALENDAR');
        else if (path.includes('/security')) setPortalTab('SECURITY');
        else if (path.includes('/pass')) setPortalTab('PASS');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [asPage]);

  const navigatePortalTab = useCallback(
    (tab: 'PASS' | 'DETAILS' | 'ACCOMMODATION' | 'EXPO' | 'VM' | 'CALENDAR' | 'SECURITY') => {
      setPortalTab(tab);
      if (asPage && typeof window !== 'undefined') {
        const slugMap: Record<typeof tab, string> = {
          PASS: 'pass',
          DETAILS: 'details',
          ACCOMMODATION: 'accommodation',
          EXPO: 'expo',
          VM: 'vm',
          CALENDAR: 'workshops',
          SECURITY: 'security',
        };
        const qs = token ? `?ticket=${encodeURIComponent(token)}` : window.location.search;
        const target = `/mypass/${slugMap[tab]}${qs}`;
        if (`${window.location.pathname}${window.location.search}` !== target) {
          window.history.pushState({}, '', target);
        }
      }
    },
    [asPage, token]
  );

  useEffect(() => {
    if (!isOpen) return;
    requestAnimationFrame(() => {
      if (asPage) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }, [isOpen, asPage, portalTab, ticket?.opaque_qr_token]);

  useEffect(() => {
    if (!isOpen || !error) return;
    notifyHelpWidgetError(error);
  }, [isOpen, error]);

  useEffect(() => {
    if (
      ticket &&
      ticket.registration_status === 'CONFIRMED' &&
      ticket.payment_status === 'PAID'
    ) {
      generateUnifiedBadge(ticket);
    }
    if (ticket) {
      setDetailFirstName(ticket.first_name || '');
      setDetailMiddleName(ticket.middle_name || '');
      setDetailLastName(ticket.last_name || '');
      setDetailEmail(ticket.email || '');
      setDetailPhoto(ticket.profile_image_data || '');
      setDetailGstin(ticket.gstin || '');
      setDetailCompanyLegalName(ticket.company_legal_name || ticket.company || '');
      setDetailBillingAddress(ticket.billing_address || '');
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
    setSendingOtp(true);
    try {
      const res = await fetch('/api/user-auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to send OTP.');
      } else {
        setOtpSent(true);
        setStatusBanner(data.message || `A 6-digit OTP has been sent to ${otpEmail.trim()}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to send OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusBanner('');
    setLoading(true);
    try {
      const res = await fetch('/api/user-auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: otpEmail.trim(),
          otp: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid or expired OTP.');
      } else {
        setToken(data.opaqueQrToken);
        onUserAuthenticated?.(
          data.opaqueQrToken,
          data.user?.email || otpEmail.trim(),
          data.user?.fullName || 'Delegate'
        );
        onDataUpdated();
      }
    } catch (err: any) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGroupPortalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusBanner('');
    setGroupSubmitting(true);
    try {
      const res = await fetch('/api/group-portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: groupUsername.trim(),
          password: groupPassword.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid Group Booking credentials.');
      } else {
        setGroupSession(data.group);
        setGroupMembers(data.members || []);
        setGroupRemainingSeats(data.remainingSeats ?? 0);
        setGroupStep(1);
      }
    } catch {
      setError('Network error signing into Group Booking portal.');
    } finally {
      setGroupSubmitting(false);
    }
  };

  const handleGroupExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const rows = await parseSpreadsheetFile(file);
      const parsed = rows
        .map((r) => ({
          first_name: String(r['First Name'] || r['first_name'] || '').trim(),
          middle_name: String(r['Middle Name'] || r['middle_name'] || '').trim(),
          last_name: String(r['Last Name'] || r['last_name'] || '').trim(),
          phone: (() => {
            const d = String(r['Phone'] || r['Phone Number'] || r['Mobile'] || r['phone'] || '').replace(/\D/g, '');
            return d.length >= 10 ? d.slice(-10) : d;
          })(),
          email: String(r['Email'] || r['Email ID'] || r['email'] || '').trim(),
          company: String(r['Company'] || r['Company Name'] || r['company'] || '').trim(),
          designation: String(r['Designation'] || r['designation'] || '').trim(),
        }))
        .filter((r) => r.first_name || r.email || r.phone);

      if (parsed.length === 0) {
        setError('No valid delegate rows found in the uploaded spreadsheet.');
      } else {
        setGroupDraftRows(parsed);
        setStatusBanner(`Loaded ${parsed.length} delegate row(s) from ${file.name}. Review and continue.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to read spreadsheet.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmGroupDelegates = async () => {
    setError('');
    setStatusBanner('');
    setGroupSubmitting(true);
    try {
      const res = await fetch('/api/group-portal/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: groupUsername.trim(),
          password: groupPassword.trim(),
          members: groupDraftRows,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to register group delegates.');
        setGroupStep(1);
      } else {
        setGroupMembers(data.members || []);
        setGroupRemainingSeats(data.remainingSeats ?? 0);
        setGroupDraftRows([
          {
            first_name: '',
            middle_name: '',
            last_name: '',
            phone: '',
            email: '',
            company: '',
            designation: '',
          },
        ]);
        setGroupStep(1);
        setStatusBanner(
          `Successfully registered ${data.addedCount} delegate(s)! Confirmation emails with My Pass instructions have been sent.`
        );
        onDataUpdated();
      }
    } catch {
      setError('Network error registering delegates.');
    } finally {
      setGroupSubmitting(false);
    }
  };

  const handleBookStayAddOn = async () => {
    if (!ticket || !selectedAddOnStay) return;
    setError('');
    setStatusBanner('');
    setPayingAddOnStay(true);
    try {
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/stay-checkout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stayOption: selectedAddOnStay }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to book stay option.');
        return;
      }
      if (data.testConfirmed) {
        setStatusBanner('Stay option confirmed and added to your pass & GST invoice!');
        await fetchTicket(ticket.opaque_qr_token);
        onDataUpdated();
        return;
      }
      if (data.ccavenue?.actionUrl) {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = data.ccavenue.actionUrl;
        const encInput = document.createElement('input');
        encInput.type = 'hidden';
        encInput.name = 'encRequest';
        encInput.value = data.ccavenue.encRequest;
        const accInput = document.createElement('input');
        accInput.type = 'hidden';
        accInput.name = 'access_code';
        accInput.value = data.ccavenue.accessCode;
        form.appendChild(encInput);
        form.appendChild(accInput);
        document.body.appendChild(form);
        form.submit();
      } else {
        setError('Unable to initiate CCAvenue checkout for stay. Please try again.');
      }
    } catch {
      setError('Network error while booking stay.');
    } finally {
      setPayingAddOnStay(false);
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
      const filename = `MIG_BIZCON_2027_${ticket.registration_number || 'Pass'}_Pass.pdf`;
      await downloadBadgeAsPdf(unifiedBadgeUrl, filename);
      await dispatchShareWebhook('PDF_DOWNLOAD', window.location.origin);
      setStatusBanner('Official Pass PDF (with QR) downloaded.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadBadgeImage = async () => {
    if (!ticket || !shareableBadgeUrl) return;
    const link = document.createElement('a');
    link.href = shareableBadgeUrl;
    link.download = `MIG_BIZCON_2027_${ticket.registration_number || 'Pass'}_Badge.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    await dispatchShareWebhook('IMAGE_DOWNLOAD', window.location.origin);
    setStatusBanner('Shareable Badge Image (without QR) downloaded.');
  };

  const handleDownloadCompanyInvoice = async () => {
    if (!ticket) return;
    setDownloadingInvoice(true);
    try {
      await downloadCompanyGstInvoicePdf(ticket, settings);
      await fetch(`/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/mark-gst-downloaded`, {
        method: 'POST',
      });
      await dispatchShareWebhook('GST_INVOICE_PDF', window.location.origin);
      await fetchTicket(ticket.opaque_qr_token);
      setStatusBanner('Company GST Tax Invoice PDF downloaded. GST details are now locked.');
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const handleSaveMyDetails = async (opts?: { downloadGstNow?: boolean }) => {
    if (!ticket) return;
    setError('');
    setStatusBanner('');
    setSavingDetails(true);
    try {
      const payload: Record<string, any> = {
        first_name: detailFirstName.trim(),
        middle_name: detailMiddleName.trim(),
        last_name: detailLastName.trim(),
        email: detailEmail.trim(),
        profile_image_data: detailPhoto,
      };
      if (!ticket.gst_invoice_downloaded) {
        payload.gstin = detailGstin.trim().toUpperCase();
        payload.company_legal_name = detailCompanyLegalName.trim();
        payload.billing_address = detailBillingAddress.trim();
        payload.wants_gst_invoice = Boolean(detailGstin.trim());
        payload.gst_prompt_answered = true;
      }
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/my-details`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update details.');
        return;
      }

      if (opts?.downloadGstNow) {
        const updatedTicket: AttendeeTicketPayload = {
          ...ticket,
          first_name: detailFirstName.trim(),
          middle_name: detailMiddleName.trim(),
          last_name: detailLastName.trim(),
          full_name: [detailFirstName.trim(), detailMiddleName.trim(), detailLastName.trim()]
            .filter(Boolean)
            .join(' ') || ticket.full_name,
          email: detailEmail.trim(),
          gstin: detailGstin.trim().toUpperCase(),
          company_legal_name: detailCompanyLegalName.trim(),
          billing_address: detailBillingAddress.trim(),
          gst_invoice_downloaded: true,
          gst_prompt_answered: true,
        };
        await downloadCompanyGstInvoicePdf(updatedTicket, settings);
        await fetch(
          `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/mark-gst-downloaded`,
          { method: 'POST' }
        );
        setStatusBanner('GST details saved and GST Receipt PDF downloaded.');
      } else {
        setStatusBanner('Your details have been updated.');
      }

      await fetchTicket(ticket.opaque_qr_token);
      onDataUpdated();
    } finally {
      setSavingDetails(false);
    }
  };

  const handleGstPromptChoice = async (choice: 'ENTER_LATER' | 'NO') => {
    if (!ticket) return;
    setSavingDetails(true);
    try {
      await fetch(`/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/my-details`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gst_prompt_answered: true,
          wants_gst_invoice: choice === 'ENTER_LATER',
        }),
      });
      await fetchTicket(ticket.opaque_qr_token);
      if (choice === 'ENTER_LATER') {
        setPortalTab('DETAILS');
      }
    } finally {
      setSavingDetails(false);
    }
  };

  const handleDetailPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setDetailPhoto(canvas.toDataURL('image/jpeg', 0.88));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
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
    <div
      className={
        asPage
          ? 'w-full min-h-[calc(100vh-5rem)] bizcon-scanlines py-6 sm:py-10 px-3 sm:px-6'
          : 'fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 overflow-y-auto'
      }
    >
      <canvas ref={badgeCanvasRef} className="hidden" />

      <div
        className={
          asPage
            ? 'relative w-full max-w-5xl mx-auto bg-[#130738] border-2 border-[#00AEEF] rounded-xl shadow-2xl overflow-hidden'
            : 'relative w-full max-w-4xl bg-[#130738] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto'
        }
      >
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
                <div className="inline-flex flex-wrap sm:flex-nowrap items-center bg-[#130738] border border-[#00AEEF]/35 p-1 rounded gap-1 max-w-full overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('PASS')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'PASS'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    My Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('DETAILS')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'DETAILS'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    My Details
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('ACCOMMODATION')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'ACCOMMODATION'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    My Accommodation
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('EXPO')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'EXPO'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Business Expo
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('VM')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'VM'
                        ? 'bg-[#CCFF00] text-[#0B0426]'
                        : 'text-[#CCFF00] hover:text-white'
                    }`}
                  >
                    Apply for V&amp;M
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('CALENDAR')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'CALENDAR'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Workshops
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePortalTab('SECURITY')}
                    className={`px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-bold uppercase rounded transition-colors whitespace-nowrap cursor-pointer ${
                      portalTab === 'SECURITY'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Security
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

            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} className="hidden sm:block" />

            {asPage ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold uppercase text-[#00AEEF] hover:text-white bg-white/5 rounded cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Site
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-slate-300 hover:text-white rounded bg-white/5"
                aria-label="Close portal"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div
          ref={bodyRef}
          className={
            asPage
              ? 'p-4 pb-16 sm:p-8'
              : 'p-4 pb-16 sm:p-8 sm:pb-8 max-h-[82vh] sm:max-h-[84vh] overflow-y-auto overscroll-contain'
          }
        >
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

          {/* VIEW 1: LOGIN PAGE (DELEGATE PASS, SITE ADMIN, OR GROUP BOOKING) */}
          {!token && !loading && (
            <div className={`${authMode === 'GROUP' && groupSession ? 'max-w-4xl' : 'max-w-md'} mx-auto py-4 space-y-5`}>
              {/* 3-Tab Switcher: Delegate Pass | Site Admin | Group Booking */}
              <div className="grid grid-cols-3 bg-[#190A47] border border-[#00AEEF]/35 p-1 rounded gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStatusBanner('');
                    if (authMode === 'GROUP') {
                      setAuthMode('LOOKUP');
                      if (asPage) window.history.pushState({}, '', '/mypass');
                    }
                  }}
                  className={`py-2 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider rounded cursor-pointer ${
                    authMode !== 'GROUP'
                      ? 'bg-[#00AEEF] text-[#0B0426]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Delegate Pass
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchToAdminLogin?.();
                  }}
                  className="py-2 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider rounded text-slate-300 hover:text-white cursor-pointer"
                >
                  Site Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStatusBanner('');
                    setAuthMode('GROUP');
                    if (asPage) window.history.pushState({}, '', '/group-portal');
                  }}
                  className={`py-2 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider rounded cursor-pointer ${
                    authMode === 'GROUP'
                      ? 'bg-[#00AEEF] text-[#0B0426]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Group Booking
                </button>
              </div>

              {authMode === 'GROUP' ? (
                !groupSession ? (
                  <div className="space-y-4">
                    <div className="text-center">
                      <Users className="w-10 h-10 text-[#00AEEF] mx-auto mb-2" />
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                        GROUP BOOKING PORTAL
                      </h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Enter the Group Login ID &amp; Password emailed to you after payment
                      </p>
                    </div>
                    <form onSubmit={handleGroupPortalLogin} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                          Group Login ID
                        </label>
                        <input
                          type="text"
                          required
                          value={groupUsername}
                          onChange={(e) => setGroupUsername(e.target.value)}
                          placeholder="MIGGRP-1001"
                          className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#00AEEF]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                          Password
                        </label>
                        <input
                          type="password"
                          required
                          value={groupPassword}
                          onChange={(e) => setGroupPassword(e.target.value)}
                          placeholder="Enter portal password"
                          className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-[#00AEEF]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={groupSubmitting}
                        className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors cursor-pointer"
                      >
                        {groupSubmitting ? 'SIGNING IN...' : 'OPEN GROUP PORTAL >>'}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="bg-[#1C0B50] border border-[#00AEEF]/40 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                          {groupSession.portal_username} · GROUP BOOKING PORTAL
                        </div>
                        <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-white">
                          {groupSession.group_name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="bg-[#120636] border border-[#CCFF00]/40 rounded px-3 py-1.5 text-right font-mono">
                          <div className="text-[10px] text-slate-400 uppercase">Registered</div>
                          <div className="text-sm font-bold text-[#CCFF00]">
                            {groupMembers.length} / {groupSession.member_count} ({groupRemainingSeats} left)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGroupSession(null);
                            setGroupMembers([]);
                          }}
                          className="px-3 py-2 bg-white/5 hover:bg-white/10 text-xs text-slate-200 rounded cursor-pointer"
                        >
                          Sign Out
                        </button>
                      </div>
                    </div>

                    {groupRemainingSeats > 0 && (
                      <div className="bg-[#170942] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2 text-xs font-mono uppercase">
                            <span
                              className={`px-2.5 py-1 rounded font-bold ${
                                groupStep === 1 ? 'bg-[#00AEEF] text-[#0B0426]' : 'bg-[#1D0D52] text-[#CCFF00]'
                              }`}
                            >
                              1. Enter Delegates
                            </span>
                            <span className="text-slate-500">&rarr;</span>
                            <span
                              className={`px-2.5 py-1 rounded font-bold ${
                                groupStep === 2 ? 'bg-[#00AEEF] text-[#0B0426]' : 'bg-[#120636] text-slate-400'
                              }`}
                            >
                              2. Confirm Registration
                            </span>
                          </div>

                          {groupStep === 1 && (
                            <div className="flex gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => setGroupInputMode('MANUAL')}
                                className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                                  groupInputMode === 'MANUAL'
                                    ? 'bg-[#00AEEF] text-[#0B0426]'
                                    : 'bg-[#120636] text-slate-300 border border-white/15'
                                }`}
                              >
                                Line by Line
                              </button>
                              <button
                                type="button"
                                onClick={() => setGroupInputMode('EXCEL')}
                                className={`px-3 py-1.5 rounded font-bold cursor-pointer ${
                                  groupInputMode === 'EXCEL'
                                    ? 'bg-[#00AEEF] text-[#0B0426]'
                                    : 'bg-[#120636] text-slate-300 border border-white/15'
                                }`}
                              >
                                Upload Excel
                              </button>
                            </div>
                          )}
                        </div>

                        {groupStep === 1 ? (
                          <>
                            {groupInputMode === 'EXCEL' && (
                              <div className="bg-[#120636] border border-dashed border-[#00AEEF]/50 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="font-bold text-white">
                                    Upload Excel (.xlsx / .csv) with delegate details
                                  </div>
                                  <div className="text-slate-400">
                                    Columns: First Name | Middle Name | Last Name | Phone | Email | Company | Designation
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadExcelXlsx(
                                        [
                                          {
                                            'First Name': 'Aarav',
                                            'Middle Name': '',
                                            'Last Name': 'Sharma',
                                            Phone: '9822011122',
                                            Email: 'aarav@company.com',
                                            Company: groupSession.group_name,
                                            Designation: 'Director',
                                          },
                                        ],
                                        'Group_Delegates_Format.xlsx',
                                        'Delegates'
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1D0D52] border border-[#00AEEF]/40 text-[#00AEEF] font-bold rounded cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" /> Download Format
                                  </button>
                                  <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#00AEEF] text-[#0B0426] font-extrabold rounded cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" /> Choose File
                                    <input
                                      type="file"
                                      accept=".xlsx,.csv"
                                      onChange={handleGroupExcelUpload}
                                      className="hidden"
                                    />
                                  </label>
                                </div>
                              </div>
                            )}

                            <div className="space-y-3">
                              {groupDraftRows.map((row, idx) => (
                                <div
                                  key={idx}
                                  className="bg-[#120636] border border-white/15 rounded p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs"
                                >
                                  <input
                                    type="text"
                                    placeholder="First Name *"
                                    value={row.first_name}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, first_name: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Middle Name"
                                    value={row.middle_name}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, middle_name: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Last Name *"
                                    value={row.last_name}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, last_name: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <div className="flex items-stretch bg-[#190A47] border border-white/20 rounded overflow-hidden">
                                    <span className="px-2 py-2 bg-[#120636] border-r border-white/20 text-[#00AEEF] font-mono font-bold select-none flex items-center">
                                      +91
                                    </span>
                                    <input
                                      type="tel"
                                      inputMode="numeric"
                                      maxLength={10}
                                      placeholder="9822012345 *"
                                      value={row.phone}
                                      onChange={(e) => {
                                        const d = e.target.value.replace(/\D/g, '');
                                        const clean =
                                          d.length > 10 && d.startsWith('91')
                                            ? d.slice(2, 12)
                                            : d.length > 10 && d.startsWith('0')
                                            ? d.slice(1, 11)
                                            : d.slice(0, 10);
                                        setGroupDraftRows((prev) =>
                                          prev.map((r, i) => (i === idx ? { ...r, phone: clean } : r))
                                        );
                                      }}
                                      className="w-full bg-transparent px-2.5 py-2 text-white font-mono focus:outline-none"
                                    />
                                  </div>
                                  <input
                                    type="email"
                                    placeholder="Email ID *"
                                    value={row.email}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, email: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Company Name *"
                                    value={row.company}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, company: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Designation *"
                                    value={row.designation}
                                    onChange={(e) =>
                                      setGroupDraftRows((prev) =>
                                        prev.map((r, i) => (i === idx ? { ...r, designation: e.target.value } : r))
                                      )
                                    }
                                    className="bg-[#190A47] border border-white/20 rounded px-2.5 py-2 text-white"
                                  />
                                  <div className="flex items-center justify-end">
                                    {groupDraftRows.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setGroupDraftRows((prev) => prev.filter((_, i) => i !== idx))
                                        }
                                        className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" /> Remove
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <button
                                type="button"
                                disabled={groupDraftRows.length >= groupRemainingSeats}
                                onClick={() =>
                                  setGroupDraftRows((prev) => [
                                    ...prev,
                                    {
                                      first_name: '',
                                      middle_name: '',
                                      last_name: '',
                                      phone: '',
                                      email: '',
                                      company: '',
                                      designation: '',
                                    },
                                  ])
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#190A47] border border-[#00AEEF]/40 text-[#00AEEF] text-xs font-bold rounded disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" /> Add Another Delegate
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setError('');
                                  const invalid = groupDraftRows.some(
                                    (r) =>
                                      !r.first_name.trim() ||
                                      !r.last_name.trim() ||
                                      !r.phone.trim() ||
                                      !r.email.trim() ||
                                      !r.company.trim() ||
                                      !r.designation.trim()
                                  );
                                  if (invalid) {
                                    setError(
                                      'Please complete First Name, Last Name, Phone, Email, Company, and Designation for all rows.'
                                    );
                                    return;
                                  }
                                  if (groupDraftRows.length > groupRemainingSeats) {
                                    setError(`Only ${groupRemainingSeats} seat(s) remaining in this group booking.`);
                                    return;
                                  }
                                  setGroupStep(2);
                                  if (asPage) {
                                    window.history.pushState({}, '', '/group-portal/confirm');
                                  }
                                }}
                                className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                              >
                                NEXT: REVIEW &amp; CONFIRM ({groupDraftRows.length}) &gt;&gt;
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-4">
                            <div className="text-xs text-slate-300">
                              Confirming <strong className="text-white">{groupDraftRows.length}</strong> delegate(s). Each delegate will be registered with an initials badge and receive their pass &amp; GST invoice instructions via email.
                            </div>
                            <div className="overflow-x-auto border border-white/10 rounded">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-[#120636] text-slate-300 font-mono uppercase">
                                  <tr>
                                    <th className="py-2 px-3">Name</th>
                                    <th className="py-2 px-3">Phone</th>
                                    <th className="py-2 px-3">Email</th>
                                    <th className="py-2 px-3">Company &amp; Designation</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/10">
                                  {groupDraftRows.map((r, i) => (
                                    <tr key={i}>
                                      <td className="py-2 px-3 text-white font-bold">
                                        {[r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ')}
                                      </td>
                                      <td className="py-2 px-3 font-mono text-slate-300">{r.phone}</td>
                                      <td className="py-2 px-3 text-slate-300">{r.email}</td>
                                      <td className="py-2 px-3 text-slate-300">
                                        {r.company} · {r.designation}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setGroupStep(1);
                                  if (asPage) {
                                    window.history.pushState({}, '', '/group-portal/members');
                                  }
                                }}
                                className="px-4 py-2 bg-white/10 text-white text-xs font-bold rounded cursor-pointer"
                              >
                                Back to Edit
                              </button>
                              <button
                                type="button"
                                disabled={groupSubmitting}
                                onClick={handleConfirmGroupDelegates}
                                className="px-6 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                              >
                                {groupSubmitting ? 'REGISTERING...' : 'CONFIRM & REGISTER DELEGATES >>'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Registered Group Delegates Table */}
                    <div className="bg-[#170942] border border-white/15 rounded-lg overflow-x-auto">
                      <div className="px-4 py-3 border-b border-white/10 text-xs font-mono uppercase text-[#00AEEF]">
                        Registered Group Delegates ({groupMembers.length} / {groupSession.member_count})
                      </div>
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#120636] text-slate-400 font-mono uppercase">
                          <tr>
                            <th className="py-2.5 px-3">Pass ID</th>
                            <th className="py-2.5 px-3">Name</th>
                            <th className="py-2.5 px-3">Phone &amp; Email</th>
                            <th className="py-2.5 px-3">Company &amp; Designation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10">
                          {groupMembers.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-6 text-center text-slate-400">
                                No delegates added yet.
                              </td>
                            </tr>
                          ) : (
                            groupMembers.map((m) => (
                              <tr key={m.id}>
                                <td className="py-2.5 px-3 font-mono font-bold text-[#CCFF00]">
                                  {m.registration_number}
                                </td>
                                <td className="py-2.5 px-3 font-bold text-white">{m.full_name}</td>
                                <td className="py-2.5 px-3 text-slate-300 font-mono">
                                  {m.phone} · {m.email}
                                </td>
                                <td className="py-2.5 px-3 text-slate-300">
                                  {m.company} · {m.designation}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              ) : (
                <>
                  <div className="text-center">
                    <Mail className="w-10 h-10 text-[#00AEEF] mx-auto mb-2" />
                    <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                      MY PASS · DELEGATE SIGN IN
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      {authMode === 'LOOKUP'
                        ? 'Enter your registered email and Registration Number (or Mobile Phone) to view your pass'
                        : 'Sign in with a 6-digit One-Time Passcode sent to your registered email'}
                    </p>
                  </div>

                  {authMode === 'LOOKUP' ? (
                    <form onSubmit={handleLookupSubmit} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                          Registered Email Address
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
                          Registration Number or Mobile Phone
                        </label>
                        <input
                          type="text"
                          required
                          value={lookupPhoneOrId}
                          onChange={(e) => setLookupPhoneOrId(e.target.value)}
                          placeholder="MIG27-1001 or 9822012345"
                          className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                        OPEN MY PASS &gt;&gt;
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                          Registered Email Address
                        </label>
                        <input
                          type="email"
                          required
                          value={otpEmail}
                          onChange={(e) => {
                            setOtpEmail(e.target.value);
                            if (otpSent) {
                              setOtpSent(false);
                              setOtpCode('');
                            }
                          }}
                          placeholder="name@company.com"
                          className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                        />
                      </div>

                      {otpSent && (
                        <div>
                          <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                            6-Digit Email OTP
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="Enter 6-digit OTP"
                            className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white font-mono tracking-widest focus:outline-none focus:border-[#00AEEF]"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={sendingOtp}
                        className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Mail className="w-4 h-4" />
                        {otpSent
                          ? 'VERIFY OTP & OPEN PASS >>'
                          : sendingOtp
                          ? 'SENDING OTP...'
                          : 'SEND OTP TO EMAIL >>'}
                      </button>
                    </form>
                  )}

                  <div className="pt-2 border-t border-white/10 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setStatusBanner('');
                        setAuthMode(authMode === 'LOOKUP' ? 'OTP' : 'LOOKUP');
                      }}
                      className="text-xs text-[#00AEEF] hover:underline cursor-pointer"
                    >
                      {authMode === 'LOOKUP'
                        ? 'Forgot Registration Number? Sign in with Email OTP'
                        : 'Sign in with Email + Registration Number / Mobile'}
                    </button>
                  </div>
                </>
              )}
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
                    {ticket.ccavenue_checkout?.isConfigured ? (
                      <form
                        method="post"
                        action={ticket.ccavenue_checkout.actionUrl}
                        className="inline-block"
                      >
                        <input
                          type="hidden"
                          name="encRequest"
                          value={ticket.ccavenue_checkout.encRequest}
                        />
                        <input
                          type="hidden"
                          name="access_code"
                          value={ticket.ccavenue_checkout.accessCode}
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                        >
                          PAY VIA CCAVENUE &gt;&gt;
                        </button>
                      </form>
                    ) : (
                      ticket.payment_link_url && (
                        <a
                          href={ticket.payment_link_url}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                        >
                          PAY VIA CCAVENUE (INTEGRATED CHECKOUT) &gt;&gt;
                        </a>
                      )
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
                        <RefreshCw className="w-4 h-4" /> RETRY CCAVENUE PAYMENT
                      </button>
                    )}

                    {onEditPendingRegistration && (
                      <button
                        type="button"
                        onClick={() => onEditPendingRegistration(ticket)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1D0D52] hover:bg-[#291370] border border-[#CCFF00]/60 text-[#CCFF00] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                      >
                        EDIT DETAILS &amp; RE-OPEN FORM &gt;&gt;
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

          {/* VIEW 3: CONFIRMED USER PORTAL TABS */}
          {ticket &&
            ticket.registration_status === 'CONFIRMED' &&
            ticket.payment_status === 'PAID' && (
              <>
                {/* POST-PAYMENT GST PROMPT (Enter Now | Enter Later | No) */}
                {!ticket.gst_prompt_answered && (
                  <div className="mb-6 bg-[#1B0A4C] border-2 border-[#CCFF00] rounded-xl p-5 space-y-4 shadow-xl">
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-[#CCFF00]">
                        PAYMENT CONFIRMED · GST INVOICE PREFERENCE
                      </div>
                      <h4 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
                        Do you wish to input your GST details and get a GST invoice?
                      </h4>
                      <p className="text-xs text-slate-300 mt-1">
                        Add your company GST details now to generate and download your official GST Tax Invoice immediately, or enter them anytime via My Pass → My Details.
                      </p>
                    </div>

                    {gstPromptMode === 'ASK' ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setGstPromptMode('ENTER_NOW')}
                          className="px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer transition-colors"
                        >
                          Enter GST Details Now
                        </button>
                        <button
                          type="button"
                          disabled={savingDetails}
                          onClick={() => handleGstPromptChoice('ENTER_LATER')}
                          className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer transition-colors"
                        >
                          Enter Later
                        </button>
                        <button
                          type="button"
                          disabled={savingDetails}
                          onClick={() => handleGstPromptChoice('NO')}
                          className="px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-display font-bold text-base uppercase tracking-wider rounded cursor-pointer transition-colors"
                        >
                          No, Skip
                        </button>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (detailGstin.trim().length !== 15 || !detailCompanyLegalName.trim() || !detailBillingAddress.trim()) {
                            setError('Please enter a valid 15-character GSTIN, Company Legal Name, and Billing Address.');
                            return;
                          }
                          handleSaveMyDetails({ downloadGstNow: true });
                        }}
                        className="space-y-3 pt-2 border-t border-white/10 text-xs"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="block font-bold uppercase text-slate-300">
                                GSTIN *
                              </label>
                              <span
                                className={`font-mono text-[11px] ${
                                  detailGstin.trim().length === 15 ? 'text-[#22C55E]' : 'text-amber-300'
                                }`}
                              >
                                {detailGstin.trim().length}/15
                              </span>
                            </div>
                            <input
                              type="text"
                              required
                              maxLength={15}
                              value={detailGstin}
                              onChange={(e) => setDetailGstin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                              placeholder="e.g. 27AAAAA0000A1Z5"
                              className="w-full bg-[#120636] border border-white/20 focus:border-[#00AEEF] focus:outline-none rounded px-3 py-2 text-white font-mono uppercase"
                            />
                          </div>
                          <div>
                            <label className="block font-bold uppercase text-slate-300 mb-1">
                              Company Legal Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={detailCompanyLegalName}
                              onChange={(e) => setDetailCompanyLegalName(e.target.value)}
                              placeholder="Registered legal entity name"
                              className="w-full bg-[#120636] border border-white/20 focus:border-[#00AEEF] focus:outline-none rounded px-3 py-2 text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            Billing Address *
                          </label>
                          <textarea
                            required
                            rows={2}
                            value={detailBillingAddress}
                            onChange={(e) => setDetailBillingAddress(e.target.value)}
                            placeholder="Complete company billing address with city, state & PIN code"
                            className="w-full bg-[#120636] border border-white/20 focus:border-[#00AEEF] focus:outline-none rounded px-3 py-2 text-white"
                          />
                        </div>
                        <div className="bg-[#120636] border border-white/10 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                          <span>
                            Delegate: <strong className="text-white">{ticket.full_name}</strong> ({ticket.city}, {ticket.state})
                          </span>
                          <span className="font-mono text-[#CCFF00]">
                            Invoice Total: ₹{ticket.locked_fee_inr.toLocaleString('en-IN')} (incl. 18% GST)
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="submit"
                            disabled={savingDetails}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                            {savingDetails ? 'Generating...' : 'Submit & Download GST Receipt (PDF)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setGstPromptMode('ASK')}
                            className="px-4 py-2 text-slate-300 hover:text-white text-xs font-bold uppercase cursor-pointer"
                          >
                            Back
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* TAB 1: UNIFIED BADGE + DOWNLOAD & SHARE OPTIONS */}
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

                    {/* Download Options: Image (No QR) & PDF (With QR) + Social Share */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={!shareableBadgeUrl}
                        onClick={handleDownloadBadgeImage}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors cursor-pointer"
                      >
                        <Download className="w-5 h-5 stroke-[2.5]" />
                        Download Image (No QR)
                      </button>

                      <button
                        type="button"
                        disabled={downloadingPdf || !unifiedBadgeUrl}
                        onClick={handleDownloadBadgePdf}
                        className="flex items-center justify-center gap-2.5 px-5 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-lg shadow-md transition-colors cursor-pointer"
                      >
                        <FileText className="w-5 h-5 stroke-[2.5]" />
                        {downloadingPdf ? 'Generating PDF...' : 'Download Pass PDF (With QR)'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <a
                        href={whatsappShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('WHATSAPP', whatsappShareHref)}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-[#25D366] hover:bg-[#20bd5a] text-[#071A0E] font-display font-extrabold text-base uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 stroke-[2.5]" />
                        WhatsApp
                      </a>

                      <a
                        href={linkedinShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('LINKEDIN', linkedinShareHref)}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-[#0A66C2] hover:bg-[#0958a8] text-white font-display font-extrabold text-base uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <Linkedin className="w-4 h-4" />
                        LinkedIn
                      </a>

                      <a
                        href={facebookShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => dispatchShareWebhook('FACEBOOK', facebookShareHref)}
                        className="flex items-center justify-center gap-2 px-4 py-3 bg-[#1877F2] hover:bg-[#1567d3] text-white font-display font-extrabold text-base uppercase tracking-wider rounded-lg shadow-md transition-colors"
                      >
                        <Facebook className="w-4 h-4" />
                        Facebook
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

                {/* TAB: MY DETAILS (GST Details, Download GST Receipt, Change Picture, Name, Email) */}
                {portalTab === 'DETAILS' && (
                  <div className="max-w-2xl mx-auto space-y-6 text-xs">
                    <div>
                      <div className="text-xs font-mono uppercase text-[#00AEEF]">
                        PROFILE &amp; GST INVOICE SETTINGS
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                        MY DETAILS &gt;&gt;
                      </h3>
                    </div>

                    {/* Profile Picture, Name & Email */}
                    <div className="bg-[#180A44] border border-white/15 rounded-lg p-5 space-y-4">
                      <div className="flex flex-wrap items-center gap-4">
                        {detailPhoto && (
                          <img
                            src={detailPhoto}
                            alt={ticket.full_name}
                            className="w-20 h-20 rounded-xl object-cover border-2 border-[#00AEEF]"
                          />
                        )}
                        <label className="px-4 py-2 bg-[#1F0D54] hover:bg-[#2B1275] border border-[#00AEEF]/40 text-[#00AEEF] font-bold uppercase rounded cursor-pointer">
                          Change Picture
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleDetailPhotoUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            First Name *
                          </label>
                          <input
                            type="text"
                            value={detailFirstName}
                            onChange={(e) => setDetailFirstName(e.target.value)}
                            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            Middle Name
                          </label>
                          <input
                            type="text"
                            value={detailMiddleName}
                            onChange={(e) => setDetailMiddleName(e.target.value)}
                            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            Last Name *
                          </label>
                          <input
                            type="text"
                            value={detailLastName}
                            onChange={(e) => setDetailLastName(e.target.value)}
                            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold uppercase text-slate-300 mb-1">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          value={detailEmail}
                          onChange={(e) => setDetailEmail(e.target.value)}
                          className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingDetails}
                        onClick={() => handleSaveMyDetails()}
                        className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                      >
                        {savingDetails ? 'Saving...' : 'Save Profile Changes'}
                      </button>
                    </div>

                    {/* GST Details (Locked once GST Receipt is downloaded) */}
                    <div className="bg-[#180A44] border border-[#CCFF00]/40 rounded-lg p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold uppercase text-[#CCFF00]">
                            GST INVOICE DETAILS
                          </div>
                          {ticket.gst_invoice_downloaded && (
                            <div className="text-[11px] text-slate-300 mt-0.5">
                              Locked — GST Receipt has already been downloaded.
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            GSTIN
                          </label>
                          <input
                            type="text"
                            maxLength={15}
                            disabled={Boolean(ticket.gst_invoice_downloaded)}
                            value={detailGstin}
                            onChange={(e) => setDetailGstin(e.target.value.toUpperCase())}
                            placeholder="e.g. 27AAAAA0000A1Z5"
                            className="w-full bg-[#120636] disabled:opacity-60 border border-white/20 rounded px-3 py-2 text-white font-mono uppercase"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase text-slate-300 mb-1">
                            Company Legal Name
                          </label>
                          <input
                            type="text"
                            disabled={Boolean(ticket.gst_invoice_downloaded)}
                            value={detailCompanyLegalName}
                            onChange={(e) => setDetailCompanyLegalName(e.target.value)}
                            className="w-full bg-[#120636] disabled:opacity-60 border border-white/20 rounded px-3 py-2 text-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold uppercase text-slate-300 mb-1">
                          Billing Address
                        </label>
                        <textarea
                          rows={2}
                          disabled={Boolean(ticket.gst_invoice_downloaded)}
                          value={detailBillingAddress}
                          onChange={(e) => setDetailBillingAddress(e.target.value)}
                          className="w-full bg-[#120636] disabled:opacity-60 border border-white/20 rounded px-3 py-2 text-white"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {!ticket.gst_invoice_downloaded ? (
                          <button
                            type="button"
                            disabled={savingDetails}
                            onClick={() => {
                              if (
                                detailGstin.trim().length !== 15 ||
                                !detailCompanyLegalName.trim() ||
                                !detailBillingAddress.trim()
                              ) {
                                setError(
                                  'Please enter a valid 15-character GSTIN, Company Legal Name, and Billing Address before downloading.'
                                );
                                return;
                              }
                              handleSaveMyDetails({ downloadGstNow: true });
                            }}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                            Save &amp; Download GST Receipt (PDF)
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={downloadingInvoice}
                            onClick={handleDownloadCompanyInvoice}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                          >
                            <FileText className="w-4 h-4" />
                            {downloadingInvoice ? 'Generating...' : 'Download GST Receipt (PDF)'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB: MY ACCOMMODATION (CHOSEN STAY DETAILS, GALLERY & ADD-ON BOOKING) */}
                {portalTab === 'ACCOMMODATION' && (() => {
                  const STAY_GALLERIES: Record<
                    string,
                    {
                      title: string;
                      badge: string;
                      description: string;
                      priceLabel: string;
                      images: { src: string; alt: string }[];
                    }
                  > = {
                    FLAME_UNIVERSITY: {
                      title: 'FLAME University Campus Stay',
                      badge: 'DUAL OCCUPANCY · ON-CAMPUS',
                      description:
                        'Twin-sharing residential campus rooms at FLAME University, Lavale, Pune (Night of 8 January 2027).',
                      priceLabel: '+ ₹2,000 + 18% GST',
                      images: [
                        { src: '/assets/stay/flame-3.jpg', alt: 'FLAME University Accommodation Spaces' },
                        { src: '/assets/stay/flame-1.jpg', alt: 'FLAME University Campus Spaces' },
                        { src: '/assets/stay/flame-2.jpg', alt: 'FLAME University Campus Grounds' },
                      ],
                    },
                    OXFORD_GOLF_CLUB: {
                      title: 'Oxford Golf Club / Resort',
                      badge: 'DUAL OCCUPANCY · RESORT STAY',
                      description:
                        'Dual-occupancy luxury resort suites & chalets at Oxford Golf Resort, Pune (Night of 8 January 2027).',
                      priceLabel: '+ ₹5,000 + 18% GST',
                      images: [
                        { src: '/assets/stay/oxford-1.jpg', alt: 'Oxford Golf Resort Pune Room' },
                        { src: '/assets/stay/oxford-2.jpg', alt: 'Oxford Golf Resort Luxury Suite' },
                        { src: '/assets/stay/oxford-3.jpg', alt: 'Oxford Golf Resort Balcony View' },
                      ],
                    },
                  };

                  const bookedStay =
                    ticket.stay_option && ticket.stay_option !== 'NONE'
                      ? STAY_GALLERIES[ticket.stay_option]
                      : null;

                  return (
                    <div className="max-w-3xl mx-auto space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                        <div>
                          <div className="text-xs font-mono uppercase text-[#00AEEF]">
                            NIGHT OF 8 JANUARY 2027 · DUAL OCCUPANCY
                          </div>
                          <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-0.5">
                            MY ACCOMMODATION &gt;&gt;
                          </h3>
                        </div>
                        <span
                          className={`px-3 py-1 rounded font-mono text-xs font-bold uppercase ${
                            bookedStay
                              ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {bookedStay ? 'Stay Confirmed' : 'No Stay Booked'}
                        </span>
                      </div>

                      {bookedStay ? (
                        <div className="bg-[#170942] border-2 border-[#00AEEF]/50 rounded-xl p-5 sm:p-6 space-y-5 shadow-xl">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1.5">
                              <span className="inline-block px-2.5 py-1 rounded bg-[#00AEEF]/20 text-[#00AEEF] font-mono text-[11px] font-bold uppercase">
                                {bookedStay.badge}
                              </span>
                              <h4 className="font-display text-3xl font-extrabold uppercase text-white">
                                {bookedStay.title}
                              </h4>
                              <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                                {bookedStay.description}
                              </p>
                            </div>
                            <div className="bg-[#120636] border border-white/15 rounded-lg px-4 py-2.5 text-right font-mono">
                              <div className="text-[10px] uppercase text-slate-400">Stay Fee Paid</div>
                              <div className="text-xl font-extrabold text-[#CCFF00]">
                                ₹{Number(ticket.stay_fee_inr || 0).toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10px] text-slate-400">+ 18% GST incl. in invoice</div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {bookedStay.images.map((img) => (
                              <a
                                key={img.src}
                                href={img.src}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group aspect-[4/3] rounded-lg overflow-hidden bg-[#120636] border border-white/15 block"
                              >
                                <img
                                  src={img.src}
                                  alt={img.alt}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              </a>
                            ))}
                          </div>

                          <div className="bg-[#120636] border border-white/10 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-slate-400 uppercase font-mono text-[10px] block">
                                Stay Date
                              </span>
                              <span className="text-white font-bold">
                                Night of 8 January 2027 (Dual Occupancy)
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 uppercase font-mono text-[10px] block">
                                Pickup &amp; Drop Preference
                              </span>
                              <span className="text-white font-bold">
                                {ticket.pickup_drop_option && ticket.pickup_drop_option !== 'NONE'
                                  ? ticket.pickup_drop_option.replace(/_/g, ' ')
                                  : 'Own Transport'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-5">
                          <div className="bg-[#170942] border border-white/15 rounded-xl p-4 text-xs text-slate-300 flex items-start gap-3">
                            <Building2 className="w-5 h-5 text-[#00AEEF] shrink-0 mt-0.5" />
                            <div>
                              <strong className="text-white">No accommodation is currently booked on your pass.</strong>{' '}
                              Choose either option below to add dual-occupancy accommodation for the night of 8 January 2027.
                            </div>
                          </div>

                          <div className="space-y-4">
                            {Object.entries(STAY_GALLERIES).map(([stayId, info]) => {
                              const optFromSettings = (settings.stay_options || []).find((s) => s.id === stayId);
                              const priceInr = optFromSettings?.price_inr ?? (stayId === 'OXFORD_GOLF_CLUB' ? 5000 : 2000);
                              const selected = selectedAddOnStay === stayId;
                              return (
                                <div
                                  key={stayId}
                                  onClick={() => setSelectedAddOnStay(stayId)}
                                  className={`bg-[#170942] border-2 rounded-xl p-4 sm:p-5 space-y-4 cursor-pointer transition-colors ${
                                    selected ? 'border-[#00AEEF] bg-[#1D0D52]' : 'border-white/15 hover:border-[#00AEEF]/50'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="flex items-start gap-3">
                                      <input
                                        type="radio"
                                        name="addonStayTab"
                                        checked={selected}
                                        onChange={() => setSelectedAddOnStay(stayId)}
                                        className="mt-1.5"
                                      />
                                      <div>
                                        <span className="inline-block px-2 py-0.5 rounded bg-[#00AEEF]/20 text-[#00AEEF] font-mono text-[10px] font-bold uppercase">
                                          {info.badge}
                                        </span>
                                        <h4 className="font-display text-2xl font-extrabold uppercase text-white mt-1">
                                          {info.title}
                                        </h4>
                                        <p className="text-xs text-slate-300 mt-0.5">{info.description}</p>
                                      </div>
                                    </div>
                                    <div className="font-mono font-extrabold text-[#CCFF00] text-lg shrink-0">
                                      + ₹{priceInr.toLocaleString('en-IN')}
                                      <span className="block text-[10px] text-slate-300 font-normal text-right">
                                        + 18% GST
                                      </span>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2">
                                    {info.images.map((img) => (
                                      <div
                                        key={img.src}
                                        className="aspect-[4/3] rounded-lg overflow-hidden bg-[#120636] border border-white/10"
                                      >
                                        <img
                                          src={img.src}
                                          alt={img.alt}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {selectedAddOnStay && (() => {
                            const opt = (settings.stay_options || []).find((s) => s.id === selectedAddOnStay);
                            const priceInr = opt?.price_inr ?? (selectedAddOnStay === 'OXFORD_GOLF_CLUB' ? 5000 : 2000);
                            const gst = Math.round(priceInr * 0.18);
                            const total = priceInr + gst;
                            return (
                              <div className="bg-[#120636] border border-[#00AEEF]/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="text-xs font-mono text-slate-200">
                                  Total Payable: <strong className="text-[#CCFF00] text-base">₹{total.toLocaleString('en-IN')}</strong>{' '}
                                  (incl. ₹{gst.toLocaleString('en-IN')} GST)
                                </div>
                                <button
                                  type="button"
                                  disabled={payingAddOnStay}
                                  onClick={handleBookStayAddOn}
                                  className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                                >
                                  {payingAddOnStay ? 'CONNECTING...' : `PAY ₹${total.toLocaleString('en-IN')} FOR STAY >>`}
                                </button>
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* TAB: BUSINESS EXPO (9TH JANUARY 2027) */}
                {portalTab === 'EXPO' && (
                  <div className="max-w-3xl mx-auto space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                      <div>
                        <div className="text-xs font-mono uppercase text-[#00AEEF]">
                          9TH JANUARY 2027 · FREE OF COST · APPROVAL BASIS
                        </div>
                        <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-0.5">
                          BUSINESS EXPO STALL &gt;&gt;
                        </h3>
                      </div>
                      <span
                        className={`px-3 py-1 rounded font-mono text-xs font-bold uppercase ${
                          ticket.expo_stall_status === 'ALLOTTED'
                            ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                            : ticket.expo_stall_status === 'PENDING'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : ticket.expo_stall_status === 'REJECTED'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-white/10 text-slate-300 border border-white/15'
                        }`}
                      >
                        {ticket.expo_stall_status === 'ALLOTTED'
                          ? 'Stall Allotted'
                          : ticket.expo_stall_status === 'PENDING'
                          ? 'Pending Approval'
                          : ticket.expo_stall_status === 'REJECTED'
                          ? 'Not Allotted'
                          : 'Not Applied'}
                      </span>
                    </div>

                    <div className="bg-[#170942] border border-[#00AEEF]/40 rounded-xl p-5 space-y-3 text-xs sm:text-sm text-slate-200">
                      <div className="font-bold text-white text-sm sm:text-base">
                        Showcase your business at the MIG BIZCON 2027 Business Expo on 9th January 2027
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                        <li>Registration is <strong>free of cost</strong> and on an <strong>approval basis</strong>.</li>
                        <li><strong>8×8 ft</strong> stall space will be provided.</li>
                        <li>Stall groupings will be done based on your industry (<strong>{ticket.industry || 'General'}</strong>).</li>
                      </ul>

                      <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-300">
                          Registered Company: <strong className="text-white">{ticket.company}</strong> · Industry:{' '}
                          <strong className="text-[#00AEEF]">{ticket.industry || 'Other'}</strong>
                        </div>

                        {(!ticket.expo_stall_status || ticket.expo_stall_status === 'NONE') && (
                          <button
                            type="button"
                            disabled={requestingExpo}
                            onClick={async () => {
                              setError('');
                              setStatusBanner('');
                              setRequestingExpo(true);
                              try {
                                const res = await fetch(
                                  `/api/tickets/${encodeURIComponent(ticket.opaque_qr_token)}/expo-request`,
                                  { method: 'POST' }
                                );
                                const data = await res.json();
                                if (!res.ok) {
                                  setError(data.error || 'Unable to submit Business Expo request.');
                                } else {
                                  setStatusBanner(data.message || 'Business Expo request submitted for approval!');
                                  await fetchTicket(ticket.opaque_qr_token);
                                  onDataUpdated();
                                }
                              } finally {
                                setRequestingExpo(false);
                              }
                            }}
                            className="px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-60 text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
                          >
                            {requestingExpo ? 'SUBMITTING...' : 'APPLY FOR BUSINESS EXPO (9TH JAN) >>'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB: APPLY FOR VENTURES & MENTORS (V&M) */}
                {portalTab === 'VM' && (
                  <div className="max-w-4xl mx-auto space-y-5">
                    <div className="pb-3 border-b border-white/10">
                      <div className="text-xs font-mono uppercase text-[#00AEEF]">
                        MIG BIZCON 2027 · VENTURES &amp; MENTORS
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-0.5">
                        APPLY FOR VENTURES &amp; MENTORS &gt;&gt;
                      </h3>
                    </div>

                    {!vmConfig ? (
                      <div className="py-12 text-center text-xs font-mono text-slate-300">
                        Loading Ventures &amp; Mentors form...
                      </div>
                    ) : (
                      <VmApplicationForm
                        vmConfig={vmConfig}
                        prefill={{
                          full_name: ticket.full_name,
                          phone: ticket.phone,
                          email: ticket.email,
                          city: ticket.city,
                          venture_name: ticket.company,
                          current_role: ticket.designation,
                          registration_id: ticket.id,
                        }}
                      />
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
