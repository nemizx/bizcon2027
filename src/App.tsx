import React, { useEffect, useState, useCallback } from 'react';
import {
  BadgeTemplate,
  EventSettings,
  RegistrationCategory,
} from './types/bizcon';
import { INITIAL_BADGE_TEMPLATE } from './data/defaultBadgeTemplate';
import {
  BizconLogoLockup,
  MigOfficialCrest,
  PixelChevronMatrix,
} from './components/BrandGraphics';
import { IndiaMap3D } from './components/IndiaMap3D';
import { LiveRegistrationWall } from './components/LiveRegistrationWall';
import { RegistrationWizardModal } from './components/RegistrationWizardModal';
import { AttendeeTicketModal } from './components/AttendeeTicketModal';
import { AdminDashboard } from './components/AdminDashboard';
import {
  Calendar,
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
} from 'lucide-react';

export default function App() {
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [categories, setCategories] = useState<RegistrationCategory[]>([]);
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

  // Real-time Countdown to 6 January 2027 09:00 IST
  const [countdown, setCountdown] = useState<{
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
  }>({ days: 42, hours: 8, minutes: 30, seconds: 0 });

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/public/bootstrap');
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        setCategories(data.categories || []);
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

  useEffect(() => {
    fetchBootstrap();
    // Check if URL has ?ticket=<opaque_token> or ?admin=1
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
    const targetTime = new Date('2027-01-06T09:00:00+05:30').getTime();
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

  if (!settings) {
    return (
      <div className="min-h-screen bizcon-scanlines flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <BizconLogoLockup size="lg" />
          <div className="text-xs font-mono uppercase tracking-widest text-[#00AEEF]">
            INITIALIZING MIG BIZCON 2027 PLATFORM...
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
        activeBadgeTemplate={badgeTemplate}
        onBackToPublicSite={() => {
          setViewMode('PUBLIC');
          fetchBootstrap();
        }}
        onPublicDataChanged={fetchBootstrap}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#120736] text-white flex flex-col">
      {/* =================================================================== */}
      {/* PERSISTENT 3-ZONE TOP NAVIGATION BAR (Matches 01A Web Mockup)       */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 bg-[#120636]/95 border-b border-[#00AEEF]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-8">
          {/* Zone 1: Single Brand Lockup */}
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

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 font-display text-lg font-bold uppercase tracking-wider text-slate-200">
            <a
              href="#home"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#about"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="#registrations"
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              Registrations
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
                setActiveTicketToken(null);
                setTicketModalOpen(true);
              }}
              className="hover:text-[#00AEEF] transition-colors uppercase whitespace-nowrap shrink-0"
            >
              My Ticket
            </button>
          </nav>

          {/* Zone 3: 1 Primary Conversion CTA ("REGISTER >") */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openRegistrationWithCategory()}
              className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap shrink-0"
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
          <div className="md:hidden bg-[#160840] border-t border-[#00AEEF]/30 px-6 py-4 space-y-3 font-display text-lg uppercase">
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
              href="#registrations"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-white hover:text-[#00AEEF]"
            >
              Registrations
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
                setActiveTicketToken(null);
                setTicketModalOpen(true);
              }}
              className="block text-left text-[#00AEEF] font-bold uppercase"
            >
              My Ticket &amp; #IRegistered Badge
            </button>
          </div>
        )}
      </header>

      {/* =================================================================== */}
      {/* HERO SECTION (01A FUTURE FORWARD >> BRAND SHEET LAYOUT)             */}
      {/* =================================================================== */}
      <section
        id="home"
        className="relative overflow-hidden bizcon-scanlines pt-10 pb-20 lg:py-20 border-b border-[#00AEEF]/25"
      >
        {/* Top-Right Official MIG White Tab Crest matching 01A Banner */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="flex items-start justify-between gap-4 mb-8">
            <BizconLogoLockup
              size="lg"
              bizconLogoUrl={settings.bizcon_logo_url}
            />
            <MigOfficialCrest
              size="lg"
              migLogoUrl={settings.mig_logo_url}
              withWhiteTab
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column (7 Cols): FUTURE FORWARD Headline, Dates, Countdown & CTAs */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-block text-xs font-mono uppercase tracking-[0.22em] text-[#00AEEF] border-b border-[#00AEEF]/40 pb-1">
                {settings.organiser_name.toUpperCase()} PRESENTS ·{' '}
                {settings.event_title}
              </div>

              {/* Massive Condensed Stacked FUTURE / FORWARD Display Headline */}
              <h1
                className="font-display font-black uppercase leading-[0.88] tracking-tight select-none"
                style={{ fontSize: 'clamp(4rem, 9vw, 7.5rem)' }}
              >
                <span className="block text-white">FUTURE</span>
                <span className="block text-[#00AEEF]">FORWARD</span>
              </h1>

              {/* Official Date & Venue Strip matching 01A Horizontal Banner */}
              <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide flex flex-wrap items-center gap-x-3 gap-y-1 text-white">
                <span>6–8 JAN 2027</span>
                <span className="text-[#00AEEF]">&gt;</span>
                <span>FLAME UNIVERSITY, PUNE</span>
                <span className="text-[#00AEEF]">&gt;</span>
                <span className="text-[#00AEEF]">AN MIG INITIATIVE</span>
              </div>

              <p className="text-base sm:text-lg text-slate-200 max-w-2xl leading-relaxed">
                {settings.hero_subheading}
              </p>

              {/* Animated Event Countdown Clock */}
              <div className="grid grid-cols-4 gap-3 max-w-lg">
                {[
                  { label: 'DAYS', value: countdown.days },
                  { label: 'HOURS', value: countdown.hours },
                  { label: 'MINUTES', value: countdown.minutes },
                  { label: 'SECONDS', value: countdown.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="bg-[#14073A]/90 border border-[#00AEEF]/35 rounded px-3 py-3 text-center"
                  >
                    <div className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                      {String(unit.value).padStart(2, '0')}
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#00AEEF] mt-0.5">
                      {unit.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="pt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => openRegistrationWithCategory()}
                  className="px-8 py-4 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-2xl uppercase tracking-wider rounded-sm shadow-xl transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
                >
                  REGISTER NOW &gt;&gt;
                </button>

                <a
                  href="#registrations"
                  className="px-6 py-4 bg-[#1C0B50] hover:bg-[#261169] text-white border border-[#00AEEF]/45 font-display font-bold text-xl uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap shrink-0"
                >
                  EXPLORE REGISTRATIONS
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTicketToken(null);
                    setTicketModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-3 text-xs font-mono uppercase tracking-wider text-[#CCFF00] hover:underline whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-4 h-4" /> Retrieve QR Ticket / #IRegistered Badge
                </button>
              </div>
            </div>

            {/* Right Column (5 Cols): Signature 01A Pixel-Matrix Triple Chevron (>>>) & Track List */}
            <div className="lg:col-span-5 space-y-6">
              <div className="relative p-4 sm:p-6 rounded-lg bg-[#15083E]/70 border border-[#00AEEF]/30">
                <PixelChevronMatrix className="w-full" />

                <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 gap-2.5 font-display text-lg font-extrabold uppercase tracking-wider">
                  {settings.highlights.map((hl, idx) => (
                    <div
                      key={hl.id}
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
                        &gt;
                      </span>
                      <span>{hl.title}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-mono text-slate-300">
                  <span>{settings.early_bird_banner}</span>
                  <span className="text-[#00AEEF] font-bold">INR (₹)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* LIVE REGISTRATION STATISTICS STRIP                                  */}
      {/* =================================================================== */}
      <section className="bg-[#0D0426] border-b border-[#00AEEF]/25 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 items-center">
          <div>
            <div className="text-xs font-mono uppercase text-[#00AEEF]">
              VERIFIED LIVE PARTICIPATION
            </div>
            <div className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
              NATIONWIDE MOMENTUM
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
              {liveStats.totalConfirmed}
            </div>
            <div className="text-xs text-slate-400 uppercase font-mono mt-0.5">
              Confirmed Delegates
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl sm:text-4xl font-extrabold text-[#00AEEF] tabular-nums">
              {liveStats.statesRepresented}
            </div>
            <div className="text-xs text-slate-400 uppercase font-mono mt-0.5">
              Indian States Represented
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl sm:text-4xl font-extrabold text-[#CCFF00] tabular-nums">
              {liveStats.citiesRepresented}
            </div>
            <div className="text-xs text-slate-400 uppercase font-mono mt-0.5">
              Participating Business Cities
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 1 & 2: ABOUT BIZCON & WHY ATTEND BIZCON                     */}
      {/* =================================================================== */}
      <section id="about" className="py-20 bizcon-scanlines">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 space-y-4">
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                ABOUT MAHESH INDUSTRIAL GROUP &amp; BIZCON 2027
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-white leading-none">
                {settings.about_title}
              </h2>
              <p className="text-base text-slate-200 leading-relaxed">
                {settings.about_content}
              </p>
              <p className="text-sm text-slate-300 leading-relaxed">
                {settings.about_ecosystem}
              </p>

              <div className="pt-3 flex flex-wrap items-center gap-4 text-xs font-mono">
                <a
                  href="https://migindia.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#00AEEF] hover:underline"
                >
                  Official MIG Portal (migindia.org) <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <span className="text-slate-500">·</span>
                <a
                  href="https://migindia.org/events/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#CCFF00] hover:underline"
                >
                  BIZCON Events Reference <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 bizcon-card-surface rounded-lg p-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase text-[#00AEEF]">
                    CONCLAVE SNAPSHOT
                  </span>
                  <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
                </div>
                <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                  3 DAYS OF INDUSTRIAL SCALE, LEARNING &amp; ALLIANCES
                </h3>
                <div className="space-y-3 text-xs text-slate-200">
                  <div className="flex items-start gap-2.5">
                    <Calendar className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white">6, 7 &amp; 8 January 2027</strong>
                      <div className="text-slate-400">
                        Full-day conclave sessions, exhibition &amp; networking gala
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white">{settings.venue_name}</strong>
                      <div className="text-slate-400">{settings.venue_address}</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => openRegistrationWithCategory()}
                  className="w-full py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-sm transition-colors"
                >
                  SECURE YOUR DELEGATE PASS &gt;&gt;
                </button>
              </div>
            </div>
          </div>

          {/* Why Attend BIZCON (Editorial Numbered Capabilities) */}
          <div className="space-y-6">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                WHY ATTEND MIG BIZCON 2027
              </div>
              <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white mt-1">
                BUILT FOR ENTREPRENEURIAL OUTCOMES &gt;&gt;
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {settings.why_attend.map((item) => (
                <div
                  key={item.id}
                  className="bizcon-card-surface rounded-lg p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="font-mono text-sm font-bold text-[#00AEEF]">
                      {item.number}.
                    </div>
                    <h4 className="font-display text-2xl font-extrabold uppercase text-white mt-2">
                      {item.title}
                    </h4>
                    <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="mt-6 pt-3 border-t border-white/10 font-mono text-xs text-[#CCFF00]">
                    {item.metric}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 3 & 4: EVENT HIGHLIGHTS & TARGET AUDIENCE                   */}
      {/* =================================================================== */}
      <section className="py-20 bg-[#0F052D] border-t border-[#00AEEF]/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16">
          {/* Programme Highlights */}
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
              PROGRAMME ARCHITECTURE · 6–8 JANUARY 2027
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white mt-1 mb-8">
              EVENT HIGHLIGHTS &amp; CONCLAVE TRACKS &gt;&gt;
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {settings.highlights.map((hl, index) => (
                <div
                  key={hl.id}
                  className="bg-[#170942] border border-[#00AEEF]/30 rounded-lg p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                      <span>TRACK 0{index + 1}</span>
                      <span className="text-[#00AEEF]">{hl.day}</span>
                    </div>
                    <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-2 flex items-center gap-2">
                      <span className="text-[#00AEEF]">&gt;</span> {hl.title}
                    </h3>
                    <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                      {hl.subtitle}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Target Audience */}
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
              WHO SHOULD ATTEND
            </div>
            <h2 className="font-display text-4xl font-extrabold uppercase text-white mt-1 mb-8">
              DESIGNED FOR INDIA&apos;S ENTREPRENEURIAL SPECTRUM
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {settings.target_audience.map((aud) => (
                <div
                  key={aud.id}
                  className="bg-[#15083B] border border-white/15 rounded-lg p-5"
                >
                  <h3 className="font-display text-2xl font-extrabold uppercase text-[#00AEEF]">
                    {aud.title}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    {aud.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 6: REGISTRATION CATEGORIES & DYNAMIC PRICING                */}
      {/* =================================================================== */}
      <section className="py-20 bizcon-scanlines border-t border-[#00AEEF]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                DIRECT WEBSITE REGISTRATION · INSTANT QR PASS &amp; #IREGISTERED BADGE
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white mt-1">
                REGISTRATION CATEGORIES &gt;&gt;
              </h2>
              <p className="text-sm text-slate-300 max-w-2xl mt-2">
                Select your delegate category to register directly on this platform. All categories
                include full 3-day conclave access at FLAME University, Pune.
              </p>
            </div>
            <div className="text-xs font-mono text-[#CCFF00]">
              All fees in INR (₹) · Instant Razorpay Payment Link
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {categories
              .filter((c) => c.active)
              .map((cat) => {
                const effectiveFee = cat.effective_fee_inr ?? cat.fee_inr;
                const hasEarlyBird = effectiveFee < cat.fee_inr;

                return (
                  <div
                    key={cat.id}
                    className="bizcon-card-surface rounded-lg p-6 flex flex-col justify-between border-2 border-[#00AEEF]/40 hover:border-[#00AEEF] transition-colors"
                  >
                    <div>
                      <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                        {cat.discount_label || 'DELEGATE CATEGORY'}
                      </div>
                      <h3 className="font-display text-3xl font-extrabold uppercase text-white mt-1">
                        {cat.name}
                      </h3>
                      <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                        {cat.description}
                      </p>
                    </div>

                    <div className="mt-6 pt-4 border-t border-white/15">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-3xl font-extrabold text-[#CCFF00] tabular-nums">
                          ₹{effectiveFee.toLocaleString('en-IN')}
                        </span>
                        {hasEarlyBird && (
                          <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                            ₹{cat.fee_inr.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      {hasEarlyBird && cat.early_bird_until && (
                        <div className="text-[11px] font-mono text-[#00AEEF] mt-0.5">
                          Early-Bird valid till {cat.early_bird_until}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => openRegistrationWithCategory(cat.id)}
                        className="mt-4 w-full py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-sm transition-colors flex items-center justify-center gap-1.5"
                      >
                        REGISTER AS {cat.name.toUpperCase()} <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 8: SIGNATURE INTERACTIVE 3D INDIA REGISTRATION MAP          */}
      {/* =================================================================== */}
      <IndiaMap3D
        categories={categories}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* SECTION 9: LIVE DELEGATE REGISTRATION WALL                          */}
      {/* =================================================================== */}
      <LiveRegistrationWall
        categories={categories}
        wallSettings={settings.wall_settings}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* SECTION 5, 10 & 11: VENUE DETAILS, EVENT FAQS & CONTACT INFORMATION */}
      {/* =================================================================== */}
      <section className="py-20 bg-[#0E052A] border-t border-[#00AEEF]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Left 7 Cols: Event FAQs */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                FREQUENTLY ASKED QUESTIONS
              </div>
              <h2 className="font-display text-4xl font-extrabold uppercase text-white mt-1">
                DELEGATE &amp; REGISTRATION FAQS &gt;&gt;
              </h2>
            </div>

            <div className="space-y-3">
              {settings.faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="bg-[#160840] border border-white/15 rounded-lg overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#1D0B4F] transition-colors"
                    >
                      <span className="font-bold text-sm text-white">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#00AEEF] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs text-slate-300 leading-relaxed border-t border-white/10 pt-3">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 Cols: Venue & Contact Details */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bizcon-card-surface rounded-lg p-6 space-y-4">
              <div className="text-xs font-mono uppercase text-[#00AEEF]">
                EVENT VENUE &amp; LOCATION
              </div>
              <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                {settings.venue_name}
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {settings.venue_address}
              </p>
              <div className="text-xs font-mono text-[#CCFF00]">
                Conclave Dates: 6, 7 &amp; 8 January 2027
              </div>
              <a
                href={settings.venue_map_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded"
              >
                <MapPin className="w-4 h-4" /> Open FLAME University in Google Maps{' '}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bizcon-card-surface rounded-lg p-6 space-y-3 text-xs">
              <div className="text-xs font-mono uppercase text-[#00AEEF]">
                MIG BIZCON 2027 SECRETARIAT &amp; CONTACT
              </div>
              <div className="flex items-center gap-2.5 text-slate-200">
                <Mail className="w-4 h-4 text-[#00AEEF] shrink-0" />
                <span>{settings.contact.email}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-200">
                <Phone className="w-4 h-4 text-[#00AEEF] shrink-0" />
                <span className="font-mono">{settings.contact.phone}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-200">
                <Clock className="w-4 h-4 text-[#00AEEF] shrink-0" />
                <span>{settings.contact.helplineHours}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-200">
                <Globe className="w-4 h-4 text-[#00AEEF] shrink-0" />
                <a
                  href={settings.contact.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#00AEEF] hover:underline"
                >
                  {settings.contact.website}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* SECTION 12: FINAL REGISTRATION CTA BANNER                           */}
      {/* =================================================================== */}
      <section className="py-16 bizcon-scanlines border-t-2 border-[#00AEEF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-8">
          <div className="space-y-2 text-center lg:text-left">
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
              JOIN INDIA&apos;S FLAGSHIP ENTREPRENEURIAL CONCLAVE
            </div>
            <h2 className="font-display text-4xl sm:text-6xl font-black uppercase text-white leading-none">
              BE PART OF <span className="text-[#00AEEF]">MIG BIZCON 2027 &gt;&gt;</span>
            </h2>
            <p className="text-sm text-slate-300">
              6–8 January 2027 · FLAME University, Lavale, Pune · Instant QR Pass &amp;
              Personalised #IRegistered Badges
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => openRegistrationWithCategory()}
              className="px-8 py-4 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-2xl uppercase tracking-wider rounded-sm shadow-2xl transition-colors"
            >
              REGISTER NOW &gt;&gt;
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTicketToken(null);
                setTicketModalOpen(true);
              }}
              className="px-6 py-4 bg-[#190A47] hover:bg-[#241063] text-white border border-white/25 font-display font-bold text-xl uppercase tracking-wider rounded-sm transition-colors"
            >
              DOWNLOAD #IREGISTERED BADGE
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* QUIET FOOTER (WITH DISCREET ADMIN LOGIN LINK)                       */}
      {/* =================================================================== */}
      <footer className="bg-[#09031C] border-t border-white/10 py-10 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <BizconLogoLockup
              size="sm"
              bizconLogoUrl={settings.bizcon_logo_url}
            />
            <div className="border-l border-white/15 pl-4">
              <div className="text-white font-bold">
                {settings.organiser_name}
              </div>
              <div>
                © {new Date().getFullYear()} MIG BIZCON 2027 · FLAME University, Pune
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a href="#home" className="hover:text-white">
              Home
            </a>
            <a href="#about" className="hover:text-white">
              About
            </a>
            <a href="#india-map" className="hover:text-white">
              3D India Map
            </a>
            <a href="#registrations" className="hover:text-white">
              Registration Wall
            </a>
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="hover:text-white"
            >
              Terms &amp; Privacy Policy
            </button>
            {/* Discreet Admin Login link as required by Section 3.A */}
            <button
              type="button"
              onClick={() => setViewMode('ADMIN')}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-300 transition-colors"
            >
              <Lock className="w-3 h-3" /> Admin Login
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

      {/* Attendee Ticket, Payment Checkout & #IRegistered Badge Modal */}
      <AttendeeTicketModal
        isOpen={ticketModalOpen}
        onClose={() => setTicketModalOpen(false)}
        initialToken={activeTicketToken}
        settings={settings}
        onDataUpdated={fetchBootstrap}
      />

      {/* Terms & Privacy Policy Modal */}
      {legalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-2xl w-full bg-[#14073A] border border-[#00AEEF] rounded-lg p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                EVENT TERMS &amp; PRIVACY POLICY
              </h3>
              <button
                type="button"
                onClick={() => setLegalModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-200">
              <h4 className="font-bold text-[#00AEEF] uppercase">
                Terms &amp; Conditions
              </h4>
              <p className="whitespace-pre-line leading-relaxed">
                {settings.terms_content}
              </p>
              <h4 className="font-bold text-[#00AEEF] uppercase pt-2">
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
