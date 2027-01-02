import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  AdminRole,
  BadgeTemplate,
  EventSettings,
  MigMemberRecord,
  ProgramSession,
  RegistrationCategory,
  SessionType,
  VmApplicationRecord,
  VmConfig,
} from '../types/bizcon';
import { INDIAN_STATES_LIST } from '../data/indiaGeoData';
import { downloadExcelXlsx, parseSpreadsheetFile } from '../utils/xlsxExporter';
import { downloadVmApplicationPdf } from '../utils/pdfGenerator';
import { BizconLogoLockup, MigOfficialCrest } from './BrandGraphics';
import { BadgeStudioEditor } from './BadgeStudioEditor';
import { StaffCheckInScanner } from './StaffCheckInScanner';
import {
  BarChart3,
  Users,
  Tags,
  CreditCard,
  Palette,
  QrCode,
  FileText,
  ShieldCheck,
  LogOut,
  Download,
  RefreshCw,
  Mail,
  AlertCircle,
  Lock,
  Play,
  Plus,
  ArrowLeft,
  Upload,
  Calendar,
  Eye,
  Trash2,
  Edit3,
  X,
  UserCheck,
  CheckCircle2,
  Building2,
} from 'lucide-react';

interface AdminDashboardProps {
  settings: EventSettings;
  categories: RegistrationCategory[];
  sessions: ProgramSession[];
  activeBadgeTemplate: BadgeTemplate;
  onBackToPublicSite: () => void;
  onSwitchToUserLogin?: () => void;
  onPublicDataChanged: () => void;
}

