import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  BadgeTemplate,
  EventSettings,
  ProgramSession,
  RegistrationCategory,
} from './types/bizcon';
import { INITIAL_BADGE_TEMPLATE } from './data/defaultBadgeTemplate';
import {
  BizconLogoLockup,
  FlameUniversityWhiteVector,
  FutureForwardHeroHeadline,
  MigOfficialCrest,
  PartnerSponsorStrip,
  PixelChevronMatrix,
  PixelDisplayText,
} from './components/BrandGraphics';
import { IndiaMap3D } from './components/IndiaMap3D';
import { LiveRegistrationWall } from './components/LiveRegistrationWall';
import { RegistrationWizardModal } from './components/RegistrationWizardModal';
import { AttendeeTicketModal } from './components/AttendeeTicketModal';
import { AdminDashboard } from './components/AdminDashboard';
import {
  MapPin,
  ExternalLink,
  ChevronDown,
  Mail,
  Phone,
  Globe,
  Clock,
  Lock,
  QrCode,
  ArrowRight,
  Menu,
  X,
  Award,
  Car,
  UserCheck,
  Check,
  Edit3,
  Layers,
} from 'lucide-react';

export default function App() {
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [categories, setCategories] = useState<RegistrationCategory[]>([]);
  const [sessions, setSessions] = useState<ProgramSession[]>([]);
  const [liveStats, setLiveStats] = useState<{
    totalConfirmed: number;
    statesRepresented: number;
    citiesRepresented: number;
  }>({
    totalConfirmed: 0,
    statesRepresented: 0,
    citiesRepresented: 0,
  });
  const [badgeTemplate, setBadgeTemplate] = useState<BadgeTemplate>(
    INITIAL_BADGE_TEMPLATE
  );

  // Navigation & Modal States
  const [viewMode, setViewMode] = useState<'PUBLIC' | 'ADMIN'>('PUBLIC');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [regModalOpen, setRegModalOpen] = useState<boolean>(false);
  const [preselectedCategoryId, setPreselectedCategoryId] = useState<
    string | undefined
  >(undefined);

  const [ticketModalOpen, setTicketModalOpen] = useState<boolean>(false);
  const [activeTicketToken, setActiveTicketToken] = useState<string | null>(
    null
  );
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq_1');
  const [legalModalOpen, setLegalModalOpen] = useState<boolean>(false);

  // Logged-in User State (via E-Mail OTP)
  const [loggedInUser, setLoggedInUser] = useState<{
    token: string;
    email: string;
    name: string;
  } | null>(() => {
    const savedToken = localStorage.getItem('bizcon_user_token');
    const savedEmail = localStorage.getItem('bizcon_user_email');
    const savedName = localStorage.getItem('bizcon_user_name');
    if (savedToken && savedEmail) {
      return {
        token: savedToken,
        email: savedEmail,
        name: savedName || savedEmail,
      };
    }
    return null;
  });

  // Track the logged-in user's selected session IDs for homepage calendar interaction
  const [userSelectedSessions, setUserSelectedSessions] = useState<string[]>([]);
  const [activeCalendarDay, setActiveCalendarDay] = useState<1 | 2>(1);
  const [savingSlotGroup, setSavingSlotGroup] = useState<string | null>(null);

  // Real-time Countdown to 8 January 2027 08:30 IST
  const [countdown, setCountdown] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  }>({ days: 40, hours: 6, minutes: 30, seconds: 0 });

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/public/bootstrap');
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        setCategories(data.categories || []);
        setSessions(data.sessions || []);
        setLiveStats(
          data.stats || {
            totalConfirmed: 0,
            statesRepresented: 0,
            citiesRepresented: 0,
          }
        );
        if (data.badgeTemplate) {
          setBadgeTemplate(data.badgeTemplate);
        }
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const fetchUserTicketSelections = useCallback(async (token: string) => {
    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(token)}`);
      if (res.ok) {
        const data = await res.json();
        setUserSelectedSessions(data.selected_sessions || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
    const params = new URLSearchParams(window.location.search);
    const urlTicket = params.get('ticket');
    if (urlTicket) {
      setActiveTicketToken(urlTicket);
      setTicketModalOpen(true);
    }
    if (params.get('admin') === '1') {
      setViewMode('ADMIN');
    }
  }, [fetchBootstrap]);

  useEffect(() => {
    if (loggedInUser?.token) {
      fetchUserTicketSelections(loggedInUser.token);
    } else {
      setUserSelectedSessions([]);
    }
  }, [loggedInUser, fetchUserTicketSelections]);

  useEffect(() => {
    const targetTime = new Date('2027-01-08T08:30:00+05:30').getTime();
    const updateClock = () => {
      const diff = Math.max(0, targetTime - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setCountdown({ days, hours, minutes, seconds });
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const openRegistrationWithCategory = (catId?: string) => {
    setPreselectedCategoryId(catId);
    setRegModalOpen(true);
  };

  // Group sessions by day_date and slot_id for the Dynamic Calendar
  const groupedSlotsByDay = useMemo(() => {
    const map: Record<1 | 2, { slotGroup: string; items: ProgramSession[] }[]> = {
      1: [],
      2: [],
    };
    ([1, 2] as const).forEach((day) => {
      const targetDate = day === 1 ? '2027-01-08' : '2027-01-09';
      const daySessions = sessions
        .filter((s) => s.day_date === targetDate)
        .sort((a, b) => a.sort_order - b.sort_order);
      const groups: { slotGroup: string; items: ProgramSession[] }[] = [];
      for (const sess of daySessions) {
        let group = groups.find((g) => g.slotGroup === sess.slot_id);
        if (!group) {
          group = { slotGroup: sess.slot_id, items: [] };
          groups.push(group);
        }
        group.items.push(sess);
      }
      map[day] = groups;
    });
    return map;
  }, [sessions]);

  const handleSelectConcurrentSessionFromHomepage = async (
    targetSession: ProgramSession,
    slotItems: ProgramSession[]
  ) => {
    if (!loggedInUser?.token) {
      setActiveTicketToken(null);
      setTicketModalOpen(true);
      return;
    }

    const slotIds = new Set(slotItems.map((s) => s.id));
    const filtered = userSelectedSessions.filter((id) => !slotIds.has(id));
    const alreadyPicked = userSelectedSessions.includes(targetSession.id);
    const nextSelected = alreadyPicked
      ? filtered
      : [...filtered, targetSession.id];

    setUserSelectedSessions(nextSelected);
    setSavingSlotGroup(targetSession.slot_id);
    try {
      const res = await fetch(
        `/api/tickets/${encodeURIComponent(loggedInUser.token)}/sessions`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_ids: nextSelected }),
        }
      );
      if (res.ok) {
        await fetchBootstrap();
      }
    } finally {
      setSavingSlotGroup(null);
    }
  };

  if (!settings) {
    return (
      <div className="min-h-screen bizcon-scanlines flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BizconLogoLockup size="lg" />
          <div className="text-xs font-mono uppercase tracking-widest text-[#00AEEF]">
            LOADING MIG BIZCON 2027...
          </div>
        </div>
      </div>
    );
  }

  if (viewMode === 'ADMIN') {
    return (
      <AdminDashboard
        settings={settings}
        categories={categories}
        sessions={sessions}
        activeBadgeTemplate={badgeTemplate}
        onBackToPublicSite={() => {
          setViewMode('PUBLIC');
          fetchBootstrap();
        }}
        onSwitchToUserLogin={() => {
          setViewMode('PUBLIC');
          setActiveTicketToken(null);
          setTicketModalOpen(true);
        }}
        onPublicDataChanged={fetchBootstrap}
      />
    );
  }

  // Ensure tagline never duplicates "FUTURE FORWARD"
  const cleanTagline =
    settings.tagline &&
    !settings.tagline.toUpperCase().includes('FUTURE FORWARD')
      ? settings.tagline
      : 'The future of business is being shaped today.';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#14073A] flex flex-col">
      {/* =================================================================== */}
      {/* PERSISTENT 3-ZONE TOP NAVIGATION BAR (01A ROYAL INDIGO)             */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 bg-[#120636]/95 backdrop-blur-md border-b border-[#00AEEF]/30 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-6">
          {/* Zone 1: Official RR Kabel Presents MIG Bizcon 2027 Logo */}
          <a
            href="#home"
            className="whitespace-nowrap shrink-0 focus:outline-none"
            aria-label="MIG BIZCON 2027 Home"
          >
            <BizconLogoLockup
              size="sm"
              bizconLogoUrl={settings.bizcon_logo_url}
            />
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 font-display text-xl font-bold uppercase tracking-wider text-slate-200">
            <a
              href="#about"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="#agenda"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              Dynamic Calendar
            </a>
            <a
              href="#delegate-passes"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              Passes
            </a>
            <a
              href="#india-map"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              India Map
            </a>
            <button
              type="button"
              onClick={() => {
                setActiveTicketToken(loggedInUser?.token || null);
                setTicketModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-[#CCFF00] hover:text-[#00AEEF] transition-colors uppercase whitespace-nowrap shrink-0"
            >
              <UserCheck className="w-4 h-4" />
              {loggedInUser
                ? `My Pass (${loggedInUser.name.split(' ')[0]})`
                : 'Sign In / My Pass'}
            </button>
          </nav>

          {/* Zone 3: Primary Conversion CTA + Official MIG Crest */}
          <div className="flex items-center gap-3.5 shrink-0">
            <MigOfficialCrest
              size="sm"
              migLogoUrl={settings.mig_logo_url}
              className="hidden sm:inline-flex"
            />
            <button
              type="button"
              onClick={() => openRegistrationWithCategory()}
              className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-xl uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap shrink-0"
            >
              REGISTER &gt;
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-2 text-slate-200 hover:text-white"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#160840] border-t border-[#00AEEF]/30 px-6 py-4 space-y-3 font-display text-xl uppercase">
            <a
              href="#home"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              Home
            </a>
            <a
              href="#about"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              About
            </a>
            <a
              href="#agenda"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              Dynamic Calendar
            </a>
            <a
              href="#delegate-passes"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              Passes
            </a>
            <a
              href="#india-map"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              India Map
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveTicketToken(loggedInUser?.token || null);
                setTicketModalOpen(true);
              }}
              className="block text-left text-[#CCFF00] font-bold uppercase"
            >
              {loggedInUser
                ? `My Pass (${loggedInUser.name})`
                : 'Sign In (User / Admin)'}
            </button>
          </div>
        )}
      </header>

      {/* =================================================================== */}
      {/* PAGE 1: HERO SECTION (01A FUTURE FORWARD · BIG SHOULDERS + PIXELS)  */}
      {/* =================================================================== */}
      <section
        id="home"
        className="relative overflow-hidden bizcon-scanlines py-14 lg:py-16 border-b border-[#00AEEF]/25 text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column (7 Cols): FUTURE FORWARD Headline, Dates, FLAME Logo & CTAs */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded bg-white/10 border border-white/15 text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                <span>A NATIONAL BUSINESS CONCLAVE &amp; EXHIBITION</span>
              </div>

              <FutureForwardHeroHeadline />

              <p className="text-xl sm:text-2xl font-semibold text-white/95 max-w-2xl">
                {cleanTagline}
              </p>

              <div className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide flex flex-wrap items-center gap-x-3 gap-y-1 text-white">
                <span>08–09 JAN 2027</span>
                <span className="text-[#00AEEF]">&rsaquo;</span>
                <span>FLAME UNIVERSITY, PUNE</span>
              </div>

              <PartnerSponsorStrip />

              {/* Event Countdown Clock */}
              <div className="grid grid-cols-4 gap-3 max-w-lg pt-1">
                {[
                  { label: 'DAYS', value: countdown.days },
                  { label: 'HOURS', value: countdown.hours },
                  { label: 'MINUTES', value: countdown.minutes },
                  { label: 'SECONDS', value: countdown.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="bg-white/10 backdrop-blur-xs border border-white/20 rounded-lg px-3 py-2.5 text-center"
                  >
                    <div className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                      {String(unit.value).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#00AEEF]">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="pt-1 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => openRegistrationWithCategory()}
                  className="px-8 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-2xl uppercase tracking-wider rounded-sm shadow-xl transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
                >
                  REGISTER NOW &gt;&gt;
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTicketToken(loggedInUser?.token || null);
                    setTicketModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-white hover:bg-slate-100 text-[#14073A] font-display font-extrabold text-xl uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap shrink-0 shadow-md"
                >
                  <QrCode className="w-5 h-5 text-[#0088CC]" />
                  {loggedInUser ? 'MY PASS & CALENDAR' : 'USER / ADMIN LOGIN'}
                </button>
              </div>
            </div>

            {/* Right Column (5 Cols): Signature 01A Pixel-Matrix Triple Chevron (>>>) */}
            <div className="lg:col-span-5">
              <div className="relative p-6 rounded-2xl bg-[#15083E]/85 border border-white/15 shadow-2xl">
                <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-white/10">
                  <BizconLogoLockup
                    size="md"
                    bizconLogoUrl={settings.bizcon_logo_url}
                  />
                  <MigOfficialCrest
                    size="md"
                    migLogoUrl={settings.mig_logo_url}
                    withWhiteTab
                  />
                </div>

                <PixelChevronMatrix className="w-full" />

                <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-2 gap-2 font-display text-xl font-extrabold uppercase tracking-wider">
                  {[
                    'IMMERSIVE LEARNING',
                    'BUSINESS SHOWCASE EXPO',
                    'BUSINESS NETWORKING',
                    'VENTURES & MENTORS',
                    'MIG AWARDS 2027',
                    'BEYOND CLASSROOMS',
                  ].map((title, idx) => (
                    <div
                      key={title}
                      className="flex items-center gap-2 text-white"
                    >
                      <span
                        className={
                          idx % 3 === 0
                            ? 'text-[#00AEEF]'
                            : idx % 3 === 1
                            ? 'text-[#E11D74]'
                            : 'text-[#CCFF00]'
                        }
                      >
                        &rsaquo;
                      </span>
                      <span>{title}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs font-mono text-slate-300">
                  <span>MEET • LEARN • SHARE • GROW</span>
                  <span className="text-[#00AEEF] font-bold">08–09 JAN 2027</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* LIVE REGISTRATION STATISTICS STRIP (SOPHISTICATED CRISP WHITE)      */}
      {/* =================================================================== */}
      <section className="bg-white border-b border-slate-200/90 py-6 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 items-center">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase text-[#0088CC]">
              LIVE PARTICIPATION
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#14073A]">
              <PixelDisplayText
                text="NATIONWIDE MOMENTUM"
                seed="nationwide-momentum"
                pixelDensity={0.85}
              />
            </div>
          </div>
          <div className="border-l border-slate-200 pl-5">
            <div className="font-mono text-3xl font-extrabold text-[#14073A] tabular-nums">
              {liveStats.totalConfirmed}
            </div>
            <div className="text-xs text-slate-500 uppercase font-mono">
              Confirmed Delegates
            </div>
          </div>
          <div className="border-l border-slate-200 pl-5">
            <div className="font-mono text-3xl font-extrabold text-[#0088CC] tabular-nums">
              {liveStats.statesRepresented}
            </div>
            <div className="text-xs text-slate-500 uppercase font-mono">
              States Represented
            </div>
          </div>
          <div className="border-l border-slate-200 pl-5">
            <div className="font-mono text-3xl font-extrabold text-[#14073A] tabular-nums">
              {liveStats.citiesRepresented}
            </div>
            <div className="text-xs text-slate-500 uppercase font-mono">
              Business Cities
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* PAGE 2: THE JOURNEY SO FAR (2015 -> 2016 -> 2018 -> 2020 -> 2027)   */}
      {/* =================================================================== */}
      <section className="py-16 bg-[#F8FAFC] border-b border-slate-200/90 bizcon-light-grid">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                MILESTONES · SINCE 2015
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-0.5">
                <PixelDisplayText
                  text="THE JOURNEY SO FAR"
                  seed="journey-so-far-2027"
                  pixelDensity={0.9}
                />
              </h2>
            </div>
            <MigOfficialCrest size="md" migLogoUrl={settings.mig_logo_url} />
          </div>

          <div className="relative pt-2">
            <div className="hidden md:block absolute left-0 right-0 top-[62px] h-0.5 bg-[#00AEEF]/40" />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 relative">
              {[
                {
                  year: '2015',
                  location: 'PUNE',
                  note: 'The first BIZCON',
                  leaders: '400 BUSINESS LEADERS',
                },
                {
                  year: '2016',
                  location: 'SURAT',
                  note: 'Regional expansion',
                  leaders: '450 BUSINESS LEADERS',
                },
                {
                  year: '2018',
                  location: 'HYDERABAD',
                  note: 'National dialogue',
                  leaders: '550 BUSINESS LEADERS',
                },
                {
                  year: '2020',
                  location: 'DIGITAL',
                  note: 'Pan-India reach',
                  leaders: '3800 BUSINESS LEADERS',
                },
              ].map((m) => (
                <div
                  key={m.year}
                  className="bizcon-white-card rounded-xl p-5 text-center relative hover:border-[#00AEEF] transition-colors"
                >
                  <div className="font-display text-5xl font-black text-[#14073A]">
                    <PixelDisplayText
                      text={m.year}
                      seed={`year-${m.year}`}
                      pixelDensity={0.85}
                    />
                  </div>
                  <div className="w-3.5 h-3.5 rounded-full bg-[#00AEEF] mx-auto my-2.5 ring-4 ring-[#00AEEF]/20" />
                  <div className="font-display text-2xl font-extrabold uppercase text-[#14073A] tracking-wide">
                    {m.location}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{m.note}</div>
                  <div className="font-mono text-xs font-extrabold text-[#0088CC] mt-1.5">
                    {m.leaders}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#160840] border border-[#00AEEF]/50 rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-white shadow-lg">
            <div className="space-y-1.5">
              <div className="font-display text-4xl font-black text-[#00AEEF] leading-none">
                <PixelDisplayText
                  text="2027 · FLAME UNIVERSITY, PUNE"
                  seed="2027-flame-pune"
                  pixelDensity={0.85}
                />
              </div>
              <h3 className="font-display text-2xl font-extrabold text-white">
                A national business gathering in collaboration with FLAME
                University
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-5 shrink-0">
              <FlameUniversityWhiteVector className="h-10 w-auto" />
              <button
                type="button"
                onClick={() => openRegistrationWithCategory()}
                className="px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded-sm shrink-0"
              >
                JOIN THE 2027 CHAPTER &gt;&gt;
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* ABOUT BIZCON, PILLARS & VENTURES (SOPHISTICATED CRISP WHITE)        */}
      {/* =================================================================== */}
      <section id="about" className="py-16 bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          <div className="space-y-6">
            <div className="max-w-3xl">
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                OVERVIEW · MEET • LEARN • SHARE • GROW
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-1">
                <PixelDisplayText
                  text="WHAT IS BIZCON?"
                  seed="what-is-bizcon"
                  pixelDensity={0.9}
                />
              </h2>
              <p className="text-base text-slate-600 mt-2 leading-relaxed">
                {settings.about_content}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bizcon-white-card rounded-xl p-6 space-y-3 border-t-4 border-t-[#14073A]">
                <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                  <PixelDisplayText
                    text="WHO'S IN THE ROOM?"
                    seed="whos-in-room"
                    pixelDensity={0.8}
                  />
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {[
                    'Business owners & industrialists',
                    'Industry leaders',
                    'Next-generation entrepreneurs',
                    'Women in business',
                    'Corporate professionals',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00AEEF]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bizcon-white-card rounded-xl p-6 space-y-3 border-t-4 border-t-[#00AEEF]">
                <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                  <PixelDisplayText
                    text="WHAT HAPPENS HERE?"
                    seed="what-happens-here"
                    pixelDensity={0.8}
                  />
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {[
                    'High-impact keynotes',
                    'Concurrent masterclasses & workshops',
                    'Business Showcase Expo',
                    'Ventures & Mentors pitch arena',
                    'MIG Awards 2027 & Networking Dinner',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00AEEF]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-[#160840] text-white border border-[#00AEEF]/50 rounded-xl p-6 flex flex-col justify-between shadow-md">
                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-extrabold uppercase text-[#00AEEF]">
                    WHEN &amp; WHERE
                  </h3>
                  <div className="font-display text-3xl font-extrabold text-white">
                    8–9 JANUARY 2027
                  </div>
                  <div className="font-display text-2xl font-bold text-slate-200">
                    FLAME UNIVERSITY, PUNE
                  </div>
                  <div className="pt-2">
                    <FlameUniversityWhiteVector className="h-9 w-auto" />
                  </div>
                </div>
                <div className="pt-3 border-t border-white/15 font-mono text-xs font-extrabold uppercase tracking-widest text-[#CCFF00]">
                  MEET • LEARN • SHARE • GROW
                </div>
              </div>
            </div>
          </div>

          {/* 4 Parallel Knowledge Tracks + Ventures & Mentors */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#F8FAFC] border border-slate-200/90 rounded-2xl p-6 space-y-4">
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                4 PARALLEL KNOWLEDGE TRACKS
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  {
                    title: 'AI & INNOVATION',
                    desc: 'Applied AI, automation & factory intelligence.',
                  },
                  {
                    title: 'GLOBAL OPPORTUNITIES',
                    desc: 'Export corridors, supply chains & cross-border scale.',
                  },
                  {
                    title: 'LEADERSHIP & MANAGEMENT',
                    desc: 'Capital allocation, M&A & high-growth talent.',
                  },
                  {
                    title: 'FAMILY BUSINESS DYNAMICS',
                    desc: 'Succession, family constitutions & wealth offices.',
                  },
                ].map((track) => (
                  <div
                    key={track.title}
                    className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1 shadow-xs"
                  >
                    <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                      <PixelDisplayText
                        text={track.title}
                        seed={`track-${track.title}`}
                        pixelDensity={0.8}
                      />
                    </h3>
                    <p className="text-xs text-slate-600">{track.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#16083E] text-white border border-[#00AEEF]/50 rounded-2xl p-6 flex flex-col justify-between space-y-4 shadow-md">
              <div>
                <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#CCFF00]">
                  PITCH ARENA
                </div>
                <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-0.5">
                  <PixelDisplayText
                    text="VENTURES & MENTORS COMPETITION"
                    seed="ventures-mentors-2027"
                    pixelDensity={0.85}
                  />
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Present business ideas, receive mentorship, and pitch to the
                  evaluation panel.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  '01 · PRESENT IDEA',
                  '02 · SEEK GUIDANCE',
                  '03 · DEVELOP PLAN',
                  '04 · PITCH TO JURY',
                ].map((s) => (
                  <div
                    key={s}
                    className="bg-white/10 border border-white/15 rounded-lg px-3 py-2 font-mono font-bold text-white"
                  >
                    {s}
                  </div>
                ))}
              </div>
              <div className="text-xs font-mono font-extrabold uppercase text-[#00AEEF]">
                TOP 3 BUSINESS IDEAS RECEIVE PRIZES
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* DYNAMIC CALENDAR: 48-HOUR HIGH-IMPACT PROGRAM & CONCURRENT SESSIONS */}
      {/* =================================================================== */}
      <section
        id="agenda"
        className="py-16 bg-[#F8FAFC] border-b border-slate-200/90 bizcon-light-grid"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                LIVE INTERACTIVE PROGRAM · CONCURRENT MASTERCLASSES &amp; WORKSHOPS
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-1">
                <PixelDisplayText
                  text={`${settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM'} >>`}
                  seed="dynamic-calendar-2027"
                  pixelDensity={0.9}
                />
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {settings.calendar_subtitle ||
                  'Rapid 45-minute masterclasses and concurrent tracks. Click any concurrent session to select your seat preference and view live delegate distribution.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Day Switcher */}
              <button
                type="button"
                onClick={() => setActiveCalendarDay(1)}
                className={`px-4 py-2.5 rounded-lg font-display text-xl font-extrabold uppercase tracking-wider transition-colors ${
                  activeCalendarDay === 1
                    ? 'bg-[#14073A] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-[#14073A]'
                }`}
              >
                DAY 1 · FRI 08 JAN
              </button>
              <button
                type="button"
                onClick={() => setActiveCalendarDay(2)}
                className={`px-4 py-2.5 rounded-lg font-display text-xl font-extrabold uppercase tracking-wider transition-colors ${
                  activeCalendarDay === 2
                    ? 'bg-[#14073A] text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-[#14073A]'
                }`}
              >
                DAY 2 · SAT 09 JAN
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTicketToken(loggedInUser?.token || null);
                  setTicketModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-lg bg-white border border-[#0088CC] text-[#0088CC] font-mono text-xs font-bold uppercase hover:bg-sky-50"
              >
                {loggedInUser
                  ? `Signed In: ${loggedInUser.email}`
                  : 'Sign In via OTP to Save Preferences'}
              </button>

              <button
                type="button"
                onClick={() => setViewMode('ADMIN')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#14073A] text-xs font-mono uppercase shadow-2xs"
                title="Admin: Edit workshop & session names"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#0088CC]" /> Curate Calendar
              </button>
            </div>
          </div>

          {/* Dynamic Calendar Slots */}
          <div className="space-y-4">
            {groupedSlotsByDay[activeCalendarDay].map((slot) => {
              const isConcurrent = slot.items.length > 1;
              const firstItem = slot.items[0];
              const isSlotSaving = savingSlotGroup === slot.slotGroup;

              return (
                <div
                  key={slot.slotGroup}
                  className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                    isConcurrent
                      ? 'bg-white border-[#00AEEF]/60 shadow-sm'
                      : 'bg-white border-slate-200/90 shadow-2xs'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-[#14073A] bg-slate-100 px-2.5 py-0.5 rounded tabular-nums">
                        {firstItem.time_label}
                      </span>
                      <span className="text-xs font-mono font-bold uppercase text-[#0088CC]">
                        {isConcurrent
                          ? `${slot.items.length} CONCURRENT SESSIONS · SELECT YOUR PREFERENCE`
                          : firstItem.session_type}
                      </span>
                    </div>
                    {isConcurrent && (
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
                        <Layers className="w-3.5 h-3.5 text-[#0088CC]" />
                        <span>
                          {isSlotSaving
                            ? 'Updating live distribution...'
                            : `${firstItem.slot_total_preferences || 0} delegate preferences recorded`}
                        </span>
                      </div>
                    )}
                  </div>

                  <div
                    className={`grid grid-cols-1 ${
                      isConcurrent
                        ? slot.items.length >= 4
                          ? 'md:grid-cols-2 lg:grid-cols-4'
                          : 'md:grid-cols-3'
                        : ''
                    } gap-3.5`}
                  >
                    {slot.items.map((sess) => {
                      const isPicked = userSelectedSessions.includes(sess.id);
                      const pct = sess.preference_percent || 0;
                      const count = sess.preference_count || 0;

                      return (
                        <div
                          key={sess.id}
                          onClick={() => {
                            if (isConcurrent) {
                              handleSelectConcurrentSessionFromHomepage(
                                sess,
                                slot.items
                              );
                            }
                          }}
                          className={`rounded-xl p-4 border transition-all flex flex-col justify-between ${
                            isConcurrent ? 'cursor-pointer' : ''
                          } ${
                            isPicked
                              ? 'bg-[#14073A] text-white border-2 border-[#00AEEF] shadow-md'
                              : isConcurrent
                              ? 'bg-slate-50/80 border-slate-200/90 hover:border-[#00AEEF] hover:bg-white'
                              : 'bg-transparent border-transparent p-1'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase">
                              <span
                                className={`font-bold truncate ${
                                  isPicked ? 'text-[#00AEEF]' : 'text-[#0088CC]'
                                }`}
                              >
                                {sess.track_name}
                              </span>
                              <span
                                className={`shrink-0 ${
                                  isPicked ? 'text-slate-300' : 'text-slate-400'
                                }`}
                              >
                                {sess.venue_room}
                              </span>
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <h3
                                className={`font-display text-xl sm:text-2xl font-extrabold uppercase leading-tight ${
                                  isPicked ? 'text-white' : 'text-[#14073A]'
                                }`}
                              >
                                {sess.title}
                              </h3>
                              {isPicked && (
                                <span className="px-2 py-0.5 rounded bg-[#CCFF00] text-[#0B0426] font-mono text-[10px] font-extrabold uppercase shrink-0 flex items-center gap-1">
                                  <Check className="w-3 h-3 stroke-[3]" /> Picked
                                </span>
                              )}
                            </div>

                            {sess.speaker && (
                              <div
                                className={`text-xs font-bold ${
                                  isPicked ? 'text-slate-200' : 'text-slate-700'
                                }`}
                              >
                                {sess.speaker}
                              </div>
                            )}

                            {sess.description && (
                              <p
                                className={`text-xs leading-relaxed ${
                                  isPicked ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {sess.description}
                              </p>
                            )}
                          </div>

                          {isConcurrent && (
                            <div
                              className={`mt-4 pt-2.5 border-t space-y-1.5 ${
                                isPicked
                                  ? 'border-white/15'
                                  : 'border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between text-[11px] font-mono">
                                <span
                                  className={
                                    isPicked ? 'text-slate-200' : 'text-slate-600'
                                  }
                                >
                                  Audience Split:{' '}
                                  <strong
                                    className={`tabular-nums ${
                                      isPicked
                                        ? 'text-[#CCFF00]'
                                        : 'text-[#14073A]'
                                    }`}
                                  >
                                    {pct}%
                                  </strong>{' '}
                                  ({count}/{sess.capacity})
                                </span>
                                <span
                                  className={`font-bold ${
                                    isPicked
                                      ? 'text-[#CCFF00]'
                                      : 'text-[#0088CC]'
                                  }`}
                                >
                                  {isPicked ? 'Selected' : 'Select >'}
                                </span>
                              </div>
                              <div
                                className={`w-full h-1.5 rounded-full overflow-hidden ${
                                  isPicked ? 'bg-white/15' : 'bg-slate-200'
                                }`}
                              >
                                <div
                                  className="h-full bg-gradient-to-r from-[#00AEEF] to-[#14073A] transition-all duration-300"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* MIG Awards 2027 Strip */}
          <div className="pt-8 border-t border-slate-200 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                  <Award className="w-4 h-4" /> NATIONAL HONOURS · DAY 2 (16:45 – 17:45)
                </div>
                <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#14073A] mt-0.5">
                  <PixelDisplayText
                    text="MIG AWARDS 2027 | CELEBRATING EXCELLENCE"
                    seed="mig-awards-2027"
                    pixelDensity={0.85}
                  />
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
              {[
                { num: '01', title: 'ENTREPRENEURSHIP', sub: 'Male' },
                { num: '02', title: 'ENTREPRENEURSHIP', sub: 'Female' },
                { num: '03', title: 'PROFESSIONAL EXEC', sub: 'Corporate Leadership' },
                { num: '04', title: 'CIVIL SERVICE', sub: 'Public Governance' },
                { num: '05', title: 'INNOVATION', sub: 'Tech & Product Pioneer' },
                { num: '06', title: 'NEXT-GEN LEGACY', sub: '2nd & 3rd-Gen Scaling' },
              ].map((aw) => (
                <div
                  key={aw.num}
                  className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1 shadow-2xs"
                >
                  <div className="font-display text-2xl font-black text-[#0088CC]">
                    {aw.num}
                  </div>
                  <div className="font-display text-xl font-extrabold uppercase text-[#14073A] leading-tight">
                    {aw.title}
                  </div>
                  <div className="text-[11px] text-slate-500">{aw.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* DELEGATE REGISTRATION & ACCOMMODATION OPTIONS (+18% GST)            */}
      {/* =================================================================== */}
      <section
        id="delegate-passes"
        className="py-16 bg-white border-b border-slate-200/90"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                INSTANT QR PASS &amp; #IREGISTERED BADGE
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-1">
                <PixelDisplayText
                  text="DELEGATE REGISTRATION >>"
                  seed="delegate-registration-2027"
                  pixelDensity={0.9}
                />
              </h2>
            </div>
            <div className="text-xs font-mono font-bold text-[#14073A] bg-slate-100 px-3.5 py-1.5 rounded-lg">
              All fees in INR (₹) + 18% GST
            </div>
          </div>

          {/* Top 2 Accommodation Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-2xl p-6 space-y-2">
              <div className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#0088CC]">
                DELEGATE PASS • WITHOUT ACCOMMODATION
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-extrabold text-[#14073A] tabular-nums">
                ₹3,000 / ₹5,000 / ₹6,000{' '}
                <span className="text-[#0088CC] text-lg">+ 18% GST</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>₹3,000 + 18% GST</strong> for{' '}
                <strong>MIG Member Pune</strong> ·{' '}
                <strong>₹5,000 + 18% GST</strong> for{' '}
                <strong>National Member</strong>,{' '}
                <strong>Women Entrepreneur</strong> &amp;{' '}
                <strong>Students (18+)</strong> ·{' '}
                <strong>₹6,000 + 18% GST</strong> for{' '}
                <strong>Non-Members</strong>.
              </p>
            </div>

            <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-2xl p-6 space-y-2.5">
              <div className="text-xs font-mono font-extrabold uppercase tracking-wider text-[#0088CC]">
                OPTIONAL STAY ADD-ONS • NIGHT OF 8 JANUARY 2027
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 flex flex-col justify-between">
                  <strong className="text-[#14073A]">
                    Option 1: FLAME University
                  </strong>
                  <span className="font-mono font-extrabold text-[#0088CC] mt-1">
                    + ₹2,000 + 18% GST
                  </span>
                </div>
                <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 flex flex-col justify-between">
                  <strong className="text-[#14073A]">
                    Option 2: Oxford Golf Club
                  </strong>
                  <span className="font-mono font-extrabold text-[#0088CC] mt-1">
                    + ₹5,000 + 18% GST
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Complimentary Pickup & Drop Banner */}
          <div className="bg-[#160840] text-white border border-[#00AEEF]/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Car className="w-5 h-5 text-[#CCFF00] shrink-0" />
              <div className="text-xs text-slate-200">
                <strong className="text-white">
                  Complimentary Pickup &amp; Drop:
                </strong>{' '}
                Available from <strong>Pune Railway Station</strong> and{' '}
                <strong>Pune Airport</strong> upon request and as per
                availability.
              </div>
            </div>
            <span className="text-[11px] font-mono uppercase text-[#00AEEF] shrink-0">
              Selectable at Checkout
            </span>
          </div>

          {/* CATEGORY-WISE REGISTRATION CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {categories
              .filter((c) => c.active)
              .map((cat) => {
                const gstInr = Math.round(cat.fee_inr * 0.18);
                const totalWithGst = cat.fee_inr + gstInr;

                return (
                  <div
                    key={cat.id}
                    className="bizcon-white-card rounded-2xl p-6 flex flex-col justify-between hover:border-[#00AEEF] transition-all"
                  >
                    <div>
                      <div className="text-[11px] font-mono font-bold uppercase text-[#0088CC]">
                        {cat.discount_label || 'DELEGATE CATEGORY'}
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-[#14073A] mt-0.5">
                        <PixelDisplayText
                          text={cat.name}
                          seed={`cat-${cat.id}`}
                          pixelDensity={0.85}
                        />
                      </h3>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {cat.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-3.5 border-t border-slate-200">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <span className="font-mono text-3xl font-extrabold text-[#14073A] tabular-nums">
                            ₹{cat.fee_inr.toLocaleString('en-IN')}
                          </span>
                          <span className="ml-1.5 font-mono text-xs font-bold text-[#0088CC]">
                            + 18% GST
                          </span>
                        </div>
                        <span className="text-xs font-mono text-slate-500 tabular-nums">
                          ₹{totalWithGst.toLocaleString('en-IN')} incl. GST
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openRegistrationWithCategory(cat.id)}
                        className="mt-3.5 w-full py-2.5 bg-[#14073A] hover:bg-[#00AEEF] text-white hover:text-[#0B0426] font-display font-extrabold text-xl uppercase tracking-wider rounded-sm transition-colors flex items-center justify-center gap-1.5"
                      >
                        REGISTER AS {cat.name.toUpperCase()}{' '}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* REACTIVE D3 INTERACTIVE MAP OF INDIA                                */}
      {/* =================================================================== */}
      <IndiaMap3D
        categories={categories}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* LIVE DELEGATE REGISTRATION WALL                                     */}
      {/* =================================================================== */}
      <LiveRegistrationWall
        categories={categories}
        wallSettings={settings.wall_settings}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* VENUE DETAILS, EVENT FAQS & CONTACT INFORMATION (LIGHT ALABASTER)   */}
      {/* =================================================================== */}
      <section className="py-16 bg-[#F8FAFC] border-t border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left 7 Cols: Event FAQs */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-4xl font-extrabold uppercase text-[#14073A]">
              <PixelDisplayText
                text="FAQS >>"
                seed="faqs-2027"
                pixelDensity={0.85}
              />
            </h2>

            <div className="space-y-2.5">
              {settings.faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                    >
                      <span className="font-bold text-xs sm:text-sm text-[#14073A]">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#0088CC] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 Cols: Venue & Contact Details */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#160840] text-white rounded-2xl p-6 space-y-3.5 shadow-md">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  HOST VENUE
                </div>
                <FlameUniversityWhiteVector className="h-8 w-auto" />
              </div>
              <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                {settings.venue_name}
              </h3>
              <p className="text-xs text-slate-300">{settings.venue_address}</p>
              <a
                href={settings.venue_map_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded-sm"
              >
                <MapPin className="w-3.5 h-3.5" /> Google Maps{' '}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bizcon-white-card rounded-2xl p-6 space-y-2.5 text-xs">
              <div className="text-xs font-mono font-bold uppercase text-[#0088CC]">
                SECRETARIAT CONTACT
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Mail className="w-4 h-4 text-[#0088CC] shrink-0" />
                <span>{settings.contact.email}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Phone className="w-4 h-4 text-[#0088CC] shrink-0" />
                <span className="font-mono">{settings.contact.phone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Clock className="w-4 h-4 text-[#0088CC] shrink-0" />
                <span>{settings.contact.helplineHours}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700">
                <Globe className="w-4 h-4 text-[#0088CC] shrink-0" />
                <a
                  href={settings.contact.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#0088CC] hover:underline font-medium"
                >
                  {settings.contact.website}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* QUIET FOOTER (01A ROYAL INDIGO FOR WHITE BRAND LOGOS)               */}
      {/* =================================================================== */}
      <footer className="bg-[#0B0426] border-t border-white/10 py-8 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <BizconLogoLockup
              size="sm"
              bizconLogoUrl={settings.bizcon_logo_url}
            />
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
            <FlameUniversityWhiteVector className="h-8 w-auto" />
            <div className="border-l border-white/15 pl-4">
              <div className="text-white font-bold">
                {settings.organiser_name}
              </div>
              <div>
                © {new Date().getFullYear()} MIG BIZCON 2027 · FLAME University,
                Pune
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#agenda" className="hover:text-white">
              Dynamic Calendar
            </a>
            <a href="#delegate-passes" className="hover:text-white">
              Passes
            </a>
            <a href="#india-map" className="hover:text-white">
              India Map
            </a>
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="hover:text-white"
            >
              Terms &amp; Privacy
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTicketToken(loggedInUser?.token || null);
                setTicketModalOpen(true);
              }}
              className="text-[#00AEEF] hover:underline"
            >
              User Login (OTP)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ADMIN')}
              className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
            >
              <Lock className="w-3 h-3" /> Site Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Multi-Step Registration Modal */}
      <RegistrationWizardModal
        isOpen={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        settings={settings}
        categories={categories}
        initialCategoryId={preselectedCategoryId}
        onRegistrationCreated={(opaqueToken) => {
          setRegModalOpen(false);
          setActiveTicketToken(opaqueToken);
          setTicketModalOpen(true);
          fetchBootstrap();
        }}
      />

      {/* Attendee User Portal (OTP Login, Pass Download, Dynamic Calendar & Security/Marketing Preferences) */}
      <AttendeeTicketModal
        isOpen={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
        initialToken={activeTicketToken}
        settings={settings}
        sessions={sessions}
        onDataUpdated={() => {
          fetchBootstrap();
          if (loggedInUser?.token) {
            fetchUserTicketSelections(loggedInUser.token);
          }
        }}
        onSwitchToAdminLogin={() => {
          setTicketModalOpen(false);
          setViewMode('ADMIN');
        }}
        onUserAuthenticated={(token, email, name) => {
          setLoggedInUser({ token, email, name });
          fetchUserTicketSelections(token);
        }}
        onUserLogout={() => {
          setLoggedInUser(null);
          setUserSelectedSessions([]);
        }}
      />

      {/* Terms & Privacy Policy Modal */}
      {legalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-2xl w-full bg-white text-[#14073A] border border-slate-200 rounded-2xl p-6 space-y-4 max-h-[80vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                EVENT TERMS &amp; PRIVACY POLICY
              </h3>
              <button
                type="button"
                onClick={() => setLegalModalOpen(false)}
                className="p-1 text-slate-500 hover:text-[#14073A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-700">
              <h4 className="font-bold text-[#0088CC] uppercase">
                Terms &amp; Conditions
              </h4>
              <p className="whitespace-pre-line leading-relaxed">
                {settings.terms_content}
              </p>
              <h4 className="font-bold text-[#0088CC] uppercase pt-2">
                Data Security &amp; Privacy Policy
              </h4>
              <p className="whitespace-pre-line leading-relaxed">
                {settings.privacy_content}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
