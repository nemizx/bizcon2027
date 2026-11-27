import React, { useEffect, useState, useCallback } from 'react';
import {
  AdminRole,
  BadgeTemplate,
  EventSettings,
  RegistrationCategory,
} from '../types/bizcon';
import { INDIAN_STATES_LIST } from '../data/indiaGeoData';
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
  CheckCircle2,
  AlertCircle,
  Lock,
  Play,
  Plus,
  ArrowLeft,
  Upload,
} from 'lucide-react';

interface AdminDashboardProps {
  settings: EventSettings;
  categories: RegistrationCategory[];
  activeBadgeTemplate: BadgeTemplate;
  onBackToPublicSite: () => void;
  onPublicDataChanged: () => void;
}

type AdminTab =
  | 'ANALYTICS'
  | 'REGISTRATIONS'
  | 'CATEGORIES'
  | 'PAYMENT_GATEWAY'
  | 'BADGE_STUDIO'
  | 'CHECKIN_SCANNER'
  | 'EVENT_CMS'
  | 'USERS_AUDIT';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  settings,
  categories,
  activeBadgeTemplate,
  onBackToPublicSite,
  onPublicDataChanged,
}) => {
  // Authentication State (In-memory Bearer token per securecoder-persona)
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

  const [activeTab, setActiveTab] = useState<AdminTab>('ANALYTICS');
  const [toastMessage, setToastMessage] = useState<string>('');

  // Analytics State
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsIncludeTest, setAnalyticsIncludeTest] = useState<boolean>(true);
  const [analyticsCategoryFilter, setAnalyticsCategoryFilter] = useState<string>('');
  const [analyticsStateFilter, setAnalyticsStateFilter] = useState<string>('');

  // Registrations & Transactions State
  const [registrationsList, setRegistrationsList] = useState<any[]>([]);
  const [transactionsList, setTransactionsList] = useState<any[]>([]);
  const [emailsList, setEmailsList] = useState<any[]>([]);
  const [regSearch, setRegSearch] = useState<string>('');
  const [regStatusFilter, setRegStatusFilter] = useState<string>('');
  const [regCategoryFilter, setRegCategoryFilter] = useState<string>('');
  const [regStateFilter, setRegStateFilter] = useState<string>('');

  // Categories Form State
  const [editingCategory, setEditingCategory] = useState<Partial<RegistrationCategory> | null>(
    null
  );

  // Payment Gateway State
  const [gatewayInfo, setGatewayInfo] = useState<any>(null);
  const [gwMode, setGwMode] = useState<'TEST' | 'LIVE'>('TEST');
  const [gwKeyId, setGwKeyId] = useState<string>('');
  const [gwKeySecret, setGwKeySecret] = useState<string>('');
  const [gwWebhookSecret, setGwWebhookSecret] = useState<string>('');
  const [simRefId, setSimRefId] = useState<string>('');
  const [simScenario, setSimScenario] = useState<string>('VALID_PAID');
  const [lastSimEventId, setLastSimEventId] = useState<string>('');
  const [simResultBanner, setSimResultBanner] = useState<string>('');

  // CMS Settings Form State
  const [cmsDraft, setCmsDraft] = useState<EventSettings>(settings);

  // Admin Users & Audit Logs State
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [newUserName, setNewUserName] = useState<string>('');
  const [newUserEmail, setNewUserEmail] = useState<string>('');
  const [newUserPassword, setNewUserPassword] = useState<string>('');
  const [newUserRole, setNewUserRole] = useState<AdminRole>('REGISTRATION_ADMIN');

  useEffect(() => {
    setCmsDraft(settings);
  }, [settings]);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsFirstRunSetup(Boolean(d.needsFirstRunSetup));
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(''), 4500);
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
        setActiveTab('ANALYTICS');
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
      }).catch(() => {});
    }
    setAuthToken('');
    setCurrentUser(null);
  };

  // Data Loaders for Active Tab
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

  const loadRegistrations = useCallback(async () => {
    if (!authToken || currentUser?.role === 'EVENT_STAFF') return;
    const params = new URLSearchParams();
    if (regSearch.trim()) params.set('search', regSearch.trim());
    if (regStatusFilter) params.set('status', regStatusFilter);
    if (regCategoryFilter) params.set('category', regCategoryFilter);
    if (regStateFilter) params.set('state', regStateFilter);

    const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setRegistrationsList(data.registrations || []);
      setTransactionsList(data.transactions || []);
      setEmailsList(data.emails || []);
    }
  }, [
    authToken,
    currentUser?.role,
    regSearch,
    regStatusFilter,
    regCategoryFilter,
    regStateFilter,
  ]);

  const loadPaymentGateway = useCallback(async () => {
    if (!authToken || currentUser?.role !== 'SUPER_ADMIN') return;
    const res = await fetch('/api/admin/payment-gateway', {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      setGatewayInfo(data);
      setGwMode(data.mode || 'TEST');
      setGwKeyId(data.keyId || '');
      if (!simRefId && data.pendingTransactions?.length > 0) {
        setSimRefId(data.pendingTransactions[0].reference_id);
      }
    }
  }, [authToken, currentUser?.role, simRefId]);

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

  useEffect(() => {
    if (!authToken) return;
    if (activeTab === 'ANALYTICS') loadAnalytics();
    if (activeTab === 'REGISTRATIONS') loadRegistrations();
    if (activeTab === 'PAYMENT_GATEWAY') loadPaymentGateway();
    if (activeTab === 'USERS_AUDIT') loadUsersAndAudit();
  }, [
    authToken,
    activeTab,
    loadAnalytics,
    loadRegistrations,
    loadPaymentGateway,
    loadUsersAndAudit,
  ]);

  const exportRegistrationsCsv = () => {
    if (registrationsList.length === 0) return;
    const headers = [
      'Registration_ID',
      'Full_Name',
      'Email',
      'Phone',
      'Company',
      'Designation',
      'Industry',
      'City',
      'State',
      'Category',
      'Locked_Fee_INR',
      'Registration_Status',
      'Payment_Status',
      'Public_Profile_Consent',
      'Public_Photo_Consent',
      'Created_At',
      'Confirmed_At',
    ];
    const rows = registrationsList.map((r) =>
      [
        r.registration_number || 'PENDING',
        `"${(r.full_name || '').replace(/"/g, '""')}"`,
        r.email,
        r.phone,
        `"${(r.company || '').replace(/"/g, '""')}"`,
        `"${(r.designation || '').replace(/"/g, '""')}"`,
        `"${(r.industry || '').replace(/"/g, '""')}"`,
        r.city,
        r.state,
        r.category_name_snapshot,
        r.locked_fee_inr,
        r.registration_status,
        r.payment_status,
        r.consent_public_profile ? 'YES' : 'NO',
        r.consent_public_photo ? 'YES' : 'NO',
        r.created_at,
        r.confirmed_at || '',
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MIG_BIZCON_2027_Registrations_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ==========================================================================
  // RENDER 1: STRICT CREDENTIAL LOGIN OR FIRST-RUN SUPER ADMIN SETUP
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
            <ArrowLeft className="w-4 h-4" /> Return to Public Website
          </button>
        </div>

        <div className="max-w-md w-full mx-auto bg-[#14073A] border-2 border-[#00AEEF] rounded-lg p-6 sm:p-8 shadow-2xl my-12">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                {needsFirstRunSetup
                  ? 'INITIAL SYSTEM BOOTSTRAP'
                  : 'ROLE-RESTRICTED COMMAND CENTER'}
              </div>
              <h1 className="font-display text-3xl font-extrabold uppercase text-white">
                {needsFirstRunSetup
                  ? 'CLAIM SUPER ADMIN ACCOUNT'
                  : 'ADMINISTRATOR SIGN IN'}
              </h1>
            </div>
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
          </div>

          <p className="text-xs text-slate-300 mb-5 leading-relaxed">
            {needsFirstRunSetup
              ? 'No Super Admin account has been claimed yet. Create your primary Super Admin credentials below to lock initial bootstrap and manage MIG BIZCON 2027.'
              : 'Sign in with your authorised Super Admin, Registration Admin, or Event Staff credentials.'}
          </p>

          {authError && (
            <div className="mb-4 bg-[#3B0A26] border border-[#E11D74] text-white p-3 rounded text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#E11D74] shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {authLoading ? (
            <div className="py-8 text-center text-xs text-slate-300">
              Checking security configuration...
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {needsFirstRunSetup && (
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                    Administrator Full Name *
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
                  Administrator Email *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="admin@migindia.org"
                  className="w-full bg-[#1C0B50] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                  Password {needsFirstRunSetup ? '(Min. 8 characters)' : ''} *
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
                className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                {needsFirstRunSetup
                  ? 'CLAIM SUPER ADMIN & LOCK SETUP >>'
                  : 'SIGN IN TO DASHBOARD >>'}
              </button>
            </form>
          )}
        </div>

        <div className="text-center text-xs text-slate-400">
          MIG BIZCON 2027 Administrative Console · Server-Enforced RBAC &amp; Audit Logging
        </div>
      </div>
    );
  }

  // ==========================================================================
  // RENDER 2: AUTHENTICATED ROLE-RESTRICTED ADMIN WORKSPACE
  // ==========================================================================
  const navItems: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    roles: AdminRole[];
  }[] = [
    {
      id: 'ANALYTICS',
      label: 'Analytics & Revenue',
      icon: <BarChart3 className="w-4 h-4" />,
      roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
    },
    {
      id: 'REGISTRATIONS',
      label: 'Delegates & Emails',
      icon: <Users className="w-4 h-4" />,
      roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
    },
    {
      id: 'CATEGORIES',
      label: 'Categories & Pricing',
      icon: <Tags className="w-4 h-4" />,
      roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
    },
    {
      id: 'PAYMENT_GATEWAY',
      label: 'Razorpay & Webhooks',
      icon: <CreditCard className="w-4 h-4" />,
      roles: ['SUPER_ADMIN'],
    },
    {
      id: 'BADGE_STUDIO',
      label: 'Badge Studio (1080p)',
      icon: <Palette className="w-4 h-4" />,
      roles: ['SUPER_ADMIN'],
    },
    {
      id: 'CHECKIN_SCANNER',
      label: 'QR Gate Check-In',
      icon: <QrCode className="w-4 h-4" />,
      roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN', 'EVENT_STAFF'],
    },
    {
      id: 'EVENT_CMS',
      label: 'Event CMS & Logos',
      icon: <FileText className="w-4 h-4" />,
      roles: ['SUPER_ADMIN', 'REGISTRATION_ADMIN'],
    },
    {
      id: 'USERS_AUDIT',
      label: 'Admin Roles & Audit',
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
      <header className="bg-[#160840] border-b border-[#00AEEF]/35 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
          <div className="border-l border-white/15 pl-4">
            <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
              OPERATIONS &amp; GOVERNANCE CONSOLE
            </div>
            <div className="text-xs font-bold text-white">
              {currentUser.name} ·{' '}
              <span className="text-[#CCFF00] font-mono">{currentUser.role}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToPublicSite}
            className="px-3.5 py-1.5 bg-[#220E5E] hover:bg-[#2C1478] text-xs font-bold uppercase tracking-wider rounded border border-[#00AEEF]/40"
          >
            View Public Website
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

      {/* Role-Enforced Sub-Navigation */}
      <div className="bg-[#120634] border-b border-white/10 px-4 sm:px-6 overflow-x-auto">
        <div className="flex items-center gap-1 py-2">
          {permittedNavItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded text-xs font-bold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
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

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* ================================================================= */}
        {/* TAB 1: ANALYTICS & REVENUE DASHBOARD                              */}
        {/* ================================================================= */}
        {activeTab === 'ANALYTICS' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  REAL-TIME DATABASE TELEMETRY · ZERO INVENTED NUMBERS
                </div>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  EXECUTIVE ANALYTICS &amp; FINANCIAL RECONCILIATION
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2 bg-[#1D0C50] px-3 py-1.5 rounded border border-white/15 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyticsIncludeTest}
                    onChange={(e) => setAnalyticsIncludeTest(e.target.checked)}
                    className="accent-[#00AEEF]"
                  />
                  <span>Include Sandbox/Test Mode Transactions</span>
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
                  title="Refresh analytics"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {analytics && (
              <>
                {/* Top KPI Strip */}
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
                      Pending Payment
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[#F59E0B] tabular-nums mt-1">
                      {analytics.registrationOverview.pendingPayments}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-slate-400">
                      Failed / Expired
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[#E11D74] tabular-nums mt-1">
                      {analytics.registrationOverview.failedPayments}
                    </div>
                  </div>
                  <div className="bg-[#160840] border border-[#22C55E]/40 rounded-lg p-4">
                    <div className="text-[11px] font-mono uppercase text-[#22C55E]">
                      Net Confirmed Revenue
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

                {/* Category Breakdown & Geographical Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-[#160840] border border-white/15 rounded-lg p-5">
                    <h3 className="font-display text-2xl font-bold uppercase text-white mb-4">
                      REVENUE &amp; REGISTRATIONS BY CATEGORY
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/15 text-slate-400 font-mono uppercase">
                            <th className="py-2">Category</th>
                            <th className="py-2 text-right">Total</th>
                            <th className="py-2 text-right">Confirmed</th>
                            <th className="py-2 text-right">Net Revenue (INR)</th>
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
                  </div>

                  <div className="bg-[#160840] border border-white/15 rounded-lg p-5">
                    <h3 className="font-display text-2xl font-bold uppercase text-white mb-4">
                      GEOGRAPHICAL &amp; BUSINESS DISTRIBUTION
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <div className="font-mono uppercase text-[#00AEEF] mb-2">
                          Top States
                        </div>
                        {analytics.geographicalOverview.byState.length === 0 ? (
                          <div className="text-slate-400">No confirmed registrations yet</div>
                        ) : (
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
                        )}
                      </div>

                      <div>
                        <div className="font-mono uppercase text-[#00AEEF] mb-2">
                          Top Cities
                        </div>
                        {analytics.geographicalOverview.topCities.length === 0 ? (
                          <div className="text-slate-400">No confirmed registrations yet</div>
                        ) : (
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
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                      <span className="text-slate-300">
                        Unique Participating Companies / Organisations
                      </span>
                      <span className="font-mono text-lg font-bold text-white tabular-nums">
                        {analytics.businessOverview.uniqueCompaniesCount}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: DELEGATES, REGISTRATIONS & EMAIL LOGS                      */}
        {/* ================================================================= */}
        {activeTab === 'REGISTRATIONS' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  DELEGATE DIRECTORY &amp; TRANSACTION MANAGEMENT
                </div>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  MANAGE REGISTRATIONS ({registrationsList.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <input
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Search name, email, phone, MIG27-..."
                  className="bg-[#120636] border border-white/20 rounded px-3 py-2 text-white w-56"
                />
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
                <button
                  type="button"
                  onClick={exportRegistrationsCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00AEEF] text-[#0B0426] font-bold uppercase rounded"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
            </div>

            {/* Registrations Data Grid */}
            <div className="bg-[#160840] border border-white/15 rounded-lg overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#1D0C50] border-b border-white/15 text-slate-300 font-mono uppercase">
                    <th className="py-3 px-4">Reg ID</th>
                    <th className="py-3 px-4">Delegate &amp; Contact</th>
                    <th className="py-3 px-4">Company &amp; Location</th>
                    <th className="py-3 px-4">Category &amp; Locked Fee</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Public Wall</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {registrationsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No registration records found matching current filters.
                      </td>
                    </tr>
                  ) : (
                    registrationsList.map((r) => (
                      <tr key={r.id} className="hover:bg-[#1C0B4E]/50">
                        <td className="py-3 px-4 font-mono font-bold text-[#CCFF00] tabular-nums">
                          {r.registration_number || 'PENDING'}
                          {Boolean(r.is_test_payment) && (
                            <span className="block text-[10px] text-[#00AEEF]">
                              TEST MODE
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-white">{r.full_name}</div>
                          <div className="text-slate-300">{r.email}</div>
                          <div className="font-mono text-slate-400 tabular-nums">
                            {r.phone}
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
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <div
                            className={`font-bold ${
                              r.registration_status === 'CONFIRMED'
                                ? 'text-[#22C55E]'
                                : r.registration_status === 'CANCELLED'
                                ? 'text-[#E11D74]'
                                : 'text-[#F59E0B]'
                            }`}
                          >
                            {r.registration_status}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Payment: {r.payment_status}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(r.consent_public_profile)}
                              onChange={async (e) => {
                                await fetch(`/api/admin/registrations/${r.id}`, {
                                  method: 'PATCH',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${authToken}`,
                                  },
                                  body: JSON.stringify({
                                    consent_public_profile: e.target.checked,
                                  }),
                                });
                                loadRegistrations();
                                onPublicDataChanged();
                                showToast('Updated public wall visibility.');
                              }}
                              className="accent-[#00AEEF]"
                            />
                            <span>Profile</span>
                          </label>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(
                                `/api/admin/registrations/${r.id}/resend-email`,
                                {
                                  method: 'POST',
                                  headers: { Authorization: `Bearer ${authToken}` },
                                }
                              );
                              loadRegistrations();
                              showToast(`Confirmation email resent to ${r.email}`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#241063] hover:bg-[#311682] text-white rounded border border-white/15"
                          >
                            <Mail className="w-3 h-3 text-[#00AEEF]" /> Resend Email
                          </button>

                          {currentUser.role === 'SUPER_ADMIN' &&
                            r.payment_status === 'PAID' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(
                                    `/api/admin/registrations/${r.id}/refund`,
                                    {
                                      method: 'POST',
                                      headers: {
                                        Authorization: `Bearer ${authToken}`,
                                      },
                                    }
                                  );
                                  loadRegistrations();
                                  onPublicDataChanged();
                                  showToast(`Marked ${r.email} as REFUNDED.`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#3B0A26] hover:bg-[#520E35] text-white rounded border border-[#E11D74]"
                              >
                                Refund
                              </button>
                            )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Transactional Email Delivery Log */}
            <div className="bg-[#160840] border border-white/15 rounded-lg p-5">
              <h3 className="font-display text-2xl font-bold uppercase text-white mb-3">
                TRANSACTIONAL EMAIL NOTIFICATION LOG ({emailsList.length})
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto text-xs">
                {emailsList.map((em) => (
                  <div
                    key={em.id}
                    className="flex flex-wrap items-center justify-between bg-[#120636] px-3.5 py-2 rounded border border-white/10"
                  >
                    <div>
                      <span className="font-mono text-[#00AEEF] font-bold">
                        [{em.template_type}]
                      </span>{' '}
                      <span className="font-bold text-white">{em.subject}</span>
                      <span className="text-slate-400"> → {em.recipient_email}</span>
                    </div>
                    <div className="font-mono text-[11px] text-[#22C55E]">
                      {em.delivery_status} · {new Date(em.sent_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: REGISTRATION CATEGORIES & DYNAMIC PRICING                  */}
        {/* ================================================================= */}
        {activeTab === 'CATEGORIES' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  DYNAMIC FEE MANAGEMENT · ZERO HARDCODED PRICES
                </div>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  REGISTRATION CATEGORIES &amp; PRICING
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Changing category fees updates future registrations immediately while preserving
                  the originally locked fee on existing registrations.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setEditingCategory({
                    name: '',
                    description: '',
                    fee_inr: 3000,
                    early_bird_fee_inr: null,
                    early_bird_until: '2026-12-15',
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
                        {cat.discount_label || 'CATEGORY'}
                      </span>
                      <span
                        className={`text-xs font-bold uppercase ${
                          cat.active ? 'text-[#22C55E]' : 'text-slate-500'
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
                      <div>
                        Standard Fee:{' '}
                        <strong className="font-mono text-base text-white tabular-nums">
                          ₹{cat.fee_inr.toLocaleString('en-IN')}
                        </strong>
                      </div>
                      {cat.early_bird_fee_inr && (
                        <div className="text-[#CCFF00]">
                          Early Bird: ₹{cat.early_bird_fee_inr.toLocaleString('en-IN')} (till{' '}
                          {cat.early_bird_until})
                        </div>
                      )}
                      <div className="text-slate-400">
                        Confirmed: {cat.confirmed_count ?? 0} / {cat.capacity ?? 'Unlimited'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingCategory(cat)}
                      className="px-4 py-2 bg-[#231060] hover:bg-[#2F167D] text-white border border-[#00AEEF]/40 text-xs font-bold uppercase rounded"
                    >
                      Edit Pricing &amp; Rules
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {editingCategory && (
              <div className="bg-[#1A0B4C] border-2 border-[#00AEEF] rounded-lg p-6 space-y-4">
                <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                  {editingCategory.id ? `EDIT CATEGORY: ${editingCategory.name}` : 'CREATE NEW CATEGORY'}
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
                      Standard Registration Fee (INR) *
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
                      Early-Bird Fee (INR, Optional)
                    </label>
                    <input
                      type="number"
                      value={editingCategory.early_bird_fee_inr ?? ''}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          early_bird_fee_inr: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Early-Bird Valid Until (YYYY-MM-DD)
                    </label>
                    <input
                      type="date"
                      value={editingCategory.early_bird_until || ''}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          early_bird_until: e.target.value || null,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Additional Discount (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={editingCategory.discount_percent ?? 0}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          discount_percent: Number(e.target.value),
                        })
                      }
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 font-bold uppercase mb-1">
                      Capacity Limit (Optional)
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
                      Category Description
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
                      Category Active for Public Registration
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
                        showToast('Category pricing & settings saved.');
                      }
                    }}
                    className="px-5 py-2 bg-[#CCFF00] text-[#0B0426] rounded text-xs font-extrabold uppercase"
                  >
                    Save Category Configuration
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: RAZORPAY PAYMENT GATEWAY & SIGNED WEBHOOK SIMULATOR        */}
        {/* ================================================================= */}
        {activeTab === 'PAYMENT_GATEWAY' && currentUser.role === 'SUPER_ADMIN' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left 6 Cols: Admin -> Settings -> Payment Gateway Configuration */}
              <div className="lg:col-span-6 bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono uppercase text-[#00AEEF]">
                      ADMIN → SETTINGS → PAYMENT GATEWAY
                    </div>
                    <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                      RAZORPAY PAYMENT LINKS API
                    </h2>
                  </div>
                  <span className="font-mono text-xs px-2.5 py-1 rounded bg-[#1F0D54] border border-[#00AEEF]/40 text-[#CCFF00]">
                    {gatewayInfo?.connectionStatus || 'READY'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-[#120636] p-3.5 rounded border border-white/10">
                  <div>
                    <div className="text-slate-400">Payment Provider</div>
                    <div className="font-bold text-white">Razorpay (INR / Paise)</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Last Verified Webhook</div>
                    <div className="font-mono text-[#00AEEF]">
                      {gatewayInfo?.lastWebhookAt
                        ? new Date(gatewayInfo.lastWebhookAt).toLocaleTimeString()
                        : 'Awaiting first webhook'}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400">Webhook Endpoint URL</div>
                    <code className="block mt-1 bg-black/40 px-2.5 py-1.5 rounded text-[#CCFF00] select-all">
                      {gatewayInfo?.webhookEndpointUrl}
                    </code>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Gateway Operating Mode
                    </label>
                    <div className="inline-flex bg-[#120636] p-1 rounded border border-white/15">
                      <button
                        type="button"
                        onClick={() => setGwMode('TEST')}
                        className={`px-4 py-1.5 rounded font-bold uppercase ${
                          gwMode === 'TEST'
                            ? 'bg-[#00AEEF] text-[#0B0426]'
                            : 'text-slate-300'
                        }`}
                      >
                        Test / Sandbox Mode
                      </button>
                      <button
                        type="button"
                        onClick={() => setGwMode('LIVE')}
                        className={`px-4 py-1.5 rounded font-bold uppercase ${
                          gwMode === 'LIVE'
                            ? 'bg-[#E11D74] text-white'
                            : 'text-slate-300'
                        }`}
                      >
                        Live Production Mode
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Razorpay Key ID
                    </label>
                    <input
                      type="text"
                      value={gwKeyId}
                      onChange={(e) => setGwKeyId(e.target.value)}
                      placeholder="rzp_test_... or rzp_live_..."
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Razorpay Key Secret (Server-Only Write-Only Storage){' '}
                      {gatewayInfo?.hasKeySecret && (
                        <span className="text-[#22C55E]">● Configured</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={gwKeySecret}
                      onChange={(e) => setGwKeySecret(e.target.value)}
                      placeholder="Leave blank to keep existing server secret"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Razorpay Webhook Secret (HMAC-SHA256){' '}
                      {gatewayInfo?.hasWebhookSecret && (
                        <span className="text-[#22C55E]">● Active on Server</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={gwWebhookSecret}
                      onChange={(e) => setGwWebhookSecret(e.target.value)}
                      placeholder="Enter new webhook secret to rotate"
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    />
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
                          keyId: gwKeyId,
                          keySecret: gwKeySecret,
                          webhookSecret: gwWebhookSecret,
                        }),
                      });
                      if (res.ok) {
                        setGwKeySecret('');
                        setGwWebhookSecret('');
                        loadPaymentGateway();
                        showToast('Razorpay configuration saved securely on server.');
                      }
                    }}
                    className="px-5 py-2.5 bg-[#00AEEF] text-[#0B0426] font-extrabold text-xs uppercase rounded"
                  >
                    Save Configuration
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch(
                        '/api/admin/payment-gateway/test-connection',
                        {
                          method: 'POST',
                          headers: { Authorization: `Bearer ${authToken}` },
                        }
                      );
                      const data = await res.json();
                      loadPaymentGateway();
                      showToast(data.message || 'Connection test completed.');
                    }}
                    className="px-4 py-2.5 bg-[#231060] hover:bg-[#2F167D] text-white border border-white/20 font-bold text-xs uppercase rounded"
                  >
                    Test Connection
                  </button>
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                  <div className="font-bold text-white">
                    Razorpay Webhook Setup Instructions:
                  </div>
                  <p>
                    1. In Razorpay Dashboard → Account &amp; Settings → Webhooks, click{' '}
                    <strong>+ Add New Webhook</strong>.
                  </p>
                  <p>
                    2. Paste the Webhook Endpoint URL above, set your Webhook Secret, and subscribe
                    to <code>payment_link.paid</code>, <code>payment_link.cancelled</code>,{' '}
                    <code>payment_link.expired</code>, and <code>payment.failed</code>.
                  </p>
                </div>
              </div>

              {/* Right 6 Cols: Built-In Signed Webhook Simulator & Verification Suite */}
              <div className="lg:col-span-6 bg-[#160840] border border-[#CCFF00]/40 rounded-lg p-6 space-y-4">
                <div>
                  <div className="text-xs font-mono uppercase text-[#CCFF00]">
                    CRYPTOGRAPHIC WEBHOOK QA &amp; ACCEPTANCE TEST SUITE
                  </div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    SIGNED WEBHOOK SIMULATOR
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Test real HMAC-SHA256 webhook verification, invalid signature rejection, and
                    duplicate webhook idempotency against any registration transaction.
                  </p>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Target Payment Reference ID
                    </label>
                    <select
                      value={simRefId}
                      onChange={(e) => setSimRefId(e.target.value)}
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white font-mono"
                    >
                      <option value="">-- Select Transaction Reference --</option>
                      {(gatewayInfo?.pendingTransactions || []).map((tx: any) => (
                        <option key={tx.id} value={tx.reference_id}>
                          {tx.reference_id} · {tx.full_name} (₹{tx.amount_inr} · {tx.status})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold uppercase text-slate-300 mb-1">
                      Webhook Verification Scenario
                    </label>
                    <select
                      value={simScenario}
                      onChange={(e) => setSimScenario(e.target.value)}
                      className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                    >
                      <option value="VALID_PAID">
                        1. Valid Signed Paid Webhook (payment_link.paid + HMAC-SHA256)
                      </option>
                      <option value="INVALID_SIGNATURE">
                        2. Forged / Invalid Signature Webhook (Must Reject with HTTP 400)
                      </option>
                      <option value="DUPLICATE_EVENT">
                        3. Duplicate Webhook Delivery (Idempotency Check — Must Not Duplicate)
                      </option>
                      <option value="PAYMENT_FAILED">
                        4. Failed Payment Webhook (payment.failed — Issues Retry Notification)
                      </option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={!simRefId}
                    onClick={async () => {
                      const res = await fetch('/api/admin/webhooks/simulate', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${authToken}`,
                        },
                        body: JSON.stringify({
                          referenceId: simRefId,
                          scenario: simScenario,
                          customEventId:
                            simScenario === 'DUPLICATE_EVENT' ? lastSimEventId : undefined,
                        }),
                      });
                      const data = await res.json();
                      if (data.simulatedEventId && simScenario === 'VALID_PAID') {
                        setLastSimEventId(data.simulatedEventId);
                      }
                      setSimResultBanner(
                        `[${simScenario}] ${data.message} (Event ID: ${data.simulatedEventId})`
                      );
                      loadPaymentGateway();
                      onPublicDataChanged();
                    }}
                    className="w-full py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] disabled:opacity-40 text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" /> DISPATCH WEBHOOK TO /API/WEBHOOKS/RAZORPAY &gt;&gt;
                  </button>

                  {simResultBanner && (
                    <div className="bg-[#0B2E38] border border-[#00AEEF] p-3 rounded text-xs text-white font-mono">
                      {simResultBanner}
                    </div>
                  )}
                </div>

                {/* Webhook Events Audit Log Table */}
                <div className="pt-3 border-t border-white/10">
                  <div className="text-xs font-mono uppercase text-slate-400 mb-2">
                    RECENT WEBHOOK DELIVERIES &amp; SIGNATURE AUDIT
                  </div>
                  <div className="space-y-1.5 max-h-52 overflow-y-auto text-xs">
                    {(gatewayInfo?.webhookEvents || []).map((wh: any) => (
                      <div
                        key={wh.id}
                        className="bg-[#120636] px-3 py-2 rounded border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-white truncate">
                            {wh.event_type}{' '}
                            <span className="text-slate-400 text-[10px]">
                              ({wh.gateway_event_id})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">
                            {wh.processing_result}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded shrink-0 ${
                            wh.signature_valid
                              ? 'bg-[#092E20] text-[#22C55E]'
                              : 'bg-[#3B0A26] text-[#E11D74]'
                          }`}
                        >
                          {wh.signature_valid ? 'HMAC VALID' : 'INVALID SIG'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 5: VISUAL DRAG & DROP BADGE STUDIO                            */}
        {/* ================================================================= */}
        {activeTab === 'BADGE_STUDIO' && currentUser.role === 'SUPER_ADMIN' && (
          <BadgeStudioEditor
            authToken={authToken}
            activeTemplate={activeBadgeTemplate}
            onTemplateSaved={() => {
              onPublicDataChanged();
              showToast('Badge template saved and synced.');
            }}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 6: MOBILE-FIRST QR GATE CHECK-IN SCANNER                      */}
        {/* ================================================================= */}
        {activeTab === 'CHECKIN_SCANNER' && (
          <StaffCheckInScanner
            authToken={authToken}
            userRole={currentUser.role}
            staffName={currentUser.name}
          />
        )}

        {/* ================================================================= */}
        {/* TAB 7: EVENT CMS, BRAND LOGOS & MAP/WALL SETTINGS                 */}
        {/* ================================================================= */}
        {activeTab === 'EVENT_CMS' && (
          <div className="space-y-6">
            <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono uppercase text-[#00AEEF]">
                    CENTRAL EVENT &amp; CONTENT MANAGEMENT
                  </div>
                  <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                    EVENT CONFIGURATION, BRAND LOGOS &amp; PRIVACY THRESHOLDS
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/admin/settings', {
                      method: 'PUT',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${authToken}`,
                      },
                      body: JSON.stringify(cmsDraft),
                    });
                    if (res.ok) {
                      onPublicDataChanged();
                      showToast('Event settings and website content updated.');
                    }
                  }}
                  className="px-6 py-2.5 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-extrabold text-base uppercase tracking-wider rounded"
                >
                  Save All Event Settings &gt;&gt;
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
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, event_title: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Campaign Tagline
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.tagline}
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, tagline: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Dates Display Label
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.dates_display}
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, dates_display: e.target.value })
                    }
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
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, venue_name: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Full Venue Address
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.venue_address}
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, venue_address: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Hero Display Heading
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.hero_heading}
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, hero_heading: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Early-Bird / Status Ticker Text
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.early_bird_banner}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        early_bird_banner: e.target.value,
                      })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    About BIZCON Description
                  </label>
                  <textarea
                    rows={3}
                    value={cmsDraft.about_content}
                    onChange={(e) =>
                      setCmsDraft({ ...cmsDraft, about_content: e.target.value })
                    }
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
              </div>

              {/* Registration Open/Closed Status, Capacity & Map Privacy Threshold */}
              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="bg-[#120636] p-4 rounded border border-white/15">
                  <label className="flex items-center justify-between font-bold text-white cursor-pointer">
                    <span>Public Registration Open</span>
                    <input
                      type="checkbox"
                      checked={cmsDraft.registration_open}
                      onChange={(e) =>
                        setCmsDraft({
                          ...cmsDraft,
                          registration_open: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#00AEEF]"
                    />
                  </label>
                  <input
                    type="text"
                    value={cmsDraft.registration_closed_message}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        registration_closed_message: e.target.value,
                      })
                    }
                    placeholder="Message shown when registration is closed"
                    className="mt-2 w-full bg-[#1A0B4C] border border-white/15 rounded px-2.5 py-1.5 text-white"
                  />
                </div>

                <div className="bg-[#120636] p-4 rounded border border-white/15">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    3D Map Min. City Aggregation Threshold
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={cmsDraft.map_city_min_threshold}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        map_city_min_threshold: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#1A0B4C] border border-white/15 rounded px-3 py-1.5 text-white font-mono"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Cities with fewer registrations roll up into state totals (Default: 3).
                  </p>
                </div>

                <div className="bg-[#120636] p-4 rounded border border-white/15">
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Maximum Event Delegate Capacity
                  </label>
                  <input
                    type="number"
                    value={cmsDraft.max_capacity}
                    onChange={(e) =>
                      setCmsDraft({
                        ...cmsDraft,
                        max_capacity: Number(e.target.value),
                      })
                    }
                    className="w-full bg-[#1A0B4C] border border-white/15 rounded px-3 py-1.5 text-white font-mono"
                  />
                </div>
              </div>

              {/* Official MIG & BIZCON Logo Uploads */}
              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-[#120636] p-4 rounded border border-white/15 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-white">Official MIG Crest Logo</div>
                    <p className="text-slate-400 text-[11px]">
                      Upload official PNG/SVG override or use built-in MIG Gold Wreath Emblem
                    </p>
                  </div>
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
                          setCmsDraft({
                            ...cmsDraft,
                            mig_logo_url: String(reader.result),
                          });
                        reader.readAsDataURL(file);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="bg-[#120636] p-4 rounded border border-white/15 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-white">Official BIZCON 2027 Logo</div>
                    <p className="text-slate-400 text-[11px]">
                      Upload official PNG/SVG override or use 01A Future Forward lockup
                    </p>
                  </div>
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
                          setCmsDraft({
                            ...cmsDraft,
                            bizcon_logo_url: String(reader.result),
                          });
                        reader.readAsDataURL(file);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 8: SUPER ADMIN RBAC USER MANAGEMENT & AUDIT LOGS              */}
        {/* ================================================================= */}
        {activeTab === 'USERS_AUDIT' && currentUser.role === 'SUPER_ADMIN' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create & Manage Admin Accounts */}
            <div className="lg:col-span-5 bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 space-y-4">
              <div>
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  ROLE-BASED ACCESS CONTROL (RBAC)
                </div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  CREATE ADMIN OR STAFF ACCOUNT
                </h2>
              </div>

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
                    showToast('Created new administrator/staff account.');
                  } else {
                    showToast(data.error || 'Error creating user.');
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="e.g. Gate Operations Staff 1"
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="staff@migindia.org"
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Password (Min. 8 chars) *
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase text-slate-300 mb-1">
                    Permission Role *
                  </label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as AdminRole)}
                    className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
                  >
                    <option value="REGISTRATION_ADMIN">
                      REGISTRATION ADMIN (Registrations, Categories, Wall, Reports)
                    </option>
                    <option value="EVENT_STAFF">
                      EVENT STAFF (QR Gate Scanner &amp; Daily Attendance Only)
                    </option>
                    <option value="SUPER_ADMIN">
                      SUPER ADMIN (Full System, Gateway Secrets &amp; RBAC)
                    </option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#00AEEF] text-[#0B0426] font-extrabold uppercase rounded"
                >
                  Create Authorised Account
                </button>
              </form>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="text-xs font-mono uppercase text-slate-400">
                  ACTIVE ADMIN &amp; STAFF ACCOUNTS ({adminUsers.length})
                </div>
                {adminUsers.map((u) => (
                  <div
                    key={u.id}
                    className="bg-[#120636] px-3 py-2 rounded border border-white/10 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{u.name}</div>
                      <div className="text-slate-400">{u.email}</div>
                    </div>
                    <span className="font-mono text-[11px] text-[#CCFF00]">{u.role}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Immutable Audit Logs */}
            <div className="lg:col-span-7 bg-[#160840] border border-white/15 rounded-lg p-5 space-y-4">
              <div>
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  SECURITY &amp; GOVERNANCE TRAIL
                </div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                  IMMUTABLE ADMINISTRATIVE AUDIT LOGS ({auditLogs.length})
                </h2>
              </div>

              <div className="space-y-2 max-h-[540px] overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-[#120636] p-3 rounded border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#00AEEF]">
                        [{log.action}]
                      </span>{' '}
                      <span className="font-bold text-white">{log.entity_modified}</span>
                      <div className="text-slate-400 text-[11px]">
                        By {log.user_email} ({log.user_role}) · {log.details_json}
                      </div>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {new Date(log.timestamp).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