type AdminTab =
  | 'ANALYTICS'
  | 'REGISTRATIONS'
  | 'MIG_MEMBERS'
  | 'REFERRALS'
  | 'GROUP_BOOKINGS'
  | 'EXPO'
  | 'VM'
  | 'CALENDAR_WORKSHOPS'
  | 'CATEGORIES'
  | 'CHECKIN_SCANNER'
  | 'PAYMENT_GATEWAY'
  | 'BADGE_STUDIO'
  | 'EVENT_CMS'
  | 'USERS_AUDIT';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  settings,
  categories,
  sessions: propSessions,
  activeBadgeTemplate,
  onBackToPublicSite,
  onSwitchToUserLogin,
  onPublicDataChanged,
}) => {
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    email: string;
    role: AdminRole;
  } | null>(null);

  const [needsFirstRunSetup, setNeedsFirstRunSetup] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [loginName, setLoginName] = useState<string>('MIG Super Admin');
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');

  const ADMIN_TAB_SLUGS: Record<AdminTab, string> = {
    REGISTRATIONS: 'registrations',
    MIG_MEMBERS: 'mig-members',
    REFERRALS: 'referrals',
    GROUP_BOOKINGS: 'group-bookings',
    EXPO: 'expo',
    VM: 'vm',
    CALENDAR_WORKSHOPS: 'calendar',
    CHECKIN_SCANNER: 'checkin',
    ANALYTICS: 'analytics',
    CATEGORIES: 'categories',
    PAYMENT_GATEWAY: 'payment-gateway',
    BADGE_STUDIO: 'badge-studio',
    EVENT_CMS: 'event-cms',
    USERS_AUDIT: 'users-audit',
  };

  const resolveAdminTabFromPath = (): AdminTab => {
    if (typeof window === 'undefined') return 'REGISTRATIONS';
    const path = window.location.pathname.toLowerCase();
    const parts = path.replace(/^\/admin\/?/, '').split('/').filter(Boolean);
    const slug = parts[0] || '';
    const entry = (Object.entries(ADMIN_TAB_SLUGS) as [AdminTab, string][]).find(
      ([, s]) => s === slug
    );
    return entry ? entry[0] : 'REGISTRATIONS';
  };

  const [activeTab, setActiveTab] = useState<AdminTab>(resolveAdminTabFromPath);
  const [toastMessage, setToastMessage] = useState<string>('');

  const navigateAdminTab = useCallback(
    (tab: AdminTab, subSlug?: string) => {
      setActiveTab(tab);
      if (typeof window !== 'undefined') {
        const slug = ADMIN_TAB_SLUGS[tab] || 'registrations';
        const targetPath = subSlug ? `/admin/${slug}/${subSlug}` : `/admin/${slug}`;
        if (window.location.pathname !== targetPath) {
          window.history.pushState({}, '', targetPath);
        }
      }
    },
    []
  );

  useEffect(() => {
    const onPop = () => {
      if (window.location.pathname.toLowerCase().startsWith('/admin')) {
        const nextTab = resolveAdminTabFromPath();
        setActiveTab(nextTab);
        if (nextTab === 'VM') {
          setVmSubTab(
            window.location.pathname.toLowerCase().includes('/config')
              ? 'CONFIG'
              : 'APPLICATIONS'
          );
        }
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  // Analytics State
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsIncludeTest, setAnalyticsIncludeTest] = useState<boolean>(true);
  const [analyticsCategoryFilter, setAnalyticsCategoryFilter] = useState<string>('');
  const [analyticsStateFilter, setAnalyticsStateFilter] = useState<string>('');

  // Registrations & Filters State
  const [registrationsList, setRegistrationsList] = useState<any[]>([]);
  const [regPage, setRegPage] = useState<number>(1);
  const [regTotal, setRegTotal] = useState<number>(0);
  const [regTotalPages, setRegTotalPages] = useState<number>(1);
  const [loadingRegistrations, setLoadingRegistrations] = useState<boolean>(false);
  const regAbortRef = useRef<AbortController | null>(null);
  const [emailsList, setEmailsList] = useState<any[]>([]);
  const [regSearch, setRegSearch] = useState<string>('');
  const [regDebouncedSearch, setRegDebouncedSearch] = useState<string>('');
  const [regSortBy, setRegSortBy] = useState<string>('created_at');
  const [regSortDir, setRegSortDir] = useState<'asc' | 'desc'>('desc');
  const [regStatusFilter, setRegStatusFilter] = useState<string>('');
  const [regCategoryFilter, setRegCategoryFilter] = useState<string>('');
  const [regStateFilter, setRegStateFilter] = useState<string>('');
  const [regTimeBookedFilter, setRegTimeBookedFilter] = useState<string>('');
  const [regSessionFilter, setRegSessionFilter] = useState<string>('');

  // Individual Attendee Dossier Modal + Edit/Delete + Quick Check-In Target
  const [selectedAttendee, setSelectedAttendee] = useState<any | null>(null);
  const [generatedPayLinks, setGeneratedPayLinks] = useState<Record<string, string>>({});
  const [editingParticipant, setEditingParticipant] = useState<any | null>(null);
  const [savingParticipant, setSavingParticipant] = useState<boolean>(false);
  const [quickScanSessionId, setQuickScanSessionId] = useState<string>('OVERALL');
  const [quickScanDay, setQuickScanDay] = useState<string>('2027-01-08');

  // Dynamic Calendar & Workshops Curation State
  const [sessionsList, setSessionsList] = useState<ProgramSession[]>(propSessions || []);
  const [calendarDayFilter, setCalendarDayFilter] = useState<string>('2027-01-08');
  const [editingSession, setEditingSession] = useState<Partial<ProgramSession> | null>(null);
  const [calendarTitleDraft, setCalendarTitleDraft] = useState<string>(
    settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM'
  );
  const [calendarSubtitleDraft, setCalendarSubtitleDraft] = useState<string>(
    settings.calendar_subtitle || 'Rapid keynotes & concurrent masterclasses.'
  );

  // Categories Form State
  const [editingCategory, setEditingCategory] = useState<Partial<RegistrationCategory> | null>(
    null
  );

  // Payment Gateway State (CCAvenue: MID, URL, Access Code, Working Key)
  const [gatewayInfo, setGatewayInfo] = useState<any>(null);
  const [gwMode, setGwMode] = useState<'TEST' | 'LIVE'>('TEST');
  const [gwMerchantId, setGwMerchantId] = useState<string>('');
  const [gwGatewayUrl, setGwGatewayUrl] = useState<string>(
    'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
  );
  const [gwAccessCode, setGwAccessCode] = useState<string>('');
  const [gwWorkingKey, setGwWorkingKey] = useState<string>('');
  const [gwApiUrl, setGwApiUrl] = useState<string>(
    'https://api.ccavenue.com/apis/servlet/DoWebTrans'
  );
  const [gwTestStatusMsg, setGwTestStatusMsg] = useState<string>('');

  // CMS Settings Form State
  const [cmsDraft, setCmsDraft] = useState<EventSettings>(settings);

  // Admin Users & Audit Logs State
  const [adminUsers, setAdminUsers] = useState<any[]>([]);

  // MIG Members Directory & Referrals State
  const [migMembersList, setMigMembersList] = useState<MigMemberRecord[]>([]);
  const [migMemberSearch, setMigMemberSearch] = useState<string>('');
  const [editingMigMember, setEditingMigMember] = useState<Partial<MigMemberRecord> | null>(null);
  const [newMigMember, setNewMigMember] = useState({
    sr_no: '',
    membership_no: '',
    first_name: '',
    last_name: '',
    mobile_number: '',
  });
  const [importingMigMembers, setImportingMigMembers] = useState<boolean>(false);

  const [referralsList, setReferralsList] = useState<any[]>([]);
  const [referralSearch, setReferralSearch] = useState<string>('');
  const [referralCityFilter, setReferralCityFilter] = useState<string>('');
  const [orgReferralCodes, setOrgReferralCodes] = useState<any[]>([]);
  const [refCodeName, setRefCodeName] = useState<string>('');
  const [refCodeValue, setRefCodeValue] = useState<string>('');
  const [refCodeMaxRedemptions, setRefCodeMaxRedemptions] = useState<string>('10');
  const [refCodeDiscountPct, setRefCodeDiscountPct] = useState<string>('');
  const [refCodeDiscountAmt, setRefCodeDiscountAmt] = useState<string>('');
  const [creatingRefCode, setCreatingRefCode] = useState<boolean>(false);
  const [groupBookingsList, setGroupBookingsList] = useState<any[]>([]);
  const [gbGroupName, setGbGroupName] = useState<string>('');
  const [gbBookerName, setGbBookerName] = useState<string>('');
  const [gbBookerPhone, setGbBookerPhone] = useState<string>('');
  const [gbBookerEmail, setGbBookerEmail] = useState<string>('');
  const [creatingGroupBooking, setCreatingGroupBooking] = useState<boolean>(false);
  const [manualConfirmTarget, setManualConfirmTarget] = useState<any>(null);
  const [manualConfirmReason, setManualConfirmReason] = useState<string>('');
  const [manualConfirming, setManualConfirming] = useState<boolean>(false);
  const [vmSubTab, setVmSubTab] = useState<'APPLICATIONS' | 'CONFIG'>('APPLICATIONS');
  const [vmApps, setVmApps] = useState<VmApplicationRecord[]>([]);
  const [vmSectionFilter, setVmSectionFilter] = useState<'ALL' | 'SCALE_UP' | 'NEW_IDEA'>('ALL');
  const [vmStatusFilter, setVmStatusFilter] = useState<string>('ALL');
  const [vmConfigDraft, setVmConfigDraft] = useState<VmConfig | null>(null);
  const [selectedVmApp, setSelectedVmApp] = useState<VmApplicationRecord | null>(null);
  const [vmDecisionStatus, setVmDecisionStatus] = useState<string>('SUBMITTED');
  const [vmDecisionNotes, setVmDecisionNotes] = useState<string>('');
  const [savingVm, setSavingVm] = useState<boolean>(false);
  const [expoRequests, setExpoRequests] = useState<any[]>([]);
  const [expoIndustryCounts, setExpoIndustryCounts] = useState<
    Record<string, { total: number; pending: number; allotted: number }>
  >({});
  const [expoReservedVmStalls, setExpoReservedVmStalls] = useState<number>(10);
  const [expoIndustryFilter, setExpoIndustryFilter] = useState<string>('ALL');
  const [decidingExpoId, setDecidingExpoId] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [newUserName, setNewUserName] = useState<string>('');
  const [newUserEmail, setNewUserEmail] = useState<string>('');
  const [newUserPassword, setNewUserPassword] = useState<string>('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('REGISTRATION_ADMIN');

  useEffect(() => {
    setCmsDraft(settings);
    setCalendarTitleDraft(settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM');
    setCalendarSubtitleDraft(
      settings.calendar_subtitle || 'Rapid keynotes & concurrent masterclasses.'
    );
  }, [settings]);

  useEffect(() => {
    setSessionsList(propSessions || []);
  }, [propSessions]);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsFirstRunSetup(Boolean(d.needsFirstRunSetup));
      })
      .catch(() => { })
      .finally(() => setAuthLoading(false));
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(''), 4200);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = needsFirstRunSetup
      ? '/api/auth/claim-super-admin'
      : '/api/auth/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: loginName,
          email: loginEmail,
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }

      setAuthToken(data.token);
      setCurrentUser(data.user);
      setNeedsFirstRunSetup(false);
      setLoginPassword('');

      if (data.user.role === 'EVENT_STAFF') {
        setActiveTab('CHECKIN_SCANNER');
      } else {
        setActiveTab('REGISTRATIONS');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to connect to authentication server.');
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => { });
    }
    setAuthToken('');
    setCurrentUser(null);
  };

  const loadAnalytics = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const params = new URLSearchParams();
    params.set('includeTest', String(analyticsIncludeTest));
    if (analyticsCategoryFilter) params.set('category', analyticsCategoryFilter);
    if (analyticsStateFilter) params.set('state', analyticsStateFilter);

    const res = await fetch(`/api/admin/analytics?${params.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      setAnalytics(await res.json());
    }
  }, [
    authToken,
    currentUser?.role,
    analyticsIncludeTest,
    analyticsCategoryFilter,
    analyticsStateFilter,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRegDebouncedSearch(regSearch);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [regSearch]);

  useEffect(() => {
    setRegPage(1);
  }, [regDebouncedSearch, regStatusFilter, regCategoryFilter, regStateFilter, regTimeBookedFilter, regSessionFilter, regSortBy, regSortDir]);

  const toggleRegSort = (column: string) => {
    if (regSortBy === column) {
      setRegSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setRegSortBy(column);
      setRegSortDir(column === 'created_at' || column === 'locked_fee_inr' ? 'desc' : 'asc');
    }
  };

  const buildRegistrationFilterParams = useCallback(() => {
    const params = new URLSearchParams();
    if (regDebouncedSearch.trim()) params.set('search', regDebouncedSearch.trim());
    if (regStatusFilter) params.set('status', regStatusFilter);
    if (regCategoryFilter) params.set('category', regCategoryFilter);
    if (regStateFilter) params.set('state', regStateFilter);
    if (regTimeBookedFilter) params.set('timeBooked', regTimeBookedFilter);
    if (regSessionFilter) params.set('sessionId', regSessionFilter);
    if (regSortBy) params.set('sortBy', regSortBy);
    if (regSortDir) params.set('sortDir', regSortDir);
    return params;
  }, [
    regDebouncedSearch,
    regStatusFilter,
    regCategoryFilter,
    regStateFilter,
    regTimeBookedFilter,
    regSessionFilter,
    regSortBy,
    regSortDir,
  ]);

  const loadRegistrations = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    regAbortRef.current?.abort();
    const controller = new AbortController();
    regAbortRef.current = controller;
    setLoadingRegistrations(true);
    try {
      const params = buildRegistrationFilterParams();
      params.set('page', String(regPage));
      params.set('limit', '25');

      const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
        headers: { Authorization: `Bearer ${authToken}` },
        signal: controller.signal,
      });
      if (res.ok) {
        const data = await res.json();
        setRegistrationsList(data.registrations || []);
        setRegTotal(Number(data.total ?? (data.registrations || []).length));
        setRegTotalPages(Number(data.totalPages ?? 1));
        setEmailsList(data.emails || []);
        setSelectedAttendee((prev: any) =>
          prev
            ? (data.registrations || []).find((r: any) => r.id === prev.id) ?? prev
            : null
        );
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        // Ignore transient network errors
      }
    } finally {
      setLoadingRegistrations(false);
    }
  }, [authToken, currentUser?.role, buildRegistrationFilterParams, regPage]);

  const handleViewAttendee = useCallback(
    async (reg: any) => {
      setSelectedAttendee(reg);
      if (!authToken) return;
      try {
        const res = await fetch(`/api/admin/registrations/${encodeURIComponent(reg.id)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.registration) {
            setSelectedAttendee(data.registration);
          }
        }
      } catch {
        // Keep summary dossier if detail fetch fails
      }
    },
    [authToken]
  );

  const generateAndCopyPayLink = useCallback(
    (reg: any) => {
      if (!reg?.opaque_qr_token) return;
      const nonce = `${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const url = `${window.location.origin}/api/tickets/${encodeURIComponent(reg.opaque_qr_token)}/pay-now?pl=${nonce}`;
      setGeneratedPayLinks((prev) => ({ ...prev, [reg.id]: url }));
      navigator.clipboard?.writeText(url);
      showToast(`Fresh payment link generated & copied for ${reg.full_name}.`);
    },
    []
  );

  const loadPaymentGateway = useCallback(async () => {
    if (!authToken || currentUser?.role !== 'SUPER_ADMIN') return;
    const res = await fetch('/api/admin/payment-gateway', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setGatewayInfo(data);
      setGwMode(data.mode || 'TEST');
      setGwMerchantId(data.merchantId || '');
      setGwGatewayUrl(
        data.gatewayUrl ||
        'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
      );
      setGwAccessCode(data.accessCode || '');
      setGwApiUrl(data.apiUrl || 'https://api.ccavenue.com/apis/servlet/DoWebTrans');
    }
  }, [authToken, currentUser?.role]);

  const loadUsersAndAudit = useCallback(async () => {
    if (!authToken || currentUser?.role !== 'SUPER_ADMIN') return;
    const res = await fetch('/api/admin/users', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setAdminUsers(data.users || []);
      setAuditLogs(data.auditLogs || []);
    }
  }, [authToken, currentUser?.role]);

  const loadMigMembers = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const res = await fetch('/api/admin/mig-members', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setMigMembersList(data.members || []);
    }
  }, [authToken, currentUser?.role]);

  const loadReferrals = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const [res, codesRes] = await Promise.all([
      fetch('/api/admin/referrals', {
        headers: { Authorization: `Bearer ${authToken}` },
      }),
      fetch('/api/admin/referral-codes', {
        headers: { Authorization: `Bearer ${authToken}` },
      }),
    ]);
    if (res.ok) {
      const data = await res.json();
      setReferralsList(data.referrals || []);
    }
    if (codesRes.ok) {
      const cdata = await codesRes.json();
      setOrgReferralCodes(cdata.referralCodes || []);
    }
  }, [authToken, currentUser?.role]);

  const loadGroupBookings = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const res = await fetch('/api/admin/group-bookings', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setGroupBookingsList(data.groupBookings || []);
    }
  }, [authToken, currentUser?.role]);

  const handleCreateGroupBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setCreatingGroupBooking(true);
    try {
      const res = await fetch('/api/admin/group-bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          group_name: gbGroupName.trim(),
          booker_name: gbBookerName.trim(),
          booker_phone: gbBookerPhone.trim(),
          booker_email: gbBookerEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to create group booking link.');
      } else {
        setGbGroupName('');
        setGbBookerName('');
        setGbBookerPhone('');
        setGbBookerEmail('');
        showToast('Group booking link created!');
        await loadGroupBookings();
      }
    } finally {
      setCreatingGroupBooking(false);
    }
  };

  const loadVmData = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const [appsRes, cfgRes] = await Promise.all([
      fetch('/api/admin/vm-applications', {
        headers: { Authorization: `Bearer ${authToken}` },
      }),
      fetch('/api/admin/vm-config', {
        headers: { Authorization: `Bearer ${authToken}` },
      }),
    ]);
    if (appsRes.ok) {
      const d = await appsRes.json();
      setVmApps(d.applications || []);
    }
    if (cfgRes.ok) {
      const c = await cfgRes.json();
      if (c.config) setVmConfigDraft(c.config);
    }
  }, [authToken, currentUser?.role]);

  const loadExpoData = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const res = await fetch('/api/admin/expo', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const d = await res.json();
      setExpoRequests(d.requests || []);
      setExpoIndustryCounts(d.industryCounts || {});
      setExpoReservedVmStalls(d.reservedVmStalls ?? 10);
    }
  }, [authToken, currentUser?.role]);

  const handleExpoDecision = async (regId: string, decision: 'ALLOTTED' | 'REJECTED') => {
    if (!authToken) return;
    setDecidingExpoId(regId);
    try {
      const res = await fetch(`/api/admin/expo/${encodeURIComponent(regId)}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        showToast(
          decision === 'ALLOTTED'
            ? 'Stall allotted & confirmation email sent!'
            : 'Expo stall request rejected.'
        );
        await loadExpoData();
        await loadRegistrations();
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Failed to update expo stall status.');
      }
    } finally {
      setDecidingExpoId('');
    }
  };

  useEffect(() => {
    if (!authToken) return;
    if (activeTab === 'ANALYTICS') loadAnalytics();
    if (activeTab === 'REGISTRATIONS') loadRegistrations();
    if (activeTab === 'MIG_MEMBERS') loadMigMembers();
    if (activeTab === 'REFERRALS') loadReferrals();
    if (activeTab === 'GROUP_BOOKINGS') loadGroupBookings();
    if (activeTab === 'EXPO') loadExpoData();
    if (activeTab === 'VM') loadVmData();
    if (activeTab === 'PAYMENT_GATEWAY') loadPaymentGateway();
    if (activeTab === 'USERS_AUDIT') loadUsersAndAudit();
  }, [
    authToken,
    activeTab,
    loadAnalytics,
    loadRegistrations,
    loadMigMembers,
    loadReferrals,
    loadGroupBookings,
    loadExpoData,
    loadVmData,
    loadPaymentGateway,
    loadUsersAndAudit,
  ]);

  // Export Attendee Table to Excel (.xlsx) — fetches all matching records across pages
  const exportRegistrationsXlsx = async () => {
    if (!authToken) return;
    const params = buildRegistrationFilterParams();
    params.set('all', '1');
    const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const fullList = res.ok ? (await res.json()).registrations || [] : registrationsList;
    if (fullList.length === 0) return;
    const headers = [
      'Registration ID',
      'First Name',
      'Middle Name',
      'Last Name',
      'Full Name',
      'Email',
      'Phone',
      'Company',
      'Designation',
      'Industry',
      'City',
      'State',
      'Category',
      'Base Pass (INR)',
      'Stay Option',
      'Stay Fee (INR)',
      'Pickup & Drop',
      'GST 18% (INR)',
      'Total Paid/Locked (INR)',
      'MIG Member Number',
      'Interested in MIG National Membership',
      'Business Expo (9th Jan)',
      'Referral Code',
      'Referral Member Name',
      'Company GSTIN',
      'Registration Status',
      'Payment Status',
      'Time Booked',
      'Confirmed At',
      'Selected Concurrent Sessions',
      'Check-In History',
      'Marketing (Email/WhatsApp/SMS/Partners)',
      'Public Profile Opt-In',
    ];

    const rows = fullList.map((r: any) => {
      const selectedSessionsText = (r.selected_sessions || [])
        .map((s: any) => s.session_title || s.session_id)
        .join(' | ');
      const checkInText = (r.attendance || [])
        .map((a: any) => `${a.event_date} [${a.session_title || 'Overall'}]`)
        .join(' | ');
      const m = r.marketing_preferences || {};
      const marketingText = [
        m.email ? 'Email' : '',
        m.whatsapp ? 'WhatsApp' : '',
        m.sms ? 'SMS' : '',
        m.partner_updates ? 'Partners' : '',
      ]
        .filter(Boolean)
        .join(', ');

      return [
        r.registration_number || 'PENDING',
        r.first_name || '',
        r.middle_name || '',
        r.last_name || '',
        r.full_name || '',
        r.email || '',
        r.phone || '',
        r.company || '',
        r.designation || '',
        r.industry || '',
        r.city || '',
        r.state || '',
        r.category_name_snapshot || '',
        Number(r.base_fee_inr ?? r.locked_fee_inr ?? 0),
        r.stay_option || 'NONE',
        Number(r.stay_fee_inr ?? 0),
        r.pickup_drop_option || 'NONE',
        Number(r.gst_amount_inr ?? 0),
        Number(r.locked_fee_inr ?? 0),
        r.mig_member_number || '',
        r.interested_mig_national_membership ? 'YES' : 'NO',
        r.interested_business_expo
          ? `YES (${r.expo_stall_status || 'PENDING'})`
          : 'NO',
        r.referral_code || '',
        r.referral_member_name || '',
        r.gstin || '',
        r.registration_status || '',
        r.payment_status || '',
        r.created_at || '',
        r.confirmed_at || '',
        selectedSessionsText,
        checkInText,
        marketingText,
        r.consent_public_profile ? 'YES' : 'NO',
      ];
    });

    downloadExcelXlsx(
      `MIG_BIZCON_2027_Attendees_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'BIZCON 2027 Attendees',
      headers,
      rows
    );
    showToast(`Exported ${fullList.length} attendee record(s) to .xlsx.`);
  };

  const exportGstReportXlsx = async () => {
    if (!authToken) return;
    const params = buildRegistrationFilterParams();
    params.set('all', '1');
    const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const fullList = res.ok ? (await res.json()).registrations || [] : registrationsList;
    const gstCandidates = fullList.filter(
      (r: any) => r.wants_gst_invoice || (r.gstin && String(r.gstin).trim().length > 0)
    );
    const listToExport = gstCandidates.length > 0 ? gstCandidates : fullList;

    const headers = [
      'Registration ID',
      'Payment Status',
      'GST Invoice Requested',
      'GST No (GSTIN)',
      'Name of Firm / Company',
      'Name of Person',
      'Email ID',
      'Mobile',
      'Billing Address',
      'City',
      'State',
      'Pass Category',
      'Taxable Value (INR)',
      'GST 18% (INR)',
      'Total Amount (INR)',
    ];

    const rows = listToExport.map((r) => {
      const total = Number(r.locked_fee_inr ?? 0);
      const gstAmt = Number(r.gst_amount_inr ?? Math.round(total - total / 1.18));
      const taxable = total - gstAmt;
      const address =
        (r.billing_address && String(r.billing_address).trim()) ||
        [r.city, r.state].filter(Boolean).join(', ');
      return [
        r.registration_number || 'PENDING',
        r.payment_status || '',
        r.wants_gst_invoice || r.gstin ? 'YES' : 'NO',
        r.gstin || '',
        r.company || '',
        r.full_name || '',
        r.email || '',
        r.phone || '',
        address,
        r.city || '',
        r.state || '',
        r.category_name_snapshot || '',
        taxable,
        gstAmt,
        total,
      ];
    });

    downloadExcelXlsx(
      `MIG_BIZCON_2027_GST_Report_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'GST Invoice Report',
      headers,
      rows
    );
    showToast(`Exported ${listToExport.length} GST record(s) to .xlsx.`);
  };

  const handleSaveParticipantEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParticipant || !authToken) return;
    setSavingParticipant(true);
    try {
      const res = await fetch(`/api/admin/registrations/${editingParticipant.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          full_name: editingParticipant.full_name,
          email: editingParticipant.email,
          phone: editingParticipant.phone,
          company: editingParticipant.company,
          designation: editingParticipant.designation,
          industry: editingParticipant.industry,
          city: editingParticipant.city,
          state: editingParticipant.state,
          wants_gst_invoice: Boolean(editingParticipant.wants_gst_invoice),
          gstin: editingParticipant.gstin,
          billing_address: editingParticipant.billing_address,
          mig_member_number: editingParticipant.mig_member_number,
          registration_status: editingParticipant.registration_status,
          payment_status: editingParticipant.payment_status,
        }),
      });
      if (res.ok) {
        showToast(`Updated participant ${editingParticipant.full_name}.`);
        setEditingParticipant(null);
        await loadRegistrations();
        onPublicDataChanged();
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to update participant.');
      }
    } finally {
      setSavingParticipant(false);
    }
  };

  const handleDownloadMigMembersTemplate = () => {
    downloadExcelXlsx(
      'MIG_Members_Upload_Format.xlsx',
      'MIG Members',
      ['Sr. No.', 'Membership No.', 'First Name', 'Last Name', 'Mobile Number'],
      [['1', 'MIG-1001', 'Nikhil', 'Laddad', '9822012345']]
    );
    showToast('Downloaded MIG Members format (.xlsx).');
  };

  const handleUploadMigMembersFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    setImportingMigMembers(true);
    try {
      const rawRows = await parseSpreadsheetFile(file);
      if (rawRows.length === 0) {
        showToast('No rows found in uploaded file.');
        return;
      }
      const firstRowLower = rawRows[0].map((c) => c.toLowerCase());
      const hasHeader = firstRowLower.some(
        (c) => c.includes('membership') || c.includes('first') || c.includes('sr')
      );
      const dataRows = hasHeader ? rawRows.slice(1) : rawRows;
      const mapped = dataRows
        .map((r) => ({
          sr_no: r[0] || '',
          membership_no: r[1] || '',
          first_name: r[2] || '',
          last_name: r[3] || '',
          mobile_number: r[4] || '',
        }))
        .filter((r) => r.membership_no.trim().length > 0);

      if (mapped.length === 0) {
        showToast('No valid Membership No. rows found.');
        return;
      }

      const res = await fetch('/api/admin/mig-members/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ rows: mapped }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`Imported ${data.imported} MIG member(s) successfully.`);
        await loadMigMembers();
      } else {
        showToast(data.error || 'Import failed.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to parse spreadsheet.');
    } finally {
      setImportingMigMembers(false);
      e.target.value = '';
    }
  };

  const handleAddMigMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !newMigMember.membership_no.trim()) return;
    const res = await fetch('/api/admin/mig-members', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(newMigMember),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Added MIG Member ${newMigMember.membership_no}.`);
      setNewMigMember({ sr_no: '', membership_no: '', first_name: '', last_name: '', mobile_number: '' });
      await loadMigMembers();
    } else {
      showToast(data.error || 'Failed to add member.');
    }
  };

  const handleSaveMigMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !editingMigMember?.id) return;
    const res = await fetch(`/api/admin/mig-members/${editingMigMember.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(editingMigMember),
    });
    if (res.ok) {
      showToast('MIG Member record updated.');
      setEditingMigMember(null);
      await loadMigMembers();
    }
  };

  const handleDeleteMigMember = async (m: MigMemberRecord) => {
    if (!authToken) return;
    if (!window.confirm(`Delete MIG Member "${m.membership_no}" (${m.first_name} ${m.last_name})?`)) return;
    const res = await fetch(`/api/admin/mig-members/${m.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      showToast(`Deleted MIG Member ${m.membership_no}.`);
      await loadMigMembers();
    }
  };

  const exportReferralsXlsx = (rowsToExport: any[]) => {
    downloadExcelXlsx(
      `MIG_BIZCON_2027_Referrals_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Referrals Report',
      [
        'Name (F+M+L)',
        'City',
        'Date of Booking',
        'Referral Code',
        'MIG Member (Code Owner)',
        'No. of Referrals',
      ],
      rowsToExport.map((r) => [
        [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ') || r.full_name,
        r.city || '',
        r.created_at ? new Date(r.created_at).toLocaleString() : '',
        r.referral_code || '',
        r.referral_member_name || '',
        Number(r.no_of_referrals || 0),
      ])
    );
    showToast(`Exported ${rowsToExport.length} referral record(s) to .xlsx.`);
  };

  const handleDeleteParticipant = async (reg: any) => {
    if (!authToken) return;
    if (
      !window.confirm(
        `Permanently delete participant "${reg.full_name}" (${reg.email})? This cannot be undone and will be recorded in Audit Logs.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/registrations/${reg.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      showToast(`Deleted participant ${reg.full_name}.`);
      if (selectedAttendee?.id === reg.id) setSelectedAttendee(null);
      await loadRegistrations();
      onPublicDataChanged();
    } else {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Failed to delete participant.');
    }
  };

  // Inline Quick Scan / Check-In from Attendees Table or Attendee Info Modal
  const handleQuickScanAttendee = async (reg: any) => {
    const targetSession = sessionsList.find((s) => s.id === quickScanSessionId);
    const eventDate = targetSession ? targetSession.day_date : quickScanDay;
    const sessionTitle =
      quickScanSessionId === 'OVERALL'
        ? `Overall Event Entry (${eventDate})`
        : targetSession
          ? `${targetSession.track_name}: ${targetSession.title}`
          : 'Session';

    try {
      const res = await fetch('/api/admin/checkin/record', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          registrationId: reg.id,
          eventDate,
          sessionId: quickScanSessionId,
          sessionTitle,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(data.message || `Checked in ${reg.full_name}.`);
        loadRegistrations();
      } else {
        showToast(data.error || 'Check-in blocked.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Check-in failed.');
    }
  };

  // Group sessions by slot for Dynamic Calendar Curation tab
  const groupedCalendarSlots = useMemo(() => {
    const dayFiltered = sessionsList.filter((s) => s.day_date === calendarDayFilter);
    const map = new Map<string, { slot_id: string; time_label: string; items: ProgramSession[] }>();
    for (const s of dayFiltered) {
      if (!map.has(s.slot_id)) {
        map.set(s.slot_id, { slot_id: s.slot_id, time_label: s.time_label, items: [] });
      }
      map.get(s.slot_id)!.items.push(s);
    }
    return Array.from(map.values());
  }, [sessionsList, calendarDayFilter]);

  // ==========================================================================
  // RENDER 1: LOGIN PAGE WITH ROLE SWITCHER (SITE ADMIN / USER)
  // ==========================================================================
  if (!authToken || !currentUser) {
    return (
      <div className="min-h-screen bizcon-scanlines flex flex-col justify-between p-4 sm:p-8">
        <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
          <BizconLogoLockup size="md" bizconLogoUrl={settings.bizcon_logo_url} />
          <button
            type="button"
            onClick={onBackToPublicSite}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D0C50] hover:bg-[#28126B] text-white border border-[#00AEEF]/40 rounded text-xs font-bold uppercase tracking-wider"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Site
          </button>
        </div>

        <div className="max-w-md w-full mx-auto bg-[#14073A] border-2 border-[#00AEEF] rounded-lg p-6 sm:p-8 shadow-2xl my-10">
          {/* Role Switcher: Site Admin vs User */}
          <div className="grid grid-cols-2 bg-[#1C0B50] border border-[#00AEEF]/35 p-1 rounded mb-6">
            <button
              type="button"
              className="py-2 text-xs font-extrabold uppercase tracking-wider rounded bg-[#00AEEF] text-[#0B0426]"
            >
              Site Admin
            </button>
            <button
              type="button"
              onClick={() => {
                if (onSwitchToUserLogin) onSwitchToUserLogin();
                else onBackToPublicSite();
              }}
              className="py-2 text-xs font-extrabold uppercase tracking-wider rounded text-slate-300 hover:text-white"
            >
              User (E-Mail OTP)
            </button>
          </div>

          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                {needsFirstRunSetup ? 'FIRST-RUN ADMIN SETUP' : 'SITE ADMIN CONSOLE'}
              </div>
              <h1 className="font-display text-3xl font-extrabold uppercase text-white">
                {needsFirstRunSetup ? 'CLAIM SITE ADMIN' : 'SITE ADMIN SIGN IN'}
              </h1>
            </div>
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
          </div>

          {authError && (
            <div className="mb-4 bg-[#3B0A26] border border-[#E11D74] text-white p-3 rounded text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#E11D74] shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authLoading ? (
            <div className="py-8 text-center text-xs text-slate-300">Loading...</div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {needsFirstRunSetup && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                    Admin Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={loginName}
                    onChange={(e) => setLoginName(e.target.value)}
                    className="w-full bg-[#1C0B50] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                  Admin User ID / Email *
                </label>
                <input
                  type="text"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin"
                  className="w-full bg-[#1C0B50] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                  Password {needsFirstRunSetup ? '(Min. 8 chars)' : ''} *
                </label>
                <input
                  type="password"
                  required
                  minLength={needsFirstRunSetup ? 8 : 1}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-[#1C0B50] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {needsFirstRunSetup ? 'CLAIM SITE ADMIN >>' : 'SIGN IN >>'}
              </button>
            </form>
          )}
        </div>

        <div className="text-center text-xs text-slate-400">
          MIG BIZCON 2027 · Site Admin &amp; Delegate Governance
        </div>
      </div>
    );
  }

  // ==========================================================================
  // RENDER 2: AUTHENTICATED SITE ADMIN WORKSPACE
  // ==========================================================================
  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    roles: AdminRole[];
  }[] = [
      {
        id: 'REGISTRATIONS',
        label: 'Attendees & .XLSX',
        icon: <Users className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'MIG_MEMBERS',
        label: 'MIG Members',
        icon: <ShieldCheck className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'REFERRALS',
        label: 'Referrals',
        icon: <Tags className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'GROUP_BOOKINGS',
        label: 'Group Booking',
        icon: <Users className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'EXPO',
        label: 'Expo',
        icon: <Building2 className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'VM',
        label: 'Ventures & Mentors',
        icon: <FileText className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'CALENDAR_WORKSHOPS',
        label: 'Dynamic Calendar & Workshops',
        icon: <Calendar className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'CHECKIN_SCANNER',
        label: 'QR Scan In',
        icon: <QrCode className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF'],
      },
      {
        id: 'ANALYTICS',
        label: 'Analytics',
        icon: <BarChart3 className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'CATEGORIES',
        label: 'Pricing & Categories',
        icon: <Tags className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'EVENT_CMS',
        label: 'Site Content & Logos',
        icon: <FileText className="w-4 h-4" />,
        roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
      },
      {
        id: 'PAYMENT_GATEWAY',
        label: 'CCAvenue',
        icon: <CreditCard className="w-4 h-4" />,
        roles: ['SUPER_ADMIN'],
      },
      {
        id: 'USERS_AUDIT',
        label: 'Roles & Audit',
        icon: <ShieldCheck className="w-4 h-4" />,
        roles: ['SUPER_ADMIN'],
      },
    ];

  const permittedNavItems = navItems.filter((item) =>
    item.roles.includes(currentUser.role)
  );

  return (
    <div className="min-h-screen bg-[#0D0526] text-white flex flex-col">
      {/* Top Admin Header */}
      <header className="bg-[#160840] border-b border-[#00AEEF]/35 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
          <div className="border-l border-white/15 pl-4">
            <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
              SITE ADMIN · CONTENT, CALENDAR &amp; ATTENDEES
            </div>
            <div className="text-xs font-bold text-white">
              {currentUser.name} ·{' '}
              <span className="text-[#CCFF00] font-mono">{currentUser.role}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToPublicSite}
            className="px-3.5 py-1.5 bg-[#220E5E] hover:bg-[#2C1478] text-xs font-bold uppercase tracking-wider rounded border border-[#00AEEF]/40"
          >
            View Live Website
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#3B0A26] hover:bg-[#520E35] text-xs font-bold uppercase tracking-wider rounded border border-[#E11D74]"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="bg-[#120634] border-b border-white/10 px-4 sm:px-6 overflow-x-auto">
        <div className="flex items-center gap-1 py-2">
          {permittedNavItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigateAdminTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors ${activeTab === tab.id
                  ? 'bg-[#00AEEF] text-[#0B0426]'
                  : 'text-slate-300 hover:bg-[#1D0B4F] hover:text-white'
                }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {toastMessage && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 mt-4">
          <div className="bg-[#0B2E38] border border-[#00AEEF] text-white px-4 py-2.5 rounded text-xs flex items-center justify-between">
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage('')}
              className="underline text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* ================================================================= */}
        {/* TAB 1: ATTENDEES LIST, FILTERS, QR SCAN IN, DOSSIER & .XLSX       */}
        {/* ================================================================= */}
        {activeTab === 'REGISTRATIONS' && (
          <div className="space-y-5">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                    ATTENDEE DIRECTORY · FILTERS, QR SCAN &amp; EXCEL EXPORT
                  </div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    ATTENDEES ({regTotal})
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Active Quick-Scan Target Scope */}
                  <div className="flex items-center gap-1.5 bg-[#120636] border border-[#00AEEF]/40 rounded px-2.5 py-1.5 text-xs">
                    <QrCode className="w-3.5 h-3.5 text-[#CCFF00]" />
                    <span className="text-slate-300 font-mono text-[11px]">Scan Target:</span>
                    <select
                      value={quickScanSessionId}
                      onChange={(e) => setQuickScanSessionId(e.target.value)}
                      className="bg-transparent text-white font-bold focus:outline-none max-w-[210px]"
                    >
                      <option value="OVERALL" className="bg-[#120636]">
                        Overall Event ({quickScanDay})
                      </option>
                      {sessionsList.map((s) => (
                        <option key={s.id} value={s.id} className="bg-[#120636]">
                          [{s.day_date.slice(-2)} Jan · {s.time_label}] {s.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigateAdminTab('CHECKIN_SCANNER')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#231060] hover:bg-[#2E167A] text-[#00AEEF] border border-[#00AEEF]/40 font-bold text-xs uppercase rounded"
                  >
                    <QrCode className="w-3.5 h-3.5" /> Open Camera QR Scanner
                  </button>

                  <button
                    type="button"
                    onClick={exportGstReportXlsx}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> GST Excel (.XLSX)
                  </button>

                  <button
                    type="button"
                    onClick={exportRegistrationsXlsx}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export .XLSX
                  </button>
                </div>
              </div>

              {/* Comprehensive Filters: Search, Category, Time Booked, Status, State, Workshop Preference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
                <div className="relative">
                  <input
                    type="text"
                    value={regSearch}
                    onChange={(e) => setRegSearch(e.target.value)}
                    placeholder="Search name, email, phone, company, ID..."
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 pr-7 text-white"
                  />
                  {regSearch && (
                    <button
                      type="button"
                      onClick={() => setRegSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={regCategoryFilter}
                  onChange={(e) => setRegCategoryFilter(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={regTimeBookedFilter}
                  onChange={(e) => setRegTimeBookedFilter(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="">Time Booked: All Time</option>
                  <option value="TODAY">Booked Today</option>
                  <option value="LAST_24H">Last 24 Hours</option>
                  <option value="LAST_7D">Last 7 Days</option>
                  <option value="LAST_30D">Last 30 Days</option>
                </select>

                <select
                  value={regStatusFilter}
                  onChange={(e) => setRegStatusFilter(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="">All Statuses</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="PENDING_PAYMENT">Pending Payment</option>
                  <option value="FAILED">Failed</option>
                  <option value="REFUNDED">Refunded</option>
                </select>

                <select
                  value={regStateFilter}
                  onChange={(e) => setRegStateFilter(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="">All States</option>
                  {INDIAN_STATES_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                <select
                  value={regSessionFilter}
                  onChange={(e) => setRegSessionFilter(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="">All Session Preferences</option>
                  {sessionsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.track_name}: {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Attendees Table */}
            <div className="bg-[#160840] border border-white/15 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#1D0C50] border-b border-white/15 text-slate-300 font-mono uppercase">
                    {[
                      { key: 'registration_number', label: 'Pass ID' },
                      { key: 'full_name', label: 'Attendee' },
                      { key: 'company', label: 'Company & City' },
                      { key: 'locked_fee_inr', label: 'Category & Fee' },
                      { key: 'created_at', label: 'Time Booked' },
                      { key: 'registration_status', label: 'Status & Scans' },
                    ].map((col) => {
                      const active = regSortBy === col.key;
                      return (
                        <th key={col.key} className="py-3 px-4 select-none">
                          <button
                            type="button"
                            onClick={() => toggleRegSort(col.key)}
                            className={`inline-flex items-center gap-1 uppercase font-mono hover:text-white cursor-pointer ${
                              active ? 'text-[#00AEEF] font-bold' : ''
                            }`}
                          >
                            <span>{col.label}</span>
                            <span className="text-[10px]">
                              {active ? (regSortDir === 'asc' ? '▲' : '▼') : '⇅'}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {registrationsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No attendees match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    registrationsList.map((r) => {
                      const isCheckedIntoTarget = (r.attendance || []).some(
                        (a: any) =>
                          (a.session_id || 'OVERALL') === quickScanSessionId
                      );

                      return (
                        <tr key={r.id} className="hover:bg-[#1C0B4E]/50">
                          <td className="py-3 px-4 font-mono font-bold text-[#CCFF00] tabular-nums">
                            {r.registration_number || 'PENDING'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              {r.profile_image_data && (
                                <img
                                  src={r.profile_image_data}
                                  alt={r.full_name}
                                  className="w-8 h-8 rounded object-cover border border-[#00AEEF] shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-bold text-white">{r.full_name}</div>
                                <div className="text-slate-300">{r.email}</div>
                                <div className="font-mono text-slate-400 tabular-nums">
                                  {r.phone}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-white">{r.company}</div>
                            <div className="text-slate-300">{r.designation}</div>
                            <div className="text-[#00AEEF]">
                              {r.city}, {r.state}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">
                              {r.category_name_snapshot}
                            </div>
                            <div className="font-mono text-sm font-bold text-[#CCFF00] tabular-nums">
                              ₹{Number(r.locked_fee_inr).toLocaleString('en-IN')}
                            </div>
                            {Boolean(r.interested_mig_national_membership) && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#00AEEF]/20 text-[#00AEEF] font-mono text-[10px] font-bold uppercase">
                                MIG Nat. Interest: YES
                              </span>
                            )}
                            {Boolean(r.interested_business_expo) && (
                              <span className="inline-block mt-1 ml-1 px-1.5 py-0.5 rounded bg-[#CCFF00]/20 text-[#CCFF00] font-mono text-[10px] font-bold uppercase">
                                Expo: {r.expo_stall_status || 'PENDING'}
                              </span>
                            )}
                            {r.referral_code && (
                              <div className="text-[10px] font-mono text-slate-300 mt-0.5">
                                Ref: {r.referral_code}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-300 tabular-nums">
                            {new Date(r.created_at).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                            <div className="text-slate-400">
                              {new Date(r.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <div
                              className={`font-bold ${r.registration_status === 'CONFIRMED'
                                  ? 'text-[#22C55E]'
                                  : r.registration_status === 'CANCELLED'
                                    ? 'text-[#E11D74]'
                                    : 'text-[#F59E0B]'
                                }`}
                            >
                              {r.registration_status}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Scans: {(r.attendance || []).length} · Prefs:{' '}
                              {(r.selected_sessions || []).length}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => void handleViewAttendee(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#231060] hover:bg-[#311682] text-[#00AEEF] rounded border border-[#00AEEF]/40 font-bold cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>

                            {(r.registration_status !== 'CONFIRMED' || r.payment_status !== 'PAID') &&
                              r.registration_status !== 'CANCELLED' &&
                              r.opaque_qr_token && (
                                <button
                                  type="button"
                                  onClick={() => generateAndCopyPayLink(r)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1B0A4E] hover:bg-[#27116E] text-[#CCFF00] rounded border border-[#CCFF00]/40 font-bold cursor-pointer"
                                  title="Generate & Copy Fresh Payment Link"
                                >
                                  <CreditCard className="w-3.5 h-3.5" /> Copy Link
                                </button>
                              )}

                            <button
                              type="button"
                              onClick={() => setEditingParticipant({ ...r })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1D0C50] hover:bg-[#2B1275] text-white rounded border border-white/20 font-bold cursor-pointer"
                              title="Edit Participant"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteParticipant(r)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#3B0A26] hover:bg-[#520E35] text-[#FDA4AF] rounded border border-[#E11D74]/40 font-bold cursor-pointer"
                              title="Delete Participant"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>

                            {currentUser?.role === 'SUPER_ADMIN' &&
                              (r.registration_status !== 'CONFIRMED' || r.payment_status !== 'PAID') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setManualConfirmTarget(r);
                                    setManualConfirmReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#092E20] hover:bg-[#0f4531] text-[#22C55E] rounded border border-[#22C55E]/50 font-bold cursor-pointer"
                                  title="Manually Confirm Payment (Super Admin Only)"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Paid
                                </button>
                              )}

                            {r.registration_status === 'CONFIRMED' &&
                              r.payment_status === 'PAID' && (
                                <>
                                  {r.opaque_qr_token && (
                                    <a
                                      href={`/api/tickets/${encodeURIComponent(r.opaque_qr_token)}/pass.pdf`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={`MIG_BIZCON_2027_${r.registration_number || 'Pass'}_Pass.pdf`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#00AEEF]/15 hover:bg-[#00AEEF]/30 text-[#00AEEF] rounded border border-[#00AEEF]/40 font-bold"
                                      title="Download Attendee Pass (PDF)"
                                    >
                                      <Download className="w-3.5 h-3.5" /> Pass
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleQuickScanAttendee(r)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-bold cursor-pointer ${isCheckedIntoTarget
                                        ? 'bg-[#092E20] text-[#22C55E] border border-[#22C55E]/40'
                                        : 'bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426]'
                                      }`}
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    {isCheckedIntoTarget ? 'Scanned' : 'Scan In'}
                                  </button>
                                </>
                              )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#160840] border border-[#00AEEF]/30 rounded-lg px-4 py-3 text-xs">
              <div className="font-mono text-slate-300">
                {loadingRegistrations ? (
                  <span className="text-[#00AEEF]">Loading page {regPage}...</span>
                ) : regTotal === 0 ? (
                  'Showing 0 of 0 attendees'
                ) : (
                  <>
                    Showing{' '}
                    <strong className="text-white">{(regPage - 1) * 25 + 1}</strong>–
                    <strong className="text-white">
                      {Math.min(regPage * 25, regTotal)}
                    </strong>{' '}
                    of <strong className="text-[#CCFF00]">{regTotal}</strong> attendees
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={regPage <= 1 || loadingRegistrations}
                  onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-[#120636] hover:bg-[#1E0C54] disabled:opacity-40 border border-white/20 text-white font-bold rounded cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-mono text-slate-200 px-2">
                  Page <strong className="text-[#00AEEF]">{regPage}</strong> / {regTotalPages}
                </span>
                <button
                  type="button"
                  disabled={regPage >= regTotalPages || loadingRegistrations}
                  onClick={() => setRegPage((p) => Math.min(regTotalPages, p + 1))}
                  className="px-3 py-1.5 bg-[#120636] hover:bg-[#1E0C54] disabled:opacity-40 border border-white/20 text-white font-bold rounded cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1B: MIG MEMBERS DIRECTORY (UPLOAD .XLSX/.CSV & CRUD)          */}
        {/* ================================================================= */}
        {activeTab === 'MIG_MEMBERS' && (
          <div className="space-y-5">
            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    MIG MEMBERS DIRECTORY ({migMembersList.length})
                  </h2>
                  <p className="text-xs text-slate-300">
                    Columns: Sr. No. | Membership No. | First Name | Last Name | Mobile Number
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadMigMembersTemplate}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F0D54] hover:bg-[#2B1275] border border-[#00AEEF]/40 text-[#00AEEF] font-bold text-xs uppercase rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Format (.XLSX)
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {importingMigMembers ? 'Importing...' : 'Upload .XLSX / .CSV'}
                    <input
                      type="file"
                      accept=".xlsx,.csv"
                      onChange={handleUploadMigMembersFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Add Single Member On The Fly */}
              <form
                onSubmit={handleAddMigMember}
                className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 pt-3 border-t border-white/10 text-xs"
              >
                <input
                  type="text"
                  placeholder="Sr. No."
                  value={newMigMember.sr_no}
                  onChange={(e) => setNewMigMember({ ...newMigMember, sr_no: e.target.value })}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Membership No. *"
                  value={newMigMember.membership_no}
                  onChange={(e) => setNewMigMember({ ...newMigMember, membership_no: e.target.value })}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                />
                <input
                  type="text"
                  required
                  placeholder="First Name *"
                  value={newMigMember.first_name}
                  onChange={(e) => setNewMigMember({ ...newMigMember, first_name: e.target.value })}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Last Name *"
                  value={newMigMember.last_name}
                  onChange={(e) => setNewMigMember({ ...newMigMember, last_name: e.target.value })}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Mobile Number"
                  value={newMigMember.mobile_number}
                  onChange={(e) => setNewMigMember({ ...newMigMember, mobile_number: e.target.value })}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold uppercase rounded cursor-pointer inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </form>

              <input
                type="text"
                value={migMemberSearch}
                onChange={(e) => setMigMemberSearch(e.target.value)}
                placeholder="Search by membership no., name, or mobile..."
                className="w-full sm:max-w-md bg-[#120636] border border-white/20 rounded px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C0B50] text-slate-300 font-mono uppercase">
                  <tr>
                    <th className="py-3 px-4">Sr. No.</th>
                    <th className="py-3 px-4">Membership No.</th>
                    <th className="py-3 px-4">First Name</th>
                    <th className="py-3 px-4">Last Name</th>
                    <th className="py-3 px-4">Mobile Number</th>
                    <th className="py-3 px-4">Redemptions (Max 4)</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {migMembersList
                    .filter((m) => {
                      const q = migMemberSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        m.membership_no.toLowerCase().includes(q) ||
                        m.first_name.toLowerCase().includes(q) ||
                        m.last_name.toLowerCase().includes(q) ||
                        m.mobile_number.toLowerCase().includes(q)
                      );
                    })
                    .map((m) => (
                      <tr key={m.id} className="hover:bg-[#1D0D52]/60">
                        <td className="py-2.5 px-4 font-mono text-slate-300">{m.sr_no || '—'}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-[#00AEEF]">{m.membership_no}</td>
                        <td className="py-2.5 px-4 text-white font-semibold">{m.first_name}</td>
                        <td className="py-2.5 px-4 text-white font-semibold">{m.last_name}</td>
                        <td className="py-2.5 px-4 font-mono text-slate-300">{m.mobile_number || '—'}</td>
                        <td className="py-2.5 px-4 font-mono">
                          <span className="text-[#CCFF00] font-bold">{m.total_uses ?? 0} / 4</span>
                          <span className="text-slate-400 ml-2">
                            (Member: {m.used_as_member ?? 0} · Ref: {m.used_as_referral ?? 0})
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingMigMember({ ...m })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1D0C50] text-white rounded border border-white/20 font-bold cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMigMember(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#3B0A26] text-[#FDA4AF] rounded border border-[#E11D74]/40 font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            {editingMigMember && (
              <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
                <form
                  onSubmit={handleSaveMigMemberEdit}
                  className="bg-[#14073A] border border-[#00AEEF] rounded-xl max-w-md w-full p-6 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                      Edit MIG Member
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingMigMember(null)}
                      className="text-slate-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Sr. No."
                    value={editingMigMember.sr_no || ''}
                    onChange={(e) => setEditingMigMember({ ...editingMigMember, sr_no: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Membership No."
                    value={editingMigMember.membership_no || ''}
                    onChange={(e) => setEditingMigMember({ ...editingMigMember, membership_no: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                  <input
                    type="text"
                    required
                    placeholder="First Name"
                    value={editingMigMember.first_name || ''}
                    onChange={(e) => setEditingMigMember({ ...editingMigMember, first_name: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Last Name"
                    value={editingMigMember.last_name || ''}
                    onChange={(e) => setEditingMigMember({ ...editingMigMember, last_name: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    placeholder="Mobile Number"
                    value={editingMigMember.mobile_number || ''}
                    onChange={(e) => setEditingMigMember({ ...editingMigMember, mobile_number: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingMigMember(null)}
                      className="px-4 py-2 bg-white/10 text-white rounded font-bold uppercase cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#00AEEF] text-[#0B0426] rounded font-extrabold uppercase cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1C: REFERRALS TRACKING & USAGE TABLE                          */}
        {/* ================================================================= */}
        {activeTab === 'REFERRALS' && (() => {
          const filteredReferrals = referralsList.filter((r) => {
            const q = referralSearch.trim().toLowerCase();
            const cityQ = referralCityFilter.trim().toLowerCase();
            const full = [r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ').toLowerCase();
            if (cityQ && !String(r.city || '').toLowerCase().includes(cityQ)) return false;
            if (!q) return true;
            return (
              full.includes(q) ||
              String(r.referral_code || '').toLowerCase().includes(q) ||
              String(r.referral_member_name || '').toLowerCase().includes(q) ||
              String(r.city || '').toLowerCase().includes(q)
            );
          });
          return (
            <div className="space-y-6">
              {/* Organisation Referral Codes Management */}
              <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                <div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    ORGANISATION REFERRAL CODES ({orgReferralCodes.length})
                  </h2>
                  <p className="text-xs text-slate-300">
                    Create custom referral codes for partner organisations. Enter either Discount % OR Discount Amount (₹).
                  </p>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!authToken) return;
                    setCreatingRefCode(true);
                    try {
                      const res = await fetch('/api/admin/referral-codes', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify({
                          name: refCodeName.trim(),
                          code: refCodeValue.trim(),
                          max_redemptions: Number(refCodeMaxRedemptions || 0),
                          discount_percent: refCodeDiscountPct ? Number(refCodeDiscountPct) : 0,
                          discount_amount_inr: refCodeDiscountAmt ? Number(refCodeDiscountAmt) : 0,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        showToast(data.error || 'Failed to create referral code.');
                      } else {
                        setRefCodeName('');
                        setRefCodeValue('');
                        setRefCodeMaxRedemptions('10');
                        setRefCodeDiscountPct('');
                        setRefCodeDiscountAmt('');
                        showToast('Organisation referral code created!');
                        await loadReferrals();
                      }
                    } finally {
                      setCreatingRefCode(false);
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
                >
                  <input
                    type="text"
                    required
                    value={refCodeName}
                    onChange={(e) => setRefCodeName(e.target.value)}
                    placeholder="Organisation Name *"
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    required
                    value={refCodeValue}
                    onChange={(e) => setRefCodeValue(e.target.value.toUpperCase())}
                    placeholder="Code (e.g. FICCI25) *"
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono uppercase"
                  />
                  <input
                    type="number"
                    min={1}
                    required
                    value={refCodeMaxRedemptions}
                    onChange={(e) => setRefCodeMaxRedemptions(e.target.value)}
                    placeholder="Max. Redemptions *"
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    step="0.5"
                    value={refCodeDiscountPct}
                    onChange={(e) => {
                      setRefCodeDiscountPct(e.target.value);
                      if (e.target.value) setRefCodeDiscountAmt('');
                    }}
                    placeholder="Discount % (or Amt)"
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    max={6000}
                    value={refCodeDiscountAmt}
                    onChange={(e) => {
                      setRefCodeDiscountAmt(e.target.value);
                      if (e.target.value) setRefCodeDiscountPct('');
                    }}
                    placeholder="Discount ₹ (or %)"
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                  <button
                    type="submit"
                    disabled={creatingRefCode}
                    className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold uppercase rounded cursor-pointer disabled:opacity-60"
                  >
                    {creatingRefCode ? 'Saving...' : '+ Add Code'}
                  </button>
                </form>

                {orgReferralCodes.length > 0 && (
                  <div className="overflow-x-auto border border-white/10 rounded">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#1C0B50] text-slate-300 font-mono uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Name</th>
                          <th className="py-2.5 px-3">Code</th>
                          <th className="py-2.5 px-3">Discount</th>
                          <th className="py-2.5 px-3">Redemptions</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {orgReferralCodes.map((oc) => (
                          <tr key={oc.id} className="hover:bg-[#1D0D52]/60">
                            <td className="py-2.5 px-3 font-bold text-white">{oc.name}</td>
                            <td className="py-2.5 px-3 font-mono font-bold text-[#00AEEF]">{oc.code}</td>
                            <td className="py-2.5 px-3 font-mono text-[#CCFF00]">
                              {Number(oc.discount_percent) > 0
                                ? `${oc.discount_percent}% OFF`
                                : `₹${Number(oc.discount_amount_inr || 0).toLocaleString('en-IN')} OFF`}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-white">
                              {oc.used_count} / {oc.max_redemptions}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await fetch(`/api/admin/referral-codes/${oc.id}`, {
                                    method: 'DELETE',
                                    headers: { Authorization: `Bearer ${authToken}` },
                                  });
                                  if (res.ok) {
                                    showToast('Referral code deleted.');
                                    await loadReferrals();
                                  }
                                }}
                                className="p-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                                title="Delete referral code"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    REFERRAL CODE USAGE ({filteredReferrals.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => exportReferralsXlsx(filteredReferrals)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Referrals .XLSX
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <input
                    type="text"
                    value={referralSearch}
                    onChange={(e) => setReferralSearch(e.target.value)}
                    placeholder="Search name, referral code, or MIG member..."
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    value={referralCityFilter}
                    onChange={(e) => setReferralCityFilter(e.target.value)}
                    placeholder="Filter by city..."
                    className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1C0B50] text-slate-300 font-mono uppercase">
                    <tr>
                      <th className="py-3 px-4">Name (F+M+L)</th>
                      <th className="py-3 px-4">City</th>
                      <th className="py-3 px-4">Date of Booking</th>
                      <th className="py-3 px-4">Referral Code</th>
                      <th className="py-3 px-4">MIG Member</th>
                      <th className="py-3 px-4">No. of Referrals</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredReferrals.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          No referrals recorded yet.
                        </td>
                      </tr>
                    ) : (
                      filteredReferrals.map((r) => (
                        <tr key={r.id} className="hover:bg-[#1D0D52]/60">
                          <td className="py-3 px-4 font-bold text-white">
                            {[r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ') || r.full_name}
                          </td>
                          <td className="py-3 px-4 text-slate-200">{r.city}</td>
                          <td className="py-3 px-4 font-mono text-slate-300">
                            {new Date(r.created_at).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#00AEEF]">
                            {r.referral_code}
                          </td>
                          <td className="py-3 px-4 text-white">{r.referral_member_name || '—'}</td>
                          <td className="py-3 px-4 font-mono font-bold text-[#CCFF00]">
                            {r.no_of_referrals} / {r.max_redemptions || 4}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* ================================================================= */}
        {/* TAB 1D: GROUP BOOKING LINKS, CREDENTIALS & MEMBER COUNTS          */}
        {/* ================================================================= */}
        {activeTab === 'GROUP_BOOKINGS' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
              <div>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  CREATE GROUP BOOKING LINK
                </h2>
                <p className="text-xs text-slate-300">
                  Generate a dedicated booking link for corporate/group bookers (20–39 seats: 10% off · 40+ seats: 15% off).
                </p>
              </div>
              <form onSubmit={handleCreateGroupBooking} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={gbGroupName}
                  onChange={(e) => setGbGroupName(e.target.value)}
                  placeholder="Group Booking Name *"
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="text"
                  required
                  value={gbBookerName}
                  onChange={(e) => setGbBookerName(e.target.value)}
                  placeholder="Booker Full Name *"
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <div className="flex items-stretch bg-[#120636] border border-white/20 rounded overflow-hidden">
                  <span className="px-2.5 py-2 bg-[#190A47] border-r border-white/20 text-[#00AEEF] font-mono font-bold select-none flex items-center">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={gbBookerPhone}
                    onChange={(e) => {
                      const d = e.target.value.replace(/\D/g, '');
                      const clean =
                        d.length > 10 && d.startsWith('91')
                          ? d.slice(2, 12)
                          : d.length > 10 && d.startsWith('0')
                            ? d.slice(1, 11)
                            : d.slice(0, 10);
                      setGbBookerPhone(clean);
                    }}
                    placeholder="Booker Phone *"
                    className="w-full bg-transparent px-3 py-2 text-white font-mono focus:outline-none"
                  />
                </div>
                <input
                  type="email"
                  required
                  value={gbBookerEmail}
                  onChange={(e) => setGbBookerEmail(e.target.value)}
                  placeholder="Booker Email *"
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <button
                  type="submit"
                  disabled={creatingGroupBooking}
                  className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold uppercase rounded cursor-pointer disabled:opacity-60"
                >
                  {creatingGroupBooking ? 'Creating...' : '+ Create Link'}
                </button>
              </form>
            </div>

            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1C0B50] text-slate-300 font-mono uppercase">
                  <tr>
                    <th className="py-3 px-4">Group &amp; Booker</th>
                    <th className="py-3 px-4">Booking Link</th>
                    <th className="py-3 px-4">Seats &amp; Pricing</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Portal Credentials</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {groupBookingsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        No group booking links created yet.
                      </td>
                    </tr>
                  ) : (
                    groupBookingsList.map((g) => (
                      <tr key={g.id} className="hover:bg-[#1D0D52]/60">
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{g.group_name}</div>
                          <div className="text-slate-300">{g.booker_name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {g.booker_phone} · {g.booker_email}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(g.share_url);
                              showToast('Group booking link copied to clipboard!');
                            }}
                            className="px-2.5 py-1.5 bg-[#120636] border border-[#00AEEF]/50 text-[#00AEEF] rounded font-mono text-[11px] hover:bg-[#00AEEF]/10 cursor-pointer"
                          >
                            Copy Booking Link
                          </button>
                        </td>
                        <td className="py-3 px-4">
                          {g.member_count > 0 ? (
                            <div>
                              <div className="font-bold text-white">{g.member_count} seats ({g.discount_percent}% off)</div>
                              <div className="font-mono text-[#CCFF00]">
                                ₹{Number(g.total_payable_inr || 0).toLocaleString('en-IN')} incl. GST
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Not selected yet</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${g.payment_status === 'PAID'
                                ? 'bg-[#22C55E]/20 text-[#22C55E]'
                                : 'bg-amber-500/20 text-amber-300'
                              }`}
                          >
                            {g.payment_status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {g.payment_status === 'PAID' && g.portal_username ? (
                            <div className="space-y-0.5 text-[11px]">
                              <div className="text-white">
                                ID: <span className="text-[#00AEEF] font-bold">{g.portal_username}</span>
                              </div>
                              <div className="text-white">
                                PW: <span className="text-[#CCFF00] font-bold">{g.portal_password}</span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Issued on payment</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-[#CCFF00]">
                          {g.registered_count} / {g.member_count || 0}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {g.registered_count === 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await fetch(`/api/admin/group-bookings/${g.id}`, {
                                  method: 'DELETE',
                                  headers: { Authorization: `Bearer ${authToken}` },
                                });
                                if (res.ok) {
                                  showToast('Group booking link deleted.');
                                  loadGroupBookings();
                                }
                              }}
                              className="p-1.5 text-rose-400 hover:text-rose-300 cursor-pointer"
                              title="Delete group booking"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#160840] border border-[#00AEEF]/30 rounded-lg px-4 py-3 text-xs">
              <div className="font-mono text-slate-300">
                {loadingRegistrations ? (
                  <span className="text-[#00AEEF]">Loading page {regPage}...</span>
                ) : regTotal === 0 ? (
                  'Showing 0 of 0 attendees'
                ) : (
                  <>
                    Showing{' '}
                    <strong className="text-white">{(regPage - 1) * 25 + 1}</strong>–
                    <strong className="text-white">
                      {Math.min(regPage * 25, regTotal)}
                    </strong>{' '}
                    of <strong className="text-[#CCFF00]">{regTotal}</strong> attendees
                  </>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={regPage <= 1 || loadingRegistrations}
                  onClick={() => setRegPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 bg-[#120636] hover:bg-[#1E0C54] disabled:opacity-40 border border-white/20 text-white font-bold rounded cursor-pointer"
                >
                  Previous
                </button>
                <span className="font-mono text-slate-200 px-2">
                  Page <strong className="text-[#00AEEF]">{regPage}</strong> / {regTotalPages}
                </span>
                <button
                  type="button"
                  disabled={regPage >= regTotalPages || loadingRegistrations}
                  onClick={() => setRegPage((p) => Math.min(regTotalPages, p + 1))}
                  className="px-3 py-1.5 bg-[#120636] hover:bg-[#1E0C54] disabled:opacity-40 border border-white/20 text-white font-bold rounded cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 1F: BUSINESS EXPO STALL ALLOTMENT (9TH JANUARY 2027)          */}
        {/* ================================================================= */}
        {activeTab === 'EXPO' && (() => {
          const pendingList = expoRequests.filter((r) => r.expo_stall_status === 'PENDING');
          const allottedList = expoRequests.filter((r) => r.expo_stall_status === 'ALLOTTED');
          const filtered = expoRequests.filter((r) => {
            const ind = String(r.industry || 'Other').trim() || 'Other';
            return expoIndustryFilter === 'ALL' || ind === expoIndustryFilter;
          });

          const groupedByIndustry: Record<string, any[]> = {};
          for (const reqItem of filtered) {
            const ind = String(reqItem.industry || 'Other').trim() || 'Other';
            if (!groupedByIndustry[ind]) groupedByIndustry[ind] = [];
            groupedByIndustry[ind].push(reqItem);
          }

          return (
            <div className="space-y-6">
              <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                      BUSINESS EXPO STALLS · 9TH JAN 2027
                    </h2>
                    <p className="text-xs text-slate-300">
                      8×8 ft stalls grouped by industry · {expoReservedVmStalls} stalls reserved open for Ventures &amp; Mentors finalists.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono text-xs">
                    <div className="bg-[#120636] border border-amber-400/40 rounded px-3 py-2">
                      <span className="text-slate-400">Pending:</span>{' '}
                      <strong className="text-amber-300">{pendingList.length}</strong>
                    </div>
                    <div className="bg-[#120636] border border-[#22C55E]/40 rounded px-3 py-2">
                      <span className="text-slate-400">Allotted:</span>{' '}
                      <strong className="text-[#22C55E]">{allottedList.length}</strong>
                    </div>
                    <div className="bg-[#120636] border border-[#00AEEF]/40 rounded px-3 py-2">
                      <span className="text-slate-400">V&amp;M Reserved:</span>{' '}
                      <strong className="text-[#00AEEF]">{expoReservedVmStalls}</strong>
                    </div>
                  </div>
                </div>

                {/* Industry Counts Bar */}
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpoIndustryFilter('ALL')}
                    className={`px-3 py-1.5 rounded font-mono font-bold cursor-pointer ${expoIndustryFilter === 'ALL'
                        ? 'bg-[#00AEEF] text-[#0B0426]'
                        : 'bg-[#120636] text-slate-300 border border-white/15'
                      }`}
                  >
                    All Industries ({pendingList.length + allottedList.length})
                  </button>
                  {Object.entries(expoIndustryCounts)
                    .sort((a, b) => b[1].total - a[1].total)
                    .map(([ind, counts]) => (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setExpoIndustryFilter(ind)}
                        className={`px-3 py-1.5 rounded font-mono font-bold cursor-pointer ${expoIndustryFilter === ind
                            ? 'bg-[#CCFF00] text-[#0B0426]'
                            : 'bg-[#120636] text-slate-200 border border-white/15 hover:border-[#00AEEF]'
                          }`}
                      >
                        {ind}: {counts.allotted} allotted · {counts.pending} pending
                      </button>
                    ))}
                </div>
              </div>

              {Object.keys(groupedByIndustry).length === 0 ? (
                <div className="bg-[#160840] border border-white/15 rounded-lg p-10 text-center text-xs text-slate-400">
                  No Business Expo stall requests yet.
                </div>
              ) : (
                Object.entries(groupedByIndustry)
                  .sort((a, b) => a[0].localeCompare(b[0]))
                  .map(([industryName, items]) => {
                    const indCounts = expoIndustryCounts[industryName] || {
                      total: 0,
                      pending: 0,
                      allotted: 0,
                    };
                    return (
                      <div
                        key={industryName}
                        className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg overflow-hidden"
                      >
                        <div className="bg-[#1C0B50] px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                          <div className="font-display text-xl font-extrabold uppercase text-white">
                            {industryName}
                          </div>
                          <div className="text-xs font-mono text-[#CCFF00]">
                            {indCounts.allotted} Allotted · {indCounts.pending} Pending
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-[#120636] text-slate-400 font-mono uppercase">
                              <tr>
                                <th className="py-2.5 px-4">Requestor &amp; Personal Details</th>
                                <th className="py-2.5 px-4">Company &amp; Role</th>
                                <th className="py-2.5 px-4">Pass Status</th>
                                <th className="py-2.5 px-4">Stall Status</th>
                                <th className="py-2.5 px-4 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/10">
                              {items.map((r) => (
                                <tr key={r.id} className="hover:bg-[#1D0D52]/60">
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-white">{r.full_name}</div>
                                    <div className="font-mono text-[11px] text-slate-300">
                                      {r.email} · {r.phone}
                                    </div>
                                    <div className="text-[11px] text-[#00AEEF]">
                                      {r.city}, {r.state}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="font-bold text-white">{r.company}</div>
                                    <div className="text-slate-300">{r.designation}</div>
                                  </td>
                                  <td className="py-3 px-4 font-mono text-[11px]">
                                    <div className="text-white">{r.registration_number || 'PENDING'}</div>
                                    <div className="text-slate-400">
                                      {r.registration_status} / {r.payment_status}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${r.expo_stall_status === 'ALLOTTED'
                                          ? 'bg-[#22C55E]/20 text-[#22C55E]'
                                          : r.expo_stall_status === 'REJECTED'
                                            ? 'bg-rose-500/20 text-rose-300'
                                            : 'bg-amber-500/20 text-amber-300'
                                        }`}
                                    >
                                      {r.expo_stall_status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                                    {r.expo_stall_status !== 'ALLOTTED' && (
                                      <button
                                        type="button"
                                        disabled={decidingExpoId === r.id}
                                        onClick={() => handleExpoDecision(r.id, 'ALLOTTED')}
                                        className="px-3 py-1.5 bg-[#22C55E] hover:bg-[#16A34A] text-[#0B0426] font-extrabold rounded uppercase cursor-pointer disabled:opacity-50"
                                      >
                                        Allot Stall
                                      </button>
                                    )}
                                    {r.expo_stall_status !== 'REJECTED' && (
                                      <button
                                        type="button"
                                        disabled={decidingExpoId === r.id}
                                        onClick={() => handleExpoDecision(r.id, 'REJECTED')}
                                        className="px-3 py-1.5 bg-[#3B0A26] hover:bg-[#520E35] text-[#FDA4AF] border border-[#E11D74]/40 font-bold rounded uppercase cursor-pointer disabled:opacity-50"
                                      >
                                        Reject
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          );
        })()}

        {/* ================================================================= */}
        {/* TAB 1E: VENTURES & MENTORS (APPLICATIONS SCREENING & CMS)         */}
        {/* ================================================================= */}
        {activeTab === 'VM' && (() => {
          const filteredApps = vmApps
            .filter((a) => (vmSectionFilter === 'ALL' ? true : a.section_key === vmSectionFilter))
            .filter((a) => (vmStatusFilter === 'ALL' ? true : a.screening_status === vmStatusFilter))
            .sort((a, b) => a.section_label.localeCompare(b.section_label) || b.created_at.localeCompare(a.created_at));

          return (
            <div className="space-y-6">
              <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    VENTURES &amp; MENTORS ({vmApps.length} APPLICATIONS)
                  </h2>
                  <p className="text-xs text-slate-300">
                    Sort applications by section, record jury screening decisions, and edit V&amp;M details, jury &amp; 15-question sets.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const headers = [
                        'Ref',
                        'Track',
                        'Applicant Name',
                        'Venture Name',
                        'Role',
                        'City',
                        'Phone',
                        'Email',
                        'Website / LinkedIn',
                        'Pitch / Video Link',
                        'Screening Status',
                        'Screening Notes',
                        'Submitted At',
                      ];
                      const maxQ = Math.max(0, ...filteredApps.map((a) => (a.answers || []).length));
                      for (let i = 0; i < maxQ; i++) {
                        headers.push(`Q${i + 1}`);
                      }
                      const rows = filteredApps.map((a) => {
                        const base = [
                          a.application_ref,
                          a.section_label,
                          a.full_name,
                          a.venture_name,
                          a.current_role,
                          a.city,
                          a.phone,
                          a.email,
                          a.website_or_linkedin || '',
                          a.media_link || '',
                          a.screening_status,
                          a.screening_notes || '',
                          a.created_at,
                        ];
                        for (let i = 0; i < maxQ; i++) {
                          const qa = (a.answers || [])[i];
                          base.push(qa ? `${qa.question}: ${qa.answer}` : '');
                        }
                        return base;
                      });
                      downloadExcelXlsx('VM_Applications', 'V&M Applications', headers, rows);
                    }}
                    disabled={filteredApps.length === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#22C55E] hover:bg-[#34D369] disabled:opacity-50 text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    <Download className="w-4 h-4" /> Export Excel ({filteredApps.length})
                  </button>
                  <div className="inline-flex bg-[#120636] border border-[#00AEEF]/40 p-1 rounded gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setVmSubTab('APPLICATIONS');
                        navigateAdminTab('VM', 'applications');
                      }}
                      className={`px-4 py-2 text-xs font-extrabold uppercase rounded cursor-pointer ${vmSubTab === 'APPLICATIONS' ? 'bg-[#00AEEF] text-[#0B0426]' : 'text-slate-300 hover:text-white'
                        }`}
                    >
                      Applications &amp; Screening
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setVmSubTab('CONFIG');
                        navigateAdminTab('VM', 'config');
                      }}
                      className={`px-4 py-2 text-xs font-extrabold uppercase rounded cursor-pointer ${vmSubTab === 'CONFIG' ? 'bg-[#CCFF00] text-[#0B0426]' : 'text-slate-300 hover:text-white'
                        }`}
                    >
                      Edit Details &amp; Questions
                    </button>
                  </div>
                </div>
              </div>

              {vmSubTab === 'APPLICATIONS' ? (
                <div className="space-y-4">
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-bold">
                      Track: New Business Idea (Startups)
                    </div>
                    <select
                      value={vmStatusFilter}
                      onChange={(e) => setVmStatusFilter(e.target.value)}
                      className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    >
                      <option value="ALL">All Screening Statuses</option>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="SHORTLISTED">Shortlisted</option>
                      <option value="SELECTED_FINALIST">Selected Finalist</option>
                      <option value="NOT_SELECTED">Not Selected</option>
                    </select>
                  </div>

                  <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#1C0B50] text-slate-300 font-mono uppercase">
                        <tr>
                          <th className="py-3 px-4">Ref</th>
                          <th className="py-3 px-4">Section</th>
                          <th className="py-3 px-4">Applicant &amp; Venture</th>
                          <th className="py-3 px-4">City</th>
                          <th className="py-3 px-4">Screening</th>
                          <th className="py-3 px-4 text-right">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {filteredApps.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-slate-400">
                              No V&amp;M applications found for the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredApps.map((app) => (
                            <tr key={app.id} className="hover:bg-[#1D0D52]/60">
                              <td className="py-3 px-4 font-mono font-bold text-[#CCFF00]">
                                {app.application_ref}
                              </td>
                              <td className="py-3 px-4 font-bold text-[#00AEEF]">
                                {app.section_label}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-white">{app.full_name}</div>
                                <div className="text-slate-300">
                                  {app.venture_name} · {app.current_role}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400">
                                  {app.phone} · {app.email}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-200">{app.city}</td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${app.screening_status === 'SELECTED_FINALIST'
                                      ? 'bg-[#22C55E]/20 text-[#22C55E]'
                                      : app.screening_status === 'SHORTLISTED'
                                        ? 'bg-[#00AEEF]/20 text-[#00AEEF]'
                                        : app.screening_status === 'NOT_SELECTED'
                                          ? 'bg-rose-500/20 text-rose-300'
                                          : 'bg-amber-500/20 text-amber-300'
                                    }`}
                                >
                                  {app.screening_status}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => downloadVmApplicationPdf(app)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#190A47] hover:bg-[#261166] text-[#CCFF00] rounded border border-[#CCFF00]/40 font-bold cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" /> PDF
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVmApp(app);
                                      setVmDecisionStatus(app.screening_status);
                                      setVmDecisionNotes(app.screening_notes || '');
                                    }}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#231060] hover:bg-[#311682] text-[#00AEEF] rounded border border-[#00AEEF]/40 font-bold cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> View
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : vmConfigDraft ? (
                <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-6 space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div className="font-display text-2xl font-extrabold uppercase text-white">
                      EDIT V&amp;M CONTENT, JURY &amp; QUESTIONNAIRE SETS
                    </div>
                    <button
                      type="button"
                      disabled={savingVm}
                      onClick={async () => {
                        setSavingVm(true);
                        try {
                          const res = await fetch('/api/admin/vm-config', {
                            method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${authToken}`,
                            },
                            body: JSON.stringify({ config: vmConfigDraft }),
                          });
                          if (res.ok) {
                            showToast('Ventures & Mentors settings saved!');
                            await loadVmData();
                          } else {
                            showToast('Failed to save V&M settings.');
                          }
                        } finally {
                          setSavingVm(false);
                        }
                      }}
                      className="px-5 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold uppercase rounded cursor-pointer"
                    >
                      {savingVm ? 'Saving...' : 'Save V&M Changes >>'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold uppercase text-slate-300 mb-1">Title</label>
                      <input
                        type="text"
                        value={vmConfigDraft.title}
                        onChange={(e) => setVmConfigDraft({ ...vmConfigDraft, title: e.target.value })}
                        className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold uppercase text-slate-300 mb-1">
                        Final Presentations Schedule
                      </label>
                      <input
                        type="text"
                        value={vmConfigDraft.final_presentations_label}
                        onChange={(e) =>
                          setVmConfigDraft({ ...vmConfigDraft, final_presentations_label: e.target.value })
                        }
                        className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">Purpose</label>
                    <textarea
                      rows={2}
                      value={vmConfigDraft.purpose}
                      onChange={(e) => setVmConfigDraft({ ...vmConfigDraft, purpose: e.target.value })}
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>

                  {/* Startup Questions */}
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    <label className="font-bold uppercase text-[#CCFF00]">
                      Startup Track – New Business Idea ({vmConfigDraft.new_idea_questions.length} Questions)
                    </label>
                    <div className="space-y-2">
                      {vmConfigDraft.new_idea_questions.map((q, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="font-mono text-[#00AEEF] w-6 shrink-0">{idx + 1}.</span>
                          <input
                            type="text"
                            value={q}
                            onChange={(e) => {
                              const next = [...vmConfigDraft.new_idea_questions];
                              next[idx] = e.target.value;
                              setVmConfigDraft({ ...vmConfigDraft, new_idea_questions: next });
                            }}
                            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-1.5 text-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })()}

        {/* ================================================================= */}
        {/* TAB 2: DYNAMIC CALENDAR & CONCURRENT WORKSHOPS CURATION           */}
        {/* ================================================================= */}
        {activeTab === 'CALENDAR_WORKSHOPS' && (
          <div className="space-y-6">
            {/* Calendar Heading Curation Bar */}
            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                    LIVE WEBSITE CALENDAR &amp; CONCURRENT WORKSHOPS
                  </div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    DYNAMIC PROGRAM CURATION
                  </h2>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSession({
                        day_date: calendarDayFilter,
                        slot_id:
                          calendarDayFilter === '2027-01-08'
                            ? 'D1_SLOT_04_CONCURRENT_A'
                            : 'D2_SLOT_03_CONCURRENT_D',
                        time_label: '11:20 AM – 12:05 PM',
                        session_type: 'WORKSHOP',
                        track_name: 'Workshop Track',
                        title: '',
                        speaker: '',
                        venue_room: 'FLAME Workshop Studio',
                        description: '',
                        capacity: 150,
                        sort_order: sessionsList.length + 1,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add Concurrent Workshop / Session
                  </button>
                </div>
              </div>

              {/* Section Title & Subtitle Quick Edit */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-3 border-t border-white/10 text-xs">
                <div className="sm:col-span-5">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Website Calendar Heading
                  </label>
                  <input
                    type="text"
                    value={calendarTitleDraft}
                    onChange={(e) => setCalendarTitleDraft(e.target.value)}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-bold"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Calendar Subheading
                  </label>
                  <input
                    type="text"
                    value={calendarSubtitleDraft}
                    onChange={(e) => setCalendarSubtitleDraft(e.target.value)}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/settings', {
                        method: 'PUT',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify({
                          ...cmsDraft,
                          calendar_title: calendarTitleDraft,
                          calendar_subtitle: calendarSubtitleDraft,
                        }),
                      });
                      if (res.ok) {
                        onPublicDataChanged();
                        showToast('Calendar section title updated across website.');
                      }
                    }}
                    className="w-full py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold uppercase rounded"
                  >
                    Update Heading
                  </button>
                </div>
              </div>
            </div>

            {/* Day Switcher */}
            <div className="flex items-center justify-between">
              <div className="inline-flex bg-[#160840] border border-[#00AEEF]/35 p-1 rounded">
                <button
                  type="button"
                  onClick={() => setCalendarDayFilter('2027-01-08')}
                  className={`px-4 py-1.5 text-xs font-extrabold uppercase rounded transition-colors ${calendarDayFilter === '2027-01-08'
                      ? 'bg-[#00AEEF] text-[#0B0426]'
                      : 'text-slate-300 hover:text-white'
                    }`}
                >
                  Day 1 · Fri, 08 Jan 2027
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarDayFilter('2027-01-09')}
                  className={`px-4 py-1.5 text-xs font-extrabold uppercase rounded transition-colors ${calendarDayFilter === '2027-01-09'
                      ? 'bg-[#00AEEF] text-[#0B0426]'
                      : 'text-slate-300 hover:text-white'
                    }`}
                >
                  Day 2 · Sat, 09 Jan 2027
                </button>
              </div>

              <div className="text-xs font-mono text-slate-300">
                Renaming any workshop or masterclass updates it across the website &amp; QR scanner
              </div>
            </div>

            {/* Session Edit Modal / Panel */}
            {editingSession && (
              <div className="bg-[#1A0B4C] border-2 border-[#CCFF00] rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                    {editingSession.id ? 'EDIT WORKSHOP / SESSION' : 'ADD CONCURRENT WORKSHOP / SESSION'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingSession(null)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Workshop / Session Title *
                    </label>
                    <input
                      type="text"
                      value={editingSession.title || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, title: e.target.value })
                      }
                      placeholder="e.g. AI Agents & Shop-Floor Automation"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Track / Badge Label *
                    </label>
                    <input
                      type="text"
                      value={editingSession.track_name || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, track_name: e.target.value })
                      }
                      placeholder="Workshop Track 1 · AI"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Event Day *
                    </label>
                    <select
                      value={editingSession.day_date || '2027-01-08'}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, day_date: e.target.value })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    >
                      <option value="2027-01-08">Day 1 · 08 Jan 2027</option>
                      <option value="2027-01-09">Day 2 · 09 Jan 2027</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Time Slot Group ID (Same ID = Concurrent) *
                    </label>
                    <input
                      type="text"
                      value={editingSession.slot_id || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, slot_id: e.target.value })
                      }
                      placeholder="D1_SLOT_04_CONCURRENT_A"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Time Label *
                    </label>
                    <input
                      type="text"
                      value={editingSession.time_label || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, time_label: e.target.value })
                      }
                      placeholder="11:20 AM – 12:05 PM (45m)"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Session Type
                    </label>
                    <select
                      value={editingSession.session_type || 'WORKSHOP'}
                      onChange={(e) =>
                        setEditingSession({
                          ...editingSession,
                          session_type: e.target.value as SessionType,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    >
                      <option value="WORKSHOP">WORKSHOP</option>
                      <option value="MASTERCLASS">MASTERCLASS</option>
                      <option value="KEYNOTE">KEYNOTE</option>
                      <option value="PANEL">PANEL</option>
                      <option value="SHOWCASE">SHOWCASE</option>
                      <option value="NETWORKING">NETWORKING</option>
                      <option value="AWARDS">AWARDS</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Speaker / Lead
                    </label>
                    <input
                      type="text"
                      value={editingSession.speaker || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, speaker: e.target.value })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Venue Room / Hall
                    </label>
                    <input
                      type="text"
                      value={editingSession.venue_room || ''}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, venue_room: e.target.value })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingSession(null)}
                    className="px-4 py-2 bg-[#120636] text-slate-300 rounded text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/sessions', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify(editingSession),
                      });
                      if (res.ok) {
                        const data = await res.json();
                        if (data.sessions) setSessionsList(data.sessions);
                        setEditingSession(null);
                        onPublicDataChanged();
                        showToast('Workshop / session saved and synced across website.');
                      }
                    }}
                    className="px-5 py-2 bg-[#CCFF00] text-[#0B0426] rounded text-xs font-extrabold uppercase cursor-pointer"
                  >
                    Save Session &gt;&gt;
                  </button>
                </div>
              </div>
            )}

            {/* Dynamic Slots List */}
            <div className="space-y-4">
              {groupedCalendarSlots.map((slot) => {
                const isConcurrent = slot.items.length > 1;
                return (
                  <div
                    key={slot.slot_id}
                    className="bg-[#160840] border border-white/15 rounded-lg p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-[#CCFF00]">
                          {slot.time_label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-400">
                          ({slot.slot_id})
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingSession({
                            day_date: calendarDayFilter,
                            slot_id: slot.slot_id,
                            time_label: slot.time_label,
                            session_type: 'WORKSHOP',
                            track_name: `Concurrent Track ${slot.items.length + 1}`,
                            title: '',
                            speaker: '',
                            venue_room: 'FLAME Studio',
                            capacity: 150,
                            sort_order: slot.items[slot.items.length - 1]?.sort_order + 1 || 10,
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#00AEEF] hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Concurrent Track to This Slot
                      </button>
                    </div>

                    <div
                      className={`grid grid-cols-1 ${isConcurrent ? 'md:grid-cols-2 lg:grid-cols-3' : ''
                        } gap-3`}
                    >
                      {slot.items.map((ses) => (
                        <div
                          key={ses.id}
                          className="bg-[#120636] border border-white/10 rounded p-3.5 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[10px] font-mono uppercase text-[#00AEEF] font-bold">
                                {ses.track_name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingSession(ses)}
                                  className="p-1 text-slate-300 hover:text-[#CCFF00]"
                                  title="Rename / Edit Workshop"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await fetch(`/api/admin/sessions/${ses.id}`, {
                                      method: 'DELETE',
                                      headers: { Authorization: `Bearer ${authToken}` },
                                    });
                                    if (res.ok) {
                                      const data = await res.json();
                                      if (data.sessions) setSessionsList(data.sessions);
                                      onPublicDataChanged();
                                      showToast('Removed session.');
                                    }
                                  }}
                                  className="p-1 text-slate-400 hover:text-[#E11D74]"
                                  title="Delete Session"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="text-sm font-bold text-white leading-snug">
                              {ses.title}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {[ses.speaker, ses.venue_room].filter(Boolean).join(' · ')}
                            </div>
                          </div>

                          <div className="mt-3 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono">
                            <span className="text-slate-400">Attendee Preference:</span>
                            <span className="text-[#CCFF00] font-bold tabular-nums">
                              {ses.preference_percent ?? 0}% ({ses.preference_count ?? 0})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: QR GATE & WORKSHOP CHECK-IN SCANNER                        */}
        {/* ================================================================= */}
        {activeTab === 'CHECKIN_SCANNER' && (
          <StaffCheckInScanner
            authToken={authToken}
            userRole={currentUser.role}
            staffName={currentUser.name}
            sessions={sessionsList}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 4: ANALYTICS & REVENUE                                        */}
        {/* ================================================================= */}
        {activeTab === 'ANALYTICS' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                ANALYTICS &amp; REVENUE
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2 bg-[#1D0C50] px-3 py-1.5 rounded border border-white/15 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyticsIncludeTest}
                    onChange={(e) => setAnalyticsIncludeTest(e.target.checked)}
                    className="accent-[#00AEEF]"
                  />
                  <span>Include Test Mode</span>
                </label>

                <select
                  value={analyticsCategoryFilter}
                  onChange={(e) => setAnalyticsCategoryFilter(e.target.value)}
                  className="bg-[#1D0C50] border border-white/15 rounded px-3 py-1.5 text-white"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={analyticsStateFilter}
                  onChange={(e) => setAnalyticsStateFilter(e.target.value)}
                  className="bg-[#1D0C50] border border-white/15 rounded px-3 py-1.5 text-white"
                >
                  <option value="">All States</option>
                  {INDIAN_STATES_LIST.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={loadAnalytics}
                  className="p-2 bg-[#00AEEF] text-[#0B0426] rounded font-bold"
                  title="Refresh"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {analytics && (
              <>
                {/* Website Traffic & Pageview Analytics */}
                {analytics.trafficOverview && (
                  <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                          LIVE WEBSITE TRAFFIC
                        </div>
                        <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                          PAGE VIEWS &amp; VISITOR TRACKING
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="bg-[#120636] border border-white/10 rounded px-3 py-2">
                          <div className="text-slate-400">Total Views</div>
                          <div className="font-mono text-lg font-extrabold text-white tabular-nums">
                            {analytics.trafficOverview.totalViews}
                          </div>
                        </div>
                        <div className="bg-[#120636] border border-white/10 rounded px-3 py-2">
                          <div className="text-slate-400">Unique Visitors</div>
                          <div className="font-mono text-lg font-extrabold text-[#00AEEF] tabular-nums">
                            {analytics.trafficOverview.uniqueVisitors}
                          </div>
                        </div>
                        <div className="bg-[#120636] border border-white/10 rounded px-3 py-2">
                          <div className="text-slate-400">Last 24h</div>
                          <div className="font-mono text-lg font-extrabold text-[#CCFF00] tabular-nums">
                            {analytics.trafficOverview.viewsLast24h}
                          </div>
                        </div>
                        <div className="bg-[#120636] border border-white/10 rounded px-3 py-2">
                          <div className="text-slate-400">Last 7d</div>
                          <div className="font-mono text-lg font-extrabold text-white tabular-nums">
                            {analytics.trafficOverview.viewsLast7d}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="bg-[#120636] border border-white/10 rounded p-3.5 space-y-2">
                        <div className="font-mono font-bold uppercase text-slate-300">
                          Views by Page Route
                        </div>
                        {(analytics.trafficOverview.byPath || []).map((p: any) => (
                          <div key={p.path} className="flex items-center justify-between border-b border-white/5 pb-1">
                            <span className="font-mono text-[#00AEEF]">{p.path}</span>
                            <span className="font-mono font-bold text-white tabular-nums">{p.count}</span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-[#120636] border border-white/10 rounded p-3.5 space-y-2">
                        <div className="font-mono font-bold uppercase text-slate-300">
                          Daily Page Views (Last 14 Days)
                        </div>
                        {(analytics.trafficOverview.dailyViews || []).length === 0 ? (
                          <div className="text-slate-400">No traffic recorded yet.</div>
                        ) : (
                          (analytics.trafficOverview.dailyViews || []).map((d: any) => (
                            <div key={d.date} className="flex items-center justify-between border-b border-white/5 pb-1">
                              <span className="font-mono text-slate-300">{d.date}</span>
                              <span className="font-mono font-bold text-[#CCFF00] tabular-nums">{d.count}</span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Total Registrations
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
                      {analytics.registrationOverview.totalRegistrations}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-[#00AEEF]/40 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                      Confirmed &amp; Paid
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums mt-1">
                      {analytics.registrationOverview.confirmedRegistrations}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Pending
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[#F59E0B] tabular-nums mt-1">
                      {analytics.registrationOverview.pendingPayments}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Failed
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[#E11D74] tabular-nums mt-1">
                      {analytics.registrationOverview.failedPayments}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-[#22C55E]/40 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-[#22C55E]">
                      Confirmed Revenue
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
                      ₹
                      {analytics.financialOverview.totalConfirmedRevenue.toLocaleString(
                        'en-IN'
                      )}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Pending Pipeline
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-slate-300 tabular-nums mt-1">
                      ₹
                      {analytics.financialOverview.pendingPaymentAmount.toLocaleString(
                        'en-IN'
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-5">
                    <h3 className="font-display text-2xl font-bold uppercase text-white mb-4">
                      BY CATEGORY
                    </h3>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-white/15 text-slate-400 font-mono uppercase">
                          <th className="py-2">Category</th>
                          <th className="py-2 text-right">Total</th>
                          <th className="py-2 text-right">Confirmed</th>
                          <th className="py-2 text-right">Revenue (INR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/10">
                        {Object.entries(
                          analytics.registrationOverview.byCategory || {}
                        ).map(([catName, info]: [string, any]) => (
                          <tr key={catName}>
                            <td className="py-2.5 font-bold text-white">{catName}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums">
                              {info.count}
                            </td>
                            <td className="py-2.5 text-right font-mono text-[#00AEEF] font-bold tabular-nums">
                              {info.confirmed}
                            </td>
                            <td className="py-2.5 text-right font-mono text-[#CCFF00] font-bold tabular-nums">
                              ₹{Number(info.revenue || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-[#160840] border border-white/15 rounded-lg p-5">
                    <h3 className="font-display text-2xl font-bold uppercase text-white mb-4">
                      TOP STATES &amp; CITIES
                    </h3>
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1.5">
                        {analytics.geographicalOverview.byState
                          .slice(0, 6)
                          .map((s: any) => (
                            <div
                              key={s.state}
                              className="flex justify-between bg-[#120634] px-2.5 py-1.5 rounded"
                            >
                              <span>{s.state}</span>
                              <span className="font-mono font-bold text-[#00AEEF] tabular-nums">
                                {s.count}
                              </span>
                            </div>
                          ))}
                      </div>
                      <div className="space-y-1.5">
                        {analytics.geographicalOverview.topCities
                          .slice(0, 6)
                          .map((c: any) => (
                            <div
                              key={`${c.city}-${c.state}`}
                              className="flex justify-between bg-[#120634] px-2.5 py-1.5 rounded"
                            >
                              <span>{c.city}</span>
                              <span className="font-mono font-bold text-[#CCFF00] tabular-nums">
                                {c.count}
                              </span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: CATEGORIES & PRICING                                       */}
        {/* ================================================================= */}
        {activeTab === 'CATEGORIES' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex items-center justify-between">
              <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                PASS CATEGORIES &amp; PRICING (+ 18% GST)
              </h2>

              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    name: '',
                    description: '',
                    fee_inr: 3000,
                    early_bird_fee_inr: null,
                    early_bird_until: null,
                    discount_percent: 0,
                    discount_label: 'Conclave Delegate Pass',
                    capacity: 500,
                    active: true,
                    sort_order: categories.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase rounded"
              >
                <Plus className="w-4 h-4" /> Add Category
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="bg-[#160840] border border-white/15 rounded-lg p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs uppercase text-[#00AEEF]">
                        {cat.discount_label || 'PASS'}
                      </span>
                      <span
                        className={`text-xs font-bold uppercase ${cat.active ? 'text-[#22C55E]' : 'text-slate-500'
                          }`}
                      >
                        {cat.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-1">
                      {cat.name}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">{cat.description}</p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between">
                    <div className="text-xs">
                      <strong className="font-mono text-lg text-[#CCFF00] tabular-nums">
                        ₹{cat.fee_inr.toLocaleString('en-IN')}
                      </strong>{' '}
                      <span className="text-slate-400">+ 18% GST</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingCategory(cat)}
                      className="px-4 py-2 bg-[#231060] hover:bg-[#2F167D] text-white border border-[#00AEEF]/40 text-xs font-bold uppercase rounded"
                    >
                      Edit Price
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {editingCategory && (
              <div className="bg-[#1A0B4C] border-2 border-[#00AEEF] rounded-lg p-6 space-y-4">
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {editingCategory.id ? `EDIT: ${editingCategory.name}` : 'NEW CATEGORY'}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Category Name *
                    </label>
                    <input
                      type="text"
                      value={editingCategory.name || ''}
                      onChange={(e) =>
                        setEditingCategory({ ...editingCategory, name: e.target.value })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Base Fee (INR, excl. 18% GST) *
                    </label>
                    <input
                      type="number"
                      value={editingCategory.fee_inr ?? 0}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          fee_inr: Number(e.target.value),
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Capacity Limit
                    </label>
                    <input
                      type="number"
                      value={editingCategory.capacity ?? ''}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          capacity: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={editingCategory.description || ''}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          description: e.target.value,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>
                  <div className="flex items-center pt-5">
                    <label className="flex items-center gap-2 cursor-pointer text-white font-bold">
                      <input
                        type="checkbox"
                        checked={editingCategory.active !== false}
                        onChange={(e) =>
                          setEditingCategory({
                            ...editingCategory,
                            active: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#00AEEF]"
                      />
                      Active
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(null)}
                    className="px-4 py-2 bg-[#120636] text-slate-300 rounded text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/categories', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify(editingCategory),
                      });
                      if (res.ok) {
                        setEditingCategory(null);
                        onPublicDataChanged();
                        showToast('Category saved.');
                      }
                    }}
                    className="px-5 py-2 bg-[#CCFF00] text-[#0B0426] rounded text-xs font-extrabold uppercase"
                  >
                    Save Category
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 6: CCAVENUE GATEWAY & AES-128-CBC ENCRESP SIMULATOR           */}
        {/* ================================================================= */}
        {activeTab === 'PAYMENT_GATEWAY' && currentUser.role === 'SUPER_ADMIN' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-12 max-w-3xl bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    CCAVENUE GATEWAY
                  </h2>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Node.js AES-128-CBC (MD5 Working Key) Non-Seamless / iFrame Kit
                  </p>
                </div>
                <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#1F0D54] border border-[#00AEEF]/40 text-[#CCFF00]">
                  {gatewayInfo?.connectionStatus || 'CCAVENUE_LIVE_READY'}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Environment Mode
                  </label>
                  <div className="inline-flex bg-[#120636] p-1 rounded border border-white/15">
                    <span className="px-4 py-1.5 rounded font-bold uppercase bg-[#E11D74] text-white">
                      Live Production
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    MID (Merchant ID)
                  </label>
                  <input
                    type="text"
                    value={gwMerchantId}
                    onChange={(e) => setGwMerchantId(e.target.value)}
                    placeholder="e.g. 3489102"
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    URL (CCAvenue Transaction Initiation URL)
                  </label>
                  <input
                    type="text"
                    value={gwGatewayUrl}
                    onChange={(e) => setGwGatewayUrl(e.target.value)}
                    placeholder="https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction"
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Access Code
                  </label>
                  <input
                    type="text"
                    value={gwAccessCode}
                    onChange={(e) => setGwAccessCode(e.target.value)}
                    placeholder="e.g. AVXXXXXX00XX00XXXX"
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Working Key (32-Character AES-128-CBC Secret){' '}
                    {gatewayInfo?.hasWorkingKey && (
                      <span className="text-[#CCFF00] font-mono ml-1">[CONFIGURED]</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={gwWorkingKey}
                    onChange={(e) => setGwWorkingKey(e.target.value)}
                    placeholder={
                      gatewayInfo?.hasWorkingKey
                        ? 'Leave blank to keep existing Working Key'
                        : 'Enter 32-character CCAvenue Working Key'
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                  />
                </div>

                <div className="bg-[#120636]/80 border border-white/10 rounded p-3 space-y-1.5 font-mono text-[11px]">
                  <div className="text-slate-400 uppercase font-bold">
                    Registered CCAvenue Kit Endpoints
                  </div>
                  <div className="text-slate-300 truncate">
                    <span className="text-[#00AEEF]">Request Handler:</span>{' '}
                    {gatewayInfo?.requestHandlerUrl || '/ccavRequestHandler'}
                  </div>
                  <div className="text-slate-300 truncate">
                    <span className="text-[#00AEEF]">Redirect / Cancel URL:</span>{' '}
                    {gatewayInfo?.redirectUrl || '/ccavResponseHandler'}
                  </div>
                  <div className="text-slate-300 truncate">
                    <span className="text-[#00AEEF]">Webhook URL:</span>{' '}
                    {gatewayInfo?.webhookEndpointUrl || '/api/webhooks/ccavenue'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/payment-gateway', {
                      method: 'PUT',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify({
                        mode: gwMode,
                        merchantId: gwMerchantId,
                        gatewayUrl: gwGatewayUrl,
                        accessCode: gwAccessCode,
                        workingKey: gwWorkingKey,
                        apiUrl: gwApiUrl,
                      }),
                    });
                    if (res.ok) {
                      setGwWorkingKey('');
                      loadPaymentGateway();
                      showToast('CCAvenue configuration saved.');
                    }
                  }}
                  className="px-5 py-2.5 bg-[#00AEEF] text-[#0B0426] font-extrabold text-xs uppercase rounded"
                >
                  Save CCAvenue Config
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/payment-gateway/test-connection', {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${authToken}` },
                    });
                    const data = await res.json();
                    if (data.message) {
                      setGwTestStatusMsg(data.message);
                      showToast(data.status || 'Cipher verified');
                      loadPaymentGateway();
                    }
                  }}
                  className="px-4 py-2.5 bg-[#1F0D54] border border-[#00AEEF]/40 text-white font-bold text-xs uppercase rounded hover:border-[#00AEEF]"
                >
                  Verify AES-128-CBC &amp; API
                </button>
              </div>

              {gwTestStatusMsg && (
                <div className="bg-[#0B2E38] border border-[#00AEEF] p-3 rounded text-xs text-white font-mono">
                  {gwTestStatusMsg}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 7: BADGE STUDIO                                               */}
        {/* ================================================================= */}
        {activeTab === 'BADGE_STUDIO' && currentUser.role === 'SUPER_ADMIN' && (
          <BadgeStudioEditor
            authToken={authToken}
            activeTemplate={activeBadgeTemplate}
            onTemplateSaved={() => {
              onPublicDataChanged();
              showToast('Badge template saved.');
            }}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 8: SITE CONTENT & LOGOS                                       */}
        {/* ================================================================= */}
        {activeTab === 'EVENT_CMS' && (
          <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                SITE CONTENT, HEADINGS &amp; LOGOS
              </h2>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch('/api/admin/settings', {
                      method: 'PUT',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify(cmsDraft),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      showToast(data.error || `Failed to save site content (${res.status}).`);
                      return;
                    }
                    if (data.settings) setCmsDraft(data.settings);
                    onPublicDataChanged();
                    showToast('Site content, speakers & sponsors saved!');
                  } catch {
                    showToast('Network error while saving site content.');
                  }
                }}
                className="px-6 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded cursor-pointer"
              >
                Save Site Content &gt;&gt;
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  value={cmsDraft.event_title}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, event_title: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={cmsDraft.tagline}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, tagline: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Dates Display
                </label>
                <input
                  type="text"
                  value={cmsDraft.dates_display}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, dates_display: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Venue Name
                </label>
                <input
                  type="text"
                  value={cmsDraft.venue_name}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, venue_name: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Venue Address
                </label>
                <input
                  type="text"
                  value={cmsDraft.venue_address}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, venue_address: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Calendar Section Heading
                </label>
                <input
                  type="text"
                  value={cmsDraft.calendar_title || ''}
                  onChange={(e) =>
                    setCmsDraft({ ...cmsDraft, calendar_title: e.target.value })
                  }
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  Calendar Section Subheading
                </label>
                <input
                  type="text"
                  value={cmsDraft.calendar_subtitle || ''}
                  onChange={(e) =>
                    setCmsDraft({ ...cmsDraft, calendar_subtitle: e.target.value })
                  }
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-bold uppercase text-slate-300 mb-1">
                  About Content
                </label>
                <textarea
                  rows={3}
                  value={cmsDraft.about_content}
                  onChange={(e) => setCmsDraft({ ...cmsDraft, about_content: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="bg-[#120636] p-4 rounded border border-white/15 flex items-center justify-between">
                <span className="font-bold text-white">Official MIG Crest Logo</span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 bg-[#231060] hover:bg-[#2F167D] text-[#00AEEF] font-bold rounded border border-[#00AEEF]/30">
                  <Upload className="w-3.5 h-3.5" /> Upload MIG Logo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () =>
                        setCmsDraft({ ...cmsDraft, mig_logo_url: String(reader.result) });
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="bg-[#120636] p-4 rounded border border-white/15 flex items-center justify-between">
                <span className="font-bold text-white">Official BIZCON 2027 Logo</span>
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 bg-[#231060] hover:bg-[#2F167D] text-[#00AEEF] font-bold rounded border border-[#00AEEF]/30">
                  <Upload className="w-3.5 h-3.5" /> Upload BIZCON Logo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () =>
                        setCmsDraft({ ...cmsDraft, bizcon_logo_url: String(reader.result) });
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* HOMEPAGE SPEAKERS SCROLLER (LEFT -> RIGHT) CURATION */}
            <div className="pt-5 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                    HOMEPAGE SPEAKERS SCROLLER (L &rarr; R)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Curate speaker images, names, session times, and topics displayed on the homepage scroller.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const current = cmsDraft.speakers || [];
                    setCmsDraft({
                      ...cmsDraft,
                      speakers: [
                        ...current,
                        {
                          id: `spk_${Date.now()}`,
                          name: 'New Speaker Name',
                          time_label: 'DAY 1 · 11:30 – 12:15',
                          topic: 'Keynote / Masterclass Topic',
                          image_url:
                            'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&q=80',
                        },
                      ],
                    });
                  }}
                  className="px-3.5 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                >
                  + Add Speaker
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(cmsDraft.speakers || []).map((spk, idx) => (
                  <div
                    key={spk.id || idx}
                    className="bg-[#120636] p-3.5 rounded-lg border border-white/15 flex gap-3 items-start"
                  >
                    <img
                      src={spk.image_url}
                      alt={spk.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-[#00AEEF] shrink-0 bg-[#1B0A4E]"
                    />
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={spk.name}
                          placeholder="Speaker Name"
                          onChange={(e) => {
                            const next = [...(cmsDraft.speakers || [])];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setCmsDraft({ ...cmsDraft, speakers: next });
                          }}
                          className="bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1.5 text-white font-bold"
                        />
                        <input
                          type="text"
                          value={spk.time_label}
                          placeholder="Time (e.g. DAY 1 · 09:30)"
                          onChange={(e) => {
                            const next = [...(cmsDraft.speakers || [])];
                            next[idx] = { ...next[idx], time_label: e.target.value };
                            setCmsDraft({ ...cmsDraft, speakers: next });
                          }}
                          className="bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1.5 text-[#00AEEF] font-mono"
                        />
                      </div>
                      <input
                        type="text"
                        value={spk.topic}
                        placeholder="Session Topic"
                        onChange={(e) => {
                          const next = [...(cmsDraft.speakers || [])];
                          next[idx] = { ...next[idx], topic: e.target.value };
                          setCmsDraft({ ...cmsDraft, speakers: next });
                        }}
                        className="w-full bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1.5 text-white"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={spk.image_url}
                          placeholder="Image URL"
                          onChange={(e) => {
                            const next = [...(cmsDraft.speakers || [])];
                            next[idx] = { ...next[idx], image_url: e.target.value };
                            setCmsDraft({ ...cmsDraft, speakers: next });
                          }}
                          className="flex-1 bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1 text-slate-300 font-mono text-[11px]"
                        />
                        <label className="cursor-pointer px-2.5 py-1 bg-[#231060] hover:bg-[#2F167D] text-[#00AEEF] font-bold rounded border border-[#00AEEF]/30 shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                const next = [...(cmsDraft.speakers || [])];
                                next[idx] = { ...next[idx], image_url: String(reader.result) };
                                setCmsDraft({ ...cmsDraft, speakers: next });
                              };
                              reader.readAsDataURL(file);
                            }}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (cmsDraft.speakers || []).filter((_, i) => i !== idx);
                            setCmsDraft({ ...cmsDraft, speakers: next });
                          }}
                          className="px-2 py-1 bg-[#3B0A26] hover:bg-[#E11D74] text-white rounded shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* HOMEPAGE SPONSORS SCROLLER (RIGHT -> LEFT) CURATION */}
            <div className="pt-5 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                    HOMEPAGE SPONSORS SCROLLER (R &rarr; L)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Curate sponsor logos and sponsor names displayed on the homepage scroller.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const current = cmsDraft.sponsors || [];
                      setCmsDraft({
                        ...cmsDraft,
                        sponsors: [
                          ...current,
                          {
                            id: `spn_${Date.now()}`,
                            name: 'New Sponsor Name',
                            tier: 'Silver Sponsor',
                            logo_url: '/assets/pass/flame-university-color.png',
                            image_url: '/assets/pass/flame-university-color.png',
                          },
                        ],
                      });
                    }}
                    className="px-3.5 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    + Add Sponsor
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/admin/settings', {
                          method: 'PUT',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${authToken}`,
                          },
                          body: JSON.stringify({
                            ...cmsDraft,
                            sponsors: cmsDraft.sponsors || [],
                          }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast(data.error || `Failed to save sponsors (${res.status}).`);
                          return;
                        }
                        if (data.settings) setCmsDraft(data.settings);
                        onPublicDataChanged();
                        showToast('Sponsors saved & updated on website!');
                      } catch {
                        showToast('Network error while saving sponsors.');
                      }
                    }}
                    className="px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                  >
                    Save Sponsors &gt;&gt;
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {(cmsDraft.sponsors || []).map((spn, idx) => (
                  <div
                    key={spn.id || idx}
                    className="bg-[#120636] p-3.5 rounded-lg border border-white/15 flex gap-3 items-center"
                  >
                    <div className="w-16 h-14 rounded bg-white p-1.5 flex items-center justify-center shrink-0">
                      <img
                        src={spn.logo_url || spn.image_url}
                        alt={spn.name}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 space-y-2 min-w-0">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={spn.name}
                          placeholder="Sponsor Name"
                          onChange={(e) => {
                            const next = [...(cmsDraft.sponsors || [])];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setCmsDraft({ ...cmsDraft, sponsors: next });
                          }}
                          className="w-full bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1.5 text-white font-bold"
                        />
                        <select
                          value={spn.tier || 'Official Sponsor'}
                          onChange={(e) => {
                            const next = [...(cmsDraft.sponsors || [])];
                            next[idx] = { ...next[idx], tier: e.target.value };
                            setCmsDraft({ ...cmsDraft, sponsors: next });
                          }}
                          className="w-full bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1.5 text-[#CCFF00] font-mono text-[11px] font-bold"
                        >
                          <option value="Title Sponsor">Title Sponsor</option>
                          <option value="Platinum Sponsor">Platinum Sponsor</option>
                          <option value="Gold Sponsor">Gold Sponsor</option>
                          <option value="Kit Sponsor">Kit Sponsor</option>
                          <option value="Silver Sponsor">Silver Sponsor</option>
                          <option value="Official Sponsor">Official Sponsor</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={spn.logo_url || spn.image_url || ''}
                          placeholder="Logo URL"
                          onChange={(e) => {
                            const next = [...(cmsDraft.sponsors || [])];
                            next[idx] = {
                              ...next[idx],
                              logo_url: e.target.value,
                              image_url: e.target.value,
                            };
                            setCmsDraft({ ...cmsDraft, sponsors: next });
                          }}
                          className="flex-1 bg-[#1B0A4E] border border-white/20 rounded px-2.5 py-1 text-slate-300 font-mono text-[11px]"
                        />
                        <label className="cursor-pointer px-2.5 py-1 bg-[#231060] hover:bg-[#2F167D] text-[#00AEEF] font-bold rounded border border-[#00AEEF]/30 shrink-0">
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const reader = new FileReader();
                              reader.onload = () => {
                                const next = [...(cmsDraft.sponsors || [])];
                                const dataUrl = String(reader.result);
                                next[idx] = {
                                  ...next[idx],
                                  logo_url: dataUrl,
                                  image_url: dataUrl,
                                };
                                setCmsDraft({ ...cmsDraft, sponsors: next });
                              };
                              reader.readAsDataURL(file);
                            }}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (cmsDraft.sponsors || []).filter((_, i) => i !== idx);
                            setCmsDraft({ ...cmsDraft, sponsors: next });
                          }}
                          className="px-2 py-1 bg-[#3B0A26] hover:bg-[#E11D74] text-white rounded shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 9: ADMIN ROLES & AUDIT LOGS                                   */}
        {/* ================================================================= */}
        {activeTab === 'USERS_AUDIT' && currentUser.role === 'SUPER_ADMIN' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
              <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                CREATE ADMIN / STAFF
              </h2>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${authToken}`,
                    },
                    body: JSON.stringify({
                      name: newUserName,
                      email: newUserEmail,
                      password: newUserPassword,
                      role: newUserRole,
                    }),
                  });
                  const data = await res.json();
                  if (res.ok) {
                    setNewUserName('');
                    setNewUserEmail('');
                    setNewUserPassword('');
                    loadUsersAndAudit();
                    showToast('Admin user created.');
                  } else {
                    showToast(data.error || 'Failed to create user.');
                  }
                }}
                className="space-y-3 text-xs"
              >
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password (min 8 chars)"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                >
                  <option value="REGISTRATION_ADMIN">REGISTRATION_ADMIN</option>
                  <option value="EVENT_STAFF">EVENT_STAFF (QR Scanner)</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#00AEEF] text-[#0B0426] font-extrabold uppercase rounded"
                >
                  Create Account
                </button>
              </form>

              <div className="pt-4 border-t border-white/10 space-y-2">
                {adminUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between bg-[#120636] px-3 py-2 rounded border border-white/10 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{u.name}</div>
                      <div className="text-slate-400">
                        {u.email} · <span className="text-[#00AEEF] font-mono">{u.role}</span>
                      </div>
                    </div>
                    <span className={u.active ? 'text-[#22C55E]' : 'text-[#E11D74]'}>
                      {u.active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-[#160840] border border-white/15 rounded-lg p-5">
              <h2 className="font-display text-2xl font-extrabold uppercase text-white mb-3">
                AUDIT LOG ({auditLogs.length})
              </h2>
              <div className="space-y-1.5 max-h-[540px] overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-[#120636] px-3 py-2 rounded border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div className="truncate">
                      <span className="font-mono text-[#CCFF00] font-bold">
                        {log.action}
                      </span>{' '}
                      <span className="text-slate-300">on {log.entity_modified}</span>
                      <div className="text-[11px] text-slate-400">
                        {log.user_email} ({log.user_role})
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ===================================================================== */}
      {/* INDIVIDUAL ATTENDEE INFORMATION DOSSIER MODAL                         */}
      {/* ===================================================================== */}
      {selectedAttendee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedAttendee(null);
          }}
        >
          <div className="relative w-full max-w-3xl bg-[#14073A] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#1C0B50] px-6 py-4 border-b border-[#00AEEF]/30 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                  INDIVIDUAL ATTENDEE DOSSIER
                </div>
                <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                  {selectedAttendee.full_name}{' '}
                  <span className="text-[#CCFF00] font-mono text-xl">
                    ({selectedAttendee.registration_number || 'PENDING'})
                  </span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttendee(null)}
                className="p-1.5 text-slate-300 hover:text-white bg-white/5 rounded cursor-pointer"
                aria-label="Close attendee details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              {/* Top Profile + Quick Check-In Action */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#180A44] p-4 rounded-lg border border-white/15">
                <div className="flex items-center gap-4">
                  {selectedAttendee.profile_image_data && (
                    <img
                      src={selectedAttendee.profile_image_data}
                      alt={selectedAttendee.full_name}
                      className="w-16 h-16 rounded-lg object-cover border-2 border-[#00AEEF] shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-base font-bold text-white">
                      {selectedAttendee.first_name}{' '}
                      {selectedAttendee.middle_name ? `${selectedAttendee.middle_name} ` : ''}
                      {selectedAttendee.last_name || selectedAttendee.full_name}
                    </div>
                    <div className="text-[#00AEEF] font-semibold">
                      {selectedAttendee.designation} · {selectedAttendee.company}
                    </div>
                    <div className="text-slate-300">
                      {selectedAttendee.industry} · {selectedAttendee.city},{' '}
                      {selectedAttendee.state}
                    </div>
                    <div className="text-slate-400 font-mono mt-0.5">
                      {selectedAttendee.email} · {selectedAttendee.phone}
                    </div>
                    {(selectedAttendee.mig_member_number || selectedAttendee.gstin) && (
                      <div className="text-[#CCFF00] font-mono text-[11px] mt-1 flex flex-wrap gap-3">
                        {selectedAttendee.mig_member_number && (
                          <span>MIG Member No: {selectedAttendee.mig_member_number}</span>
                        )}
                        {selectedAttendee.gstin && (
                          <span>Company GSTIN: {selectedAttendee.gstin}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2 shrink-0">
                  <select
                    value={quickScanSessionId}
                    onChange={(e) => setQuickScanSessionId(e.target.value)}
                    className="bg-[#120636] border border-[#00AEEF]/40 rounded px-2.5 py-1.5 text-xs text-white font-bold"
                  >
                    <option value="OVERALL">Overall Event Gate (08 Jan)</option>
                    {sessionsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.day_date.slice(-2)} Jan] {s.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleQuickScanAttendee(selectedAttendee)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold uppercase rounded cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" /> QR Scan In Attendee
                  </button>
                </div>
              </div>

              {/* Financial, Stay & Logistics Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#180A44] p-3 rounded border border-white/10">
                  <div className="text-slate-400">Pass Category</div>
                  <div className="font-bold text-white mt-0.5">
                    {selectedAttendee.category_name_snapshot}
                  </div>
                  <div className="font-mono text-[#00AEEF]">
                    ₹{Number(selectedAttendee.base_fee_inr || selectedAttendee.locked_fee_inr).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="bg-[#180A44] p-3 rounded border border-white/10">
                  <div className="text-slate-400">Stay Option</div>
                  <div className="font-bold text-white mt-0.5">
                    {selectedAttendee.stay_option === 'FLAME_UNIVERSITY'
                      ? 'FLAME University'
                      : selectedAttendee.stay_option === 'OXFORD_GOLF_CLUB'
                        ? 'Oxford Golf Club'
                        : 'No Stay'}
                  </div>
                  <div className="font-mono text-[#00AEEF]">
                    ₹{Number(selectedAttendee.stay_fee_inr || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div className="bg-[#180A44] p-3 rounded border border-white/10">
                  <div className="text-slate-400">Pickup &amp; Drop</div>
                  <div className="font-bold text-white mt-0.5">
                    {selectedAttendee.pickup_drop_option || 'NONE'}
                  </div>
                  <div className="text-slate-400">Complimentary PnD</div>
                </div>

                <div className="bg-[#180A44] p-3 rounded border border-white/10">
                  <div className="text-slate-400">Total (incl. 18% GST)</div>
                  <div className="font-mono text-lg font-extrabold text-[#CCFF00] tabular-nums mt-0.5">
                    ₹{Number(selectedAttendee.locked_fee_inr).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    GST: ₹{Number(selectedAttendee.gst_amount_inr || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Selected Concurrent Sessions */}
              <div className="bg-[#180A44] p-4 rounded-lg border border-white/10">
                <div className="font-mono uppercase text-[#00AEEF] font-bold mb-2">
                  SELECTED CONCURRENT WORKSHOPS &amp; SESSIONS (
                  {(selectedAttendee.selected_sessions || []).length})
                </div>
                {(selectedAttendee.selected_sessions || []).length === 0 ? (
                  <div className="text-slate-400">No concurrent session preferences saved yet.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(selectedAttendee.selected_sessions || []).map((s: any) => (
                      <div
                        key={s.session_id}
                        className="bg-[#120636] px-3 py-2 rounded border border-white/10"
                      >
                        <div className="text-[10px] font-mono text-[#CCFF00]">
                          {s.day_date} · {s.time_label}
                        </div>
                        <div className="font-bold text-white">
                          {s.session_title || s.session_id}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Attendance / QR Scan Log + Marketing & Security Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#180A44] p-4 rounded-lg border border-white/10">
                  <div className="font-mono uppercase text-[#00AEEF] font-bold mb-2">
                    QR CHECK-IN HISTORY ({(selectedAttendee.attendance || []).length})
                  </div>
                  {(selectedAttendee.attendance || []).length === 0 ? (
                    <div className="text-slate-400">Not scanned in yet.</div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {(selectedAttendee.attendance || []).map((a: any) => (
                        <div
                          key={a.id}
                          className="flex items-center justify-between bg-[#120636] px-3 py-1.5 rounded border border-white/5"
                        >
                          <span className="font-bold text-white">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] inline mr-1 -mt-0.5" />
                            {a.session_title || 'Overall Event'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {new Date(a.check_in_time).toLocaleTimeString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-[#180A44] p-4 rounded-lg border border-white/10 space-y-2">
                  <div className="font-mono uppercase text-[#00AEEF] font-bold">
                    SECURITY &amp; MARKETING PREFERENCES
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[#120636] px-3 py-2 rounded">
                      Email: {selectedAttendee.marketing_preferences?.email ? 'Yes' : 'No'}
                    </div>
                    <div className="bg-[#120636] px-3 py-2 rounded">
                      WhatsApp: {selectedAttendee.marketing_preferences?.whatsapp ? 'Yes' : 'No'}
                    </div>
                    <div className="bg-[#120636] px-3 py-2 rounded">
                      SMS: {selectedAttendee.marketing_preferences?.sms ? 'Yes' : 'No'}
                    </div>
                    <div className="bg-[#120636] px-3 py-2 rounded">
                      Partners:{' '}
                      {selectedAttendee.marketing_preferences?.partner_updates ? 'Yes' : 'No'}
                    </div>
                  </div>
                  <div className="text-slate-400 pt-1">
                    Booked: {new Date(selectedAttendee.created_at).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Direct CCAvenue Pay Link (Copy & Paste) for Pending / Unpaid Attendees */}
              {(selectedAttendee.registration_status !== 'CONFIRMED' ||
                selectedAttendee.payment_status !== 'PAID') &&
                selectedAttendee.registration_status !== 'CANCELLED' &&
                selectedAttendee.opaque_qr_token && (
                  <div className="bg-[#180A44] p-4 rounded-lg border border-[#CCFF00]/45 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-mono uppercase text-[#CCFF00] font-bold text-[11px]">
                          DIRECT CCAVENUE PAYMENT LINK (COPY &amp; PASTE)
                        </div>
                        <div className="text-slate-300 text-xs">
                          Generates a fresh link each time. CCAvenue&apos;s payment timer only starts when the delegate opens it.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => generateAndCopyPayLink(selectedAttendee)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Generate &amp; Copy Fresh Link
                      </button>
                    </div>
                    {generatedPayLinks[selectedAttendee.id] && (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={generatedPayLinks[selectedAttendee.id]}
                          onFocus={(e) => e.currentTarget.select()}
                          className="flex-1 bg-[#120636] border border-[#00AEEF]/40 rounded px-3 py-2 text-xs font-mono text-[#00AEEF]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(generatedPayLinks[selectedAttendee.id]);
                            showToast('Copied payment link to clipboard.');
                          }}
                          className="px-3 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold text-xs uppercase rounded cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Admin Pass Downloads (PDF & PNG) for Confirmed & Paid Attendees */}
              {selectedAttendee.registration_status === 'CONFIRMED' &&
                selectedAttendee.payment_status === 'PAID' &&
                selectedAttendee.opaque_qr_token && (
                  <div className="bg-[#180A44] p-4 rounded-lg border border-[#00AEEF]/40 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono uppercase text-[#00AEEF] font-bold text-[11px]">
                        DELEGATE ENTRY PASS ({selectedAttendee.registration_number})
                      </div>
                      <div className="text-slate-300 text-xs">
                        Download the confirmed attendee&apos;s official pass with QR code.
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/api/tickets/${encodeURIComponent(selectedAttendee.opaque_qr_token)}/pass.pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={`MIG_BIZCON_2027_${selectedAttendee.registration_number || 'Pass'}_Pass.pdf`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-extrabold text-xs uppercase rounded transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Pass (PDF)
                      </a>
                      <a
                        href={`/api/tickets/${encodeURIComponent(selectedAttendee.opaque_qr_token)}/pass.png`}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={`MIG_BIZCON_2027_${selectedAttendee.registration_number || 'Pass'}_Pass.png`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-extrabold text-xs uppercase rounded transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Pass (PNG)
                      </a>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT PARTICIPANT MODAL */}
      {editingParticipant && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#14073A] border border-[#00AEEF]/60 rounded-xl max-w-2xl w-full shadow-2xl overflow-hidden my-6">
            <div className="px-6 py-4 bg-[#1C0B50] border-b border-white/10 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                  EDIT PARTICIPANT RECORD
                </div>
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {editingParticipant.full_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingParticipant(null)}
                className="p-1.5 text-slate-300 hover:text-white bg-white/5 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveParticipantEdit} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editingParticipant.full_name || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, full_name: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={editingParticipant.email || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, email: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Phone</label>
                  <input
                    type="text"
                    required
                    value={editingParticipant.phone || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, phone: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Company / Firm</label>
                  <input
                    type="text"
                    value={editingParticipant.company || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, company: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Designation</label>
                  <input
                    type="text"
                    value={editingParticipant.designation || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, designation: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={editingParticipant.city || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, city: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">State</label>
                  <input
                    type="text"
                    value={editingParticipant.state || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, state: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">GSTIN</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={editingParticipant.gstin || ''}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, gstin: e.target.value.toUpperCase() })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Registration Status</label>
                  <select
                    value={editingParticipant.registration_status || 'PENDING_PAYMENT'}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, registration_status: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  >
                    <option value="CONFIRMED">CONFIRMED</option>
                    <option value="PENDING_PAYMENT">PENDING_PAYMENT</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="REFUNDED">REFUNDED</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">Payment Status</label>
                  <select
                    value={editingParticipant.payment_status || 'PENDING'}
                    onChange={(e) => setEditingParticipant({ ...editingParticipant, payment_status: e.target.value })}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  >
                    <option value="PAID">PAID</option>
                    <option value="PENDING">PENDING</option>
                    <option value="FAILED">FAILED</option>
                    <option value="CANCELLED">CANCELLED</option>
                    <option value="REFUNDED">REFUNDED</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase text-slate-300 mb-1">Billing Address</label>
                <textarea
                  rows={2}
                  value={editingParticipant.billing_address || ''}
                  onChange={(e) => setEditingParticipant({ ...editingParticipant, billing_address: e.target.value })}
                  className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingParticipant(null)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded font-bold uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingParticipant}
                  className="px-5 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] rounded font-extrabold uppercase cursor-pointer"
                >
                  {savingParticipant ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super Admin Manual Confirm Payment Modal */}
      {manualConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-lg w-full bg-[#130738] border-2 border-[#22C55E] rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#22C55E]">
                  SUPER ADMIN · MANUAL CONFIRMATION
                </div>
                <h3 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
                  Confirm Ticket Without CCAvenue
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setManualConfirmTarget(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#1B0B4D] border border-white/15 rounded-lg p-3.5 text-xs space-y-1">
              <div className="text-white font-bold text-sm">{manualConfirmTarget.full_name}</div>
              <div className="text-slate-300 font-mono">{manualConfirmTarget.email} · {manualConfirmTarget.phone}</div>
              <div className="text-[#CCFF00] font-mono font-bold">
                ₹{Number(manualConfirmTarget.locked_fee_inr || 0).toLocaleString('en-IN')} · {manualConfirmTarget.category_name_snapshot}
              </div>
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">
              The delegate will receive the standard confirmation email, pass PDF, and WhatsApp notification — indistinguishable from a CCAvenue confirmation. This action and your reason will be permanently recorded in Audit Logs, Payment Transactions, and Webhook Logs.
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleanReason = manualConfirmReason.trim();
                if (cleanReason.length < 20) {
                  showToast('Reason must be at least 20 characters.');
                  return;
                }
                setManualConfirming(true);
                try {
                  const res = await fetch(
                    `/api/admin/registrations/${encodeURIComponent(manualConfirmTarget.id)}/manual-confirm`,
                    {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify({ reason: cleanReason }),
                    }
                  );
                  const data = await res.json();
                  if (!res.ok) {
                    showToast(data.error || 'Manual confirmation failed.');
                  } else {
                    showToast(data.message || 'Ticket confirmed & logged.');
                    setManualConfirmTarget(null);
                    setManualConfirmReason('');
                    await loadRegistrations();
                    onPublicDataChanged();
                  }
                } finally {
                  setManualConfirming(false);
                }
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold uppercase text-slate-300">
                    Reason for Manual Confirmation *
                  </label>
                  <span
                    className={`font-mono text-[11px] ${manualConfirmReason.trim().length >= 20 ? 'text-[#22C55E]' : 'text-amber-300'
                      }`}
                  >
                    {manualConfirmReason.trim().length} / 20 min
                  </span>
                </div>
                <textarea
                  required
                  minLength={20}
                  rows={3}
                  value={manualConfirmReason}
                  onChange={(e) => setManualConfirmReason(e.target.value)}
                  placeholder="e.g. Payment verified via bank statement/UTR while CCAvenue callback failed..."
                  className="w-full bg-[#120636] border border-white/20 focus:border-[#22C55E] focus:outline-none rounded px-3 py-2 text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setManualConfirmTarget(null)}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded font-bold uppercase cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualConfirming || manualConfirmReason.trim().length < 20}
                  className="px-5 py-2 bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-50 text-[#0B0426] rounded font-extrabold uppercase cursor-pointer"
                >
                  {manualConfirming ? 'Confirming...' : 'Confirm Ticket & Send Pass'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* V&M Application Review & Screening Modal */}
      {selectedVmApp && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-3xl w-full bg-[#130738] border-2 border-[#00AEEF] rounded-xl p-6 space-y-5 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                  {selectedVmApp.application_ref} · {selectedVmApp.section_label}
                </div>
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {selectedVmApp.full_name} — {selectedVmApp.venture_name}
                </h3>
                <div className="text-xs text-slate-300 font-mono">
                  {selectedVmApp.current_role} · {selectedVmApp.city} · {selectedVmApp.phone} · {selectedVmApp.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVmApp(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <button
                type="button"
                onClick={() => downloadVmApplicationPdf(selectedVmApp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] rounded font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download Application PDF
              </button>
              {selectedVmApp.website_or_linkedin && (
                <a
                  href={selectedVmApp.website_or_linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-[#1C0B50] border border-[#00AEEF]/40 text-[#00AEEF] rounded font-bold"
                >
                  Website / LinkedIn
                </a>
              )}
              {selectedVmApp.media_link && (
                <a
                  href={selectedVmApp.media_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-[#1C0B50] border border-[#00AEEF]/40 text-[#00AEEF] rounded font-bold"
                >
                  Supporting Video / Link
                </a>
              )}
              {selectedVmApp.has_attachment && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch(`/api/admin/vm-applications/${selectedVmApp.id}/attachment`, {
                      headers: { Authorization: `Bearer ${authToken}` },
                    });
                    if (res.ok) {
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = selectedVmApp.attachment_name || `${selectedVmApp.application_ref}_attachment`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      setTimeout(() => URL.revokeObjectURL(url), 4000);
                    }
                  }}
                  className="px-3 py-1.5 bg-[#CCFF00] text-[#0B0426] rounded font-bold cursor-pointer"
                >
                  Download Uploaded File ({selectedVmApp.attachment_name})
                </button>
              )}
            </div>

            <div className="space-y-3 text-xs max-h-80 overflow-y-auto pr-1">
              {(selectedVmApp.answers || []).map((qa, idx) => (
                <div key={idx} className="bg-[#120636] border border-white/10 rounded p-3 space-y-1">
                  <div className="font-bold text-[#00AEEF]">
                    {idx + 1}. {qa.question}
                  </div>
                  <div className="text-slate-100 whitespace-pre-line">{qa.answer}</div>
                </div>
              ))}
            </div>

            <div className="bg-[#1B0A4E] border border-[#00AEEF]/40 rounded-lg p-4 space-y-3 text-xs">
              <div className="font-bold uppercase text-[#CCFF00]">Record Screening Decision</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={vmDecisionStatus}
                  onChange={(e) => setVmDecisionStatus(e.target.value)}
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-bold"
                >
                  <option value="SUBMITTED">Submitted</option>
                  <option value="SHORTLISTED">Shortlisted</option>
                  <option value="SELECTED_FINALIST">Selected Finalist</option>
                  <option value="NOT_SELECTED">Not Selected</option>
                </select>
                <input
                  type="text"
                  value={vmDecisionNotes}
                  onChange={(e) => setVmDecisionNotes(e.target.value)}
                  placeholder="Jury / screening notes..."
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedVmApp(null)}
                  className="px-4 py-2 bg-white/10 text-white rounded font-bold uppercase cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={savingVm}
                  onClick={async () => {
                    setSavingVm(true);
                    try {
                      const res = await fetch(`/api/admin/vm-applications/${selectedVmApp.id}/decision`, {
                        method: 'PATCH',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify({
                          screening_status: vmDecisionStatus,
                          screening_notes: vmDecisionNotes,
                        }),
                      });
                      if (res.ok) {
                        showToast('Screening decision saved.');
                        setSelectedVmApp(null);
                        await loadVmData();
                      }
                    } finally {
                      setSavingVm(false);
                    }
                  }}
                  className="px-5 py-2 bg-[#22C55E] hover:bg-[#16A34A] text-[#0B0426] rounded font-extrabold uppercase cursor-pointer"
                >
                  {savingVm ? 'Saving...' : 'Save Decision'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
