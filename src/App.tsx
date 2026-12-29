import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  AttendeeTicketPayload,
  BadgeTemplate,
  EventSettings,
  ProgramSession,
  RegistrationCategory,
  SpeakerItem,
  SponsorItem,
} from './types/bizcon';
import { INITIAL_BADGE_TEMPLATE } from './data/defaultBadgeTemplate';
import {
  BizconLogoLockup,
  FlameUniversityLogo,
  FutureForwardHeroHeadline,
  HorizontalBrandLockup,
  MigOfficialCrest,
  PartnerSponsorStrip,
  PixelChevronMatrix,
} from './components/BrandGraphics';
import { IndiaMap3D } from './components/IndiaMap3D';
import { LiveRegistrationWall } from './components/LiveRegistrationWall';
import { RegistrationWizardModal } from './components/RegistrationWizardModal';
import { AttendeeTicketModal } from './components/AttendeeTicketModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AwardsPage } from './components/AwardsPage';
import { CalendarPage } from './components/CalendarPage';
import { GroupBookingCheckoutPage } from './components/GroupBookingCheckoutPage';
import { HelpMeWidget } from './components/HelpMeWidget';
import { VenturesMentorsPage } from './components/VenturesMentorsPage';
import {
  MapPin,
  ExternalLink,
  ChevronDown,
  Mail,
  Phone,
  Globe,
  Clock,
  ArrowRight,
  Menu,
  X,
  Award,
  Car,
  UserCheck,
} from 'lucide-react';

const DEFAULT_SPEAKERS_FALLBACK: SpeakerItem[] = [
  {
    id: 'spk_1',
    name: 'Shrigopal Kabra',
    time_label: 'Managing Director',
    topic: 'RR Kabel / RR Global',
    image_url: '/assets/speakers/shrigopal-kabra.jpg',
  },
  {
    id: 'spk_2',
    name: 'Ashish Malpani',
    time_label: 'Director',
    topic: 'Malpani Group',
    image_url: '/assets/speakers/ashish-malpani.png',
  },
  {
    id: 'spk_3',
    name: 'Manish Maheshwari',
    time_label: 'Partner / Designated Partner',
    topic: 'Majestique Landmarks',
    image_url: '/assets/speakers/manish-maheshwari.jpg',
  },
  {
    id: 'spk_4',
    name: 'Nitin Nyati',
    time_label: 'Chairman & Managing Director',
    topic: 'Nyati Group',
    image_url: '/assets/speakers/nitin-nyati.jpg',
  },
  {
    id: 'spk_5',
    name: 'Anurag Sinha',
    time_label: 'Co-founder & CEO',
    topic: 'FPL Technologies / OneCard',
    image_url: '/assets/speakers/anurag-sinha.jpg',
  },
  {
    id: 'spk_6',
    name: 'Bhavesh Thakkar',
    time_label: 'Partner, Tax & Regulatory Services',
    topic: 'EY India',
    image_url: '/assets/speakers/bhavesh-thakkar.jpg',
  },
  {
    id: 'spk_7',
    name: 'Kanak Jain',
    time_label: 'Business Coach',
    topic: 'The Quantum Shift',
    image_url: '/assets/speakers/kanak-jain.jpg',
  },
  {
    id: 'spk_8',
    name: 'Kartikeya Baldawa',
    time_label: 'Founder & CEO',
    topic: 'KSM-66 Ashwagandha',
    image_url: '/assets/speakers/kartikeya-baldawa.jpg',
  },
  {
    id: 'spk_9',
    name: 'Suresh Sodhani',
    time_label: 'MD, Century Enka Ltd.',
    topic: 'Jury Member · Ventures & Mentors',
    image_url: '/assets/speakers/suresh-sodhani.jpg',
  },
  {
    id: 'spk_10',
    name: 'Sh. Arun Maheshwari',
    time_label: 'MD, JSW Infrastructure',
    topic: 'Sat, 09 Jan · 3:15 PM · Keynote',
    image_url: '/assets/speakers/arun-maheshwari.jpg',
  },
  {
    id: 'spk_11',
    name: 'Jayant Mundhra',
    time_label: 'Author and Business Analyst',
    topic: '',
    image_url: '/assets/speakers/jayant-mundhra.jpg',
  },
  {
    id: 'spk_12',
    name: 'Gauri Kirloskar',
    time_label: 'MD, Kirloskar Oil Engines',
    topic: '',
    image_url: '/assets/speakers/gauri-kirloskar.jpg',
  },
];

const DEFAULT_SPONSORS_FALLBACK: SponsorItem[] = [
  {
    id: 'spn_1',
    name: 'RR KABEL',
    tier: 'Title Sponsor',
    image_url: '/assets/aistudio/RR_logo_cropped.jpeg',
  },
  {
    id: 'spn_2',
    name: 'Supreme Industries',
    tier: 'Platinum Sponsor',
    image_url: '/assets/sponsors/supreme-industries.svg',
  },
  {
    id: 'spn_3',
    name: 'Majestic Group',
    tier: 'Gold Sponsor',
    image_url: '/assets/sponsors/majestic-group.png',
  },
  {
    id: 'spn_4',
    name: 'Estofa Consco',
    tier: 'Kit Sponsor',
    image_url: '/assets/sponsors/estofa-consco.png',
  },
  {
    id: 'spn_5',
    name: 'Century Enka',
    tier: 'Silver Sponsor',
    image_url: '/assets/sponsors/century-enka.png',
  },
  {
    id: 'spn_6',
    name: 'Alchemist',
    tier: 'Silver Sponsor',
    image_url: '/assets/sponsors/alchemist.png',
  },
  {
    id: 'spn_7',
    name: 'Lacma',
    tier: 'Silver Sponsor',
    image_url: '/assets/sponsors/lacma.webp',
  },
];

/**
 * Sponsor logo tile. Light/white logos (transparent PNG/SVG) are invisible on a
 * white tile, so detect average luminance of opaque pixels and switch to a dark tile.
 */
function SponsorLogoTile({ src, alt }: { src: string; alt: string }) {
  const [isLight, setIsLight] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 40) continue;
          sum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          count++;
        }
        if (!cancelled && count > 0) setIsLight(sum / count > 0.85);
      } catch {
        /* cross-origin image: keep white tile */
      }
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <div
      className={`w-full h-24 rounded-lg p-3 flex items-center justify-center shadow-inner ${
        isLight ? 'bg-[#0B0630]' : 'bg-white'
      }`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="max-h-full max-w-full object-contain"
      />
    </div>
  );
}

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

  // Navigation & Modal States (supports /awards, /calendar, /ventures-mentors, /mypass, /group-portal, /admin URL routes)
  const [viewMode, setViewMode] = useState<'PUBLIC' | 'AWARDS' | 'CALENDAR' | 'VM' | 'MYPASS' | 'GROUP_PORTAL' | 'ADMIN'>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const pageParam = params.get('page');
      if (path.startsWith('/admin') || params.get('admin') === '1') return 'ADMIN';
      if (path.startsWith('/group-portal')) return 'GROUP_PORTAL';
      if (path.startsWith('/awards') || pageParam === 'awards') return 'AWARDS';
      if (path.startsWith('/calendar') || pageParam === 'calendar') return 'CALENDAR';
      if (path.startsWith('/ventures-mentors') || path.startsWith('/vm') || pageParam === 'vm') return 'VM';
      if (path.startsWith('/mypass') || pageParam === 'mypass' || params.get('ticket')) return 'MYPASS';
    }
    return 'PUBLIC';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [regModalOpen, setRegModalOpen] = useState<boolean>(false);
  const [editPendingTicket, setEditPendingTicket] = useState<AttendeeTicketPayload | null>(null);
  const [preselectedCategoryId, setPreselectedCategoryId] = useState<
    string | undefined
  >(undefined);

  const [ticketModalOpen, setTicketModalOpen] = useState<boolean>(false);
  const [activeTicketToken, setActiveTicketToken] = useState<string | null>(
    null
  );
  const [ticketInitialAuthMode, setTicketInitialAuthMode] = useState<
    'LOOKUP' | 'OTP' | 'GROUP'
  >('LOOKUP');
  const [groupLinkToken, setGroupLinkToken] = useState<string | null>(null);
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

  const [activeCalendarDay, setActiveCalendarDay] = useState<1 | 2>(1);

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

  const navigateToAwards = useCallback(() => {
    if (typeof window !== 'undefined' && !window.location.pathname.toLowerCase().startsWith('/awards')) {
      window.history.pushState({}, '', '/awards');
    }
    setViewMode('AWARDS');
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateToCalendar = useCallback(() => {
    if (typeof window !== 'undefined' && !window.location.pathname.toLowerCase().startsWith('/calendar')) {
      window.history.pushState({}, '', '/calendar');
    }
    setViewMode('CALENDAR');
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateToMyPass = useCallback(
    (token?: string | null, authMode: 'LOOKUP' | 'OTP' | 'GROUP' = 'LOOKUP') => {
      if (token !== undefined) {
        setActiveTicketToken(token);
      }
      setTicketInitialAuthMode(authMode);
      if (authMode === 'GROUP') {
        if (typeof window !== 'undefined') {
          window.history.pushState({}, '', '/group-portal');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        setViewMode('GROUP_PORTAL');
        setMobileMenuOpen(false);
        return;
      }
      if (typeof window !== 'undefined') {
        const nextUrl = token ? `/mypass?ticket=${encodeURIComponent(token)}` : '/mypass';
        window.history.pushState({}, '', nextUrl);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setViewMode('MYPASS');
      setMobileMenuOpen(false);
    },
    []
  );

  const navigateToAdmin = useCallback(() => {
    if (typeof window !== 'undefined' && !window.location.pathname.toLowerCase().startsWith('/admin')) {
      window.history.pushState({}, '', '/admin/registrations');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setViewMode('ADMIN');
    setMobileMenuOpen(false);
  }, []);

  const navigateToVm = useCallback(() => {
    if (typeof window !== 'undefined' && !window.location.pathname.toLowerCase().startsWith('/ventures-mentors')) {
      window.history.pushState({}, '', '/ventures-mentors');
    }
    setViewMode('VM');
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const navigateToHome = useCallback((hash?: string) => {
    if (typeof window !== 'undefined') {
      const nextUrl = hash ? `/${hash}` : '/';
      if (window.location.pathname !== '/' || (hash && window.location.hash !== hash)) {
        window.history.pushState({}, '', nextUrl);
      }
    }
    setViewMode('PUBLIC');
    setMobileMenuOpen(false);
    if (hash && typeof window !== 'undefined') {
      window.setTimeout(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
    const params = new URLSearchParams(window.location.search);
    const urlGroup = params.get('group');
    if (urlGroup) {
      setGroupLinkToken(urlGroup);
    }
    const urlTicket = params.get('ticket');
    if (urlTicket) {
      setActiveTicketToken(urlTicket);
      setViewMode('MYPASS');
    }
    if (params.get('admin') === '1' || window.location.pathname.toLowerCase().startsWith('/admin')) {
      setViewMode('ADMIN');
    } else if (window.location.pathname.toLowerCase().startsWith('/group-portal')) {
      setTicketInitialAuthMode('GROUP');
      setViewMode('GROUP_PORTAL');
    } else if (
      window.location.pathname.toLowerCase().startsWith('/awards') ||
      params.get('page') === 'awards'
    ) {
      setViewMode('AWARDS');
    } else if (
      window.location.pathname.toLowerCase().startsWith('/calendar') ||
      params.get('page') === 'calendar'
    ) {
      setViewMode('CALENDAR');
    } else if (
      window.location.pathname.toLowerCase().startsWith('/ventures-mentors') ||
      window.location.pathname.toLowerCase().startsWith('/vm') ||
      params.get('page') === 'vm'
    ) {
      setViewMode('VM');
    } else if (
      window.location.pathname.toLowerCase().startsWith('/mypass') ||
      params.get('page') === 'mypass' ||
      urlTicket
    ) {
      setViewMode('MYPASS');
    }

    const handlePopState = () => {
      const path = window.location.pathname.toLowerCase();
      const popParams = new URLSearchParams(window.location.search);
      if (!window.location.hash.startsWith('#register')) {
        setRegModalOpen(false);
      }
      if (path.startsWith('/admin') || popParams.get('admin') === '1') {
        setViewMode('ADMIN');
      } else if (path.startsWith('/group-portal')) {
        setTicketInitialAuthMode('GROUP');
        setViewMode('GROUP_PORTAL');
      } else if (path.startsWith('/awards')) {
        setViewMode('AWARDS');
      } else if (path.startsWith('/calendar')) {
        setViewMode('CALENDAR');
      } else if (path.startsWith('/ventures-mentors') || path.startsWith('/vm')) {
        setViewMode('VM');
      } else if (path.startsWith('/mypass') || popParams.get('ticket')) {
        setViewMode('MYPASS');
      } else {
        setViewMode('PUBLIC');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [fetchBootstrap]);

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

  // Track public page views for Admin Traffic Analytics
  useEffect(() => {
    if (viewMode === 'ADMIN') return;
    try {
      const sidKey = 'bizcon_visitor_sid';
      let sid = sessionStorage.getItem(sidKey);
      if (!sid) {
        sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
        sessionStorage.setItem(sidKey, sid);
      }
      const path =
        viewMode === 'AWARDS'
          ? '/awards'
          : viewMode === 'CALENDAR'
          ? '/calendar'
          : '/';
      fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path,
          sessionId: sid,
          referrer: document.referrer || '',
        }),
      }).catch(() => {});
    } catch {
      // ignore tracking errors
    }
  }, [viewMode]);

  const openRegistrationWithCategory = (catId?: string) => {
    setPreselectedCategoryId(catId);
    setRegModalOpen(true);
    if (typeof window !== 'undefined' && !window.location.hash.startsWith('#register')) {
      window.history.pushState({}, '', `${window.location.pathname}${window.location.search}#register`);
    }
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
        .filter((s) => {
          if (s.day_date !== targetDate) return false;
          const text = `${s.title || ''} ${s.description || ''} ${s.speaker || ''}`.toLowerCase();
          return (
            !text.includes('felicitation') &&
            !text.includes('all other sponsors') &&
            !(text.includes('title sponsor') && text.includes('platinum'))
          );
        })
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

  if (groupLinkToken) {
    return (
      <>
        <GroupBookingCheckoutPage
          linkToken={groupLinkToken}
          settings={settings}
          onBackToHome={() => {
            setGroupLinkToken(null);
            window.history.pushState({}, '', '/');
          }}
          onOpenGroupPortalInMyPass={() => {
            setGroupLinkToken(null);
            navigateToMyPass(null, 'GROUP');
          }}
        />
        <AttendeeTicketModal
          isOpen={ticketModalOpen}
          onClose={() => {
            setTicketModalOpen(false);
            setTicketInitialAuthMode('LOOKUP');
          }}
          initialToken={activeTicketToken}
          initialAuthMode={ticketInitialAuthMode}
          settings={settings}
          sessions={sessions}
          onDataUpdated={() => {
            fetchBootstrap();
          }}
          onSwitchToAdminLogin={() => {
            setTicketModalOpen(false);
            navigateToAdmin();
          }}
          onUserAuthenticated={(token, email, name) => {
            setLoggedInUser({ token, email, name });
          }}
          onUserLogout={() => {
            setLoggedInUser(null);
          }}
          onEditPendingRegistration={(pendingTicket) => {
            setEditPendingTicket(pendingTicket);
            setTicketModalOpen(false);
            setRegModalOpen(true);
          }}
        />
        <HelpMeWidget />
      </>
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
          navigateToHome();
          fetchBootstrap();
        }}
        onSwitchToUserLogin={() => {
          navigateToMyPass(null, 'LOOKUP');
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

  const speakersList =
    settings.speakers && settings.speakers.length > 0
      ? settings.speakers
      : DEFAULT_SPEAKERS_FALLBACK;

  const sponsorsList =
    settings.sponsors && settings.sponsors.length > 0
      ? settings.sponsors
      : DEFAULT_SPONSORS_FALLBACK;

  // Duplicate arrays for seamless 50% infinite CSS marquee loop
  const marqueeSpeakers = [...speakersList, ...speakersList];
  const marqueeSponsors = [...sponsorsList, ...sponsorsList];

  return (
    <div className="min-h-screen bg-[#120636] text-[#14073A] flex flex-col overflow-x-clip">
      {/* =================================================================== */}
      {/* PERSISTENT 3-ZONE TOP NAVIGATION BAR (01A ROYAL INDIGO)             */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 bg-[#120636]/95 backdrop-blur-md border-b border-[#00AEEF]/30 text-white">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Official RR Kabel Presents MIG Bizcon 2027 Logo */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToHome();
            }}
            className="whitespace-nowrap shrink-0 focus:outline-none"
            aria-label="MIG BIZCON 2027 Home"
          >
            <HorizontalBrandLockup
              size="lg"
              showMigCrest={false}
              compactMobile
            />
          </a>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 font-display text-xl font-bold uppercase tracking-wider text-slate-200">
            <a
              href="/#about"
              onClick={(e) => {
                if (viewMode !== 'PUBLIC') {
                  e.preventDefault();
                  navigateToHome('#about');
                }
              }}
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="/#stay-options"
              onClick={(e) => {
                if (viewMode !== 'PUBLIC') {
                  e.preventDefault();
                  navigateToHome('#stay-options');
                }
              }}
              className="hover:text-[#00AEEF] transition-colors whitespace-nowrap shrink-0"
            >
              Stay
            </a>
            <a
              href="/calendar"
              onClick={(e) => {
                e.preventDefault();
                navigateToCalendar();
              }}
              className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'CALENDAR'
                  ? 'text-[#00AEEF]'
                  : 'hover:text-[#00AEEF]'
              }`}
            >
              Calendar
            </a>
            <a
              href="/awards"
              onClick={(e) => {
                e.preventDefault();
                navigateToAwards();
              }}
              className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'AWARDS'
                  ? 'text-[#00AEEF]'
                  : 'text-white hover:text-[#00AEEF]'
              }`}
            >
              <Award className="w-4 h-4 text-[#00AEEF]" />
              Awards
            </a>
            <a
              href="/ventures-mentors"
              onClick={(e) => {
                e.preventDefault();
                navigateToVm();
              }}
              className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'VM'
                  ? 'text-[#00AEEF]'
                  : 'text-white hover:text-[#00AEEF]'
              }`}
            >
              V&amp;M
            </a>
            <a
              href="/mypass"
              onClick={(e) => {
                e.preventDefault();
                navigateToMyPass(loggedInUser?.token || null, 'LOOKUP');
              }}
              className={`inline-flex items-center gap-1.5 transition-colors uppercase whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'MYPASS'
                  ? 'text-[#00AEEF]'
                  : 'text-[#CCFF00] hover:text-[#00AEEF]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              My Pass
            </a>
          </nav>

          {/* Zone 3: Official MIG Crest (Desktop) + Primary Conversion CTA */}
          <div className="flex items-center gap-1.5 sm:gap-3.5 shrink-0">
            <MigOfficialCrest
              size="sm"
              migLogoUrl={settings.mig_logo_url}
              className="hidden md:block"
            />
            <button
              type="button"
              onClick={() => openRegistrationWithCategory()}
              className="px-2.5 sm:px-5 py-1.5 sm:py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-sm sm:text-xl uppercase tracking-wider rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              REGISTER &gt;
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden p-1.5 sm:p-2 text-slate-200 hover:text-white"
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
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigateToHome();
              }}
              className="block text-white hover:text-[#00AEEF]"
            >
              Home
            </a>
            <a
              href="/#about"
              onClick={(e) => {
                e.preventDefault();
                navigateToHome('#about');
              }}
              className="block text-white hover:text-[#00AEEF]"
            >
              About
            </a>
            <a
              href="/#stay-options"
              onClick={(e) => {
                e.preventDefault();
                navigateToHome('#stay-options');
              }}
              className="block text-white hover:text-[#00AEEF]"
            >
              Stay
            </a>
            <a
              href="/calendar"
              onClick={(e) => {
                e.preventDefault();
                navigateToCalendar();
              }}
              className={`inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'CALENDAR'
                  ? 'text-[#00AEEF]'
                  : 'hover:text-[#00AEEF]'
              }`}
            >
              Calendar
            </a>
            <a
              href="/awards"
              onClick={(e) => {
                e.preventDefault();
                navigateToAwards();
              }}
              className="block text-[#00AEEF] font-bold"
            >
              MIG Awards 2027
            </a>
            <a
              href="/ventures-mentors"
              onClick={(e) => {
                e.preventDefault();
                navigateToVm();
              }}
              className="block text-white hover:text-[#00AEEF] font-bold"
            >
              Ventures &amp; Mentors
            </a>
            <a
              href="/mypass"
              onClick={(e) => {
                e.preventDefault();
                navigateToMyPass(loggedInUser?.token || null, 'LOOKUP');
              }}
              className="block text-left text-[#CCFF00] font-bold uppercase"
            >
              My Pass
            </a>
          </div>
        )}
      </header>

      {viewMode === 'AWARDS' ? (
        <AwardsPage
          settings={settings}
          onBackToConclave={() => navigateToHome()}
          onOpenRegistration={() => openRegistrationWithCategory()}
        />
      ) : viewMode === 'CALENDAR' ? (
        <CalendarPage
          settings={settings}
          sessions={sessions}
          onBackToConclave={() => navigateToHome()}
          onNavigateToPasses={() => navigateToHome('#stay-options')}
          onNavigateToAwards={navigateToAwards}
          onOpenRegistration={() => openRegistrationWithCategory()}
        />
      ) : viewMode === 'VM' ? (
        <VenturesMentorsPage
          settings={settings}
          onBackToConclave={() => navigateToHome()}
        />
      ) : viewMode === 'MYPASS' || viewMode === 'GROUP_PORTAL' ? (
        <AttendeeTicketModal
          asPage
          isOpen={true}
          onClose={() => navigateToHome()}
          initialToken={viewMode === 'GROUP_PORTAL' ? null : activeTicketToken}
          initialAuthMode={viewMode === 'GROUP_PORTAL' ? 'GROUP' : ticketInitialAuthMode}
          settings={settings}
          sessions={sessions}
          onDataUpdated={() => {
            fetchBootstrap();
          }}
          onSwitchToAdminLogin={() => {
            navigateToAdmin();
          }}
          onUserAuthenticated={(token, email, name) => {
            setLoggedInUser({ token, email, name });
          }}
          onUserLogout={() => {
            setLoggedInUser(null);
          }}
          onEditPendingRegistration={(pendingTicket) => {
            setEditPendingTicket(pendingTicket);
            setTicketModalOpen(false);
            setViewMode('PUBLIC');
            window.history.pushState({}, '', '/#register');
            setRegModalOpen(true);
          }}
        />
      ) : (
        <>

      {/* =================================================================== */}
      {/* PAGE 1: HERO SECTION (LARGE FRONT BIZCON 2027 LOGO + FUTURE FORWARD)*/}
      {/* =================================================================== */}
      <section
        id="home"
        className="relative overflow-hidden bizcon-scanlines py-14 lg:py-16 border-b border-[#00AEEF]/25 text-white"
      >
        {/* Background Layer (z-0): Large, Dimmed Pixel Chevron Matrix */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-[-6%] top-1/2 -translate-y-1/2 w-[560px] sm:w-[760px] lg:w-[980px] opacity-25 z-0"
        >
          <PixelChevronMatrix className="w-full" />
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Top Logo Row: BizCon Logo Left + Future Forward Logo Right (on Laptop/Desktop) */}
          <div className="flex flex-wrap items-center justify-between gap-6 pb-6 mb-6 border-b border-white/15">
            <BizconLogoLockup
              size="xl"
              bizconLogoUrl={settings.bizcon_logo_url}
            />
            <FutureForwardHeroHeadline className="hidden lg:block shrink-0" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left Column (7 Cols): FUTURE FORWARD Headline (Mobile) + Details */}
            <div className="lg:col-span-7 space-y-6">

              <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded bg-white/10 border border-white/15 text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF]">
                <span>A NATIONAL BUSINESS CONCLAVE &amp; EXHIBITION</span>
              </div>

              <FutureForwardHeroHeadline className="lg:hidden" />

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

              {/* Primary Conversion CTA (User/Admin Login White Button Removed) */}
              <div className="pt-1 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => openRegistrationWithCategory()}
                  className="px-8 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-2xl uppercase tracking-wider rounded-sm shadow-xl transition-transform duration-150 hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  REGISTER NOW &gt;&gt;
                </button>
              </div>
            </div>

            {/* Right Column (5 Cols): Content Highlights (Above Background Chevrons) */}
            <div className="lg:col-span-5 space-y-6">
              <div className="pt-4 border-t border-white/15 grid grid-cols-2 gap-3 font-display text-xl font-extrabold uppercase tracking-wider">
                {[
                  'IMMERSIVE LEARNING',
                  'BUSINESS SHOWCASE EXPO',
                  'BUSINESS NETWORKING',
                  'VENTURES & MENTORS',
                  'MIG AWARDS 2027',
                  'BEYOND BOARDROOMS',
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
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* LIVE REGISTRATION STATISTICS STRIP (Shown once >= 175 attendees)    */}
      {/* =================================================================== */}
      {liveStats.totalConfirmed >= 175 && (
      <section className="bg-[#160840] border-b border-[#00AEEF]/25 py-6 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 items-center">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase text-[#00AEEF]">
              LIVE PARTICIPATION
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-white">
              NATIONWIDE MOMENTUM
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl font-extrabold text-white tabular-nums">
              {liveStats.totalConfirmed}
            </div>
            <div className="text-xs text-slate-300 uppercase font-mono">
              Confirmed Delegates
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl font-extrabold text-[#00AEEF] tabular-nums">
              {liveStats.statesRepresented}
            </div>
            <div className="text-xs text-slate-300 uppercase font-mono">
              States Represented
            </div>
          </div>
          <div className="border-l border-white/15 pl-5">
            <div className="font-mono text-3xl font-extrabold text-[#CCFF00] tabular-nums">
              {liveStats.citiesRepresented}
            </div>
            <div className="text-xs text-slate-300 uppercase font-mono">
              Business Cities
            </div>
          </div>
        </div>
      </section>
      )}

      {/* =================================================================== */}
      {/* AUTO-SCROLLING SPEAKERS SCROLLER (L -> R) & SPONSORS SCROLLER (R->L)*/}
      {/* =================================================================== */}
      <section className="py-12 bizcon-indigo-section border-b border-[#00AEEF]/25 text-white overflow-hidden space-y-10">
        {/* Speakers Scroller (Left to Right: Image -> Name -> Time & Topic) */}
        <div className="space-y-4">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
              SPEAKERS
            </h2>
          </div>

          <div className="relative w-full overflow-hidden">
            <div className="bizcon-marquee-lr gap-5 px-2.5">
              {marqueeSpeakers.map((spk, idx) => (
                <div
                  key={`${spk.id}-${idx}`}
                  className="w-64 shrink-0 bg-[#1B0B4E]/90 border border-[#00AEEF]/35 rounded-xl overflow-hidden shadow-lg flex flex-col"
                >
                  <div className="w-full aspect-square overflow-hidden bg-[#120636]">
                    <img
                      src={spk.image_url}
                      alt={spk.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="p-4 space-y-2 flex-1 flex flex-col justify-between min-h-[112px]">
                    <div className="font-display text-2xl font-extrabold uppercase text-white leading-tight line-clamp-1">
                      {spk.name}
                    </div>
                    <div className="space-y-0.5 pt-1.5 border-t border-white/10">
                      <div className="font-mono text-xs font-bold uppercase text-[#00AEEF] leading-snug line-clamp-1">
                        {spk.time_label}
                      </div>
                      <div className="text-sm font-semibold text-slate-200 leading-snug line-clamp-1">
                        {spk.topic}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sponsors Scroller (Right to Left: Image -> Sponsor Name) */}
        <div className="space-y-4 pt-4 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-wide text-white">
              SPONSORS &amp; PARTNERS
            </h2>
          </div>

          <div className="relative w-full overflow-hidden">
            <div className="bizcon-marquee-rl gap-5 px-2.5">
              {marqueeSponsors.map((spn, idx) => {
                const tierLabel = spn.tier || 'Official Sponsor';
                const lowerTier = tierLabel.toLowerCase();
                const isTitle = lowerTier.includes('title');
                const isPlatinum = lowerTier.includes('platinum');
                const isGold = lowerTier.includes('gold');
                const isKit = lowerTier.includes('kit');

                const cardClasses = isTitle
                  ? 'sponsor-shimmer-card sponsor-tier-title'
                  : isPlatinum
                  ? 'sponsor-shimmer-card sponsor-tier-platinum'
                  : isGold
                  ? 'sponsor-shimmer-card sponsor-tier-gold'
                  : 'bg-[#1B0B4E]/90 border border-white/15';

                const badgeClasses = isTitle
                  ? 'bg-[#00AEEF] text-[#0B0426]'
                  : isPlatinum
                  ? 'bg-gradient-to-r from-slate-200 via-white to-slate-300 text-[#0B0426]'
                  : isGold
                  ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-[#0B0426]'
                  : isKit
                  ? 'bg-[#CCFF00]/20 text-[#CCFF00] border border-[#CCFF00]/40'
                  : 'bg-slate-400/15 text-slate-200 border border-slate-300/30';

                return (
                  <div
                    key={`${spn.id}-${idx}`}
                    className={`w-64 shrink-0 rounded-xl p-4 shadow-lg flex flex-col items-center text-center gap-2.5 ${cardClasses}`}
                  >
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-wider ${badgeClasses}`}
                    >
                      {tierLabel}
                    </span>
                    <SponsorLogoTile
                      src={(spn.logo_url || spn.image_url) as string}
                      alt={spn.name}
                    />
                    <div className="font-display text-xl font-extrabold uppercase text-white tracking-wide">
                      {spn.name}
                    </div>
                  </div>
                );
              })}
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
                THE JOURNEY SO FAR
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
                    {m.year}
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
                2027 · FLAME UNIVERSITY, PUNE
              </div>
              <h3 className="font-display text-2xl font-extrabold text-white">
                A national business gathering in collaboration with FLAME
                University
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-5 shrink-0">
              <FlameUniversityLogo size="md" />
              <button
                type="button"
                onClick={() => openRegistrationWithCategory()}
                className="px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded-sm shrink-0 cursor-pointer"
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
                WHAT IS BIZCON?
              </h2>
              <p className="text-base text-slate-600 mt-2 leading-relaxed">
                {settings.about_content}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bizcon-white-card rounded-xl p-6 space-y-3 border-t-4 border-t-[#14073A]">
                <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                  WHO&apos;S IN THE ROOM?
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
                  WHAT HAPPENS HERE?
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
                    <FlameUniversityLogo size="sm" />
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
                    title: 'ARTIFICIAL INTELLIGENCE',
                    desc: 'Applied AI, automation & factory intelligence.',
                  },
                  {
                    title: '21ST CENTURY LEADERSHIP',
                    desc: 'Capital allocation, M&A & high-growth talent.',
                  },
                  {
                    title: 'FAMILY BUSINESS DYNAMICS',
                    desc: 'Succession, family constitutions & wealth offices.',
                  },
                  {
                    title: 'EMERGING OPPORTUNITIES',
                    desc: 'New growth corridors, exports & next-wave sectors.',
                  },
                ].map((track) => (
                  <div
                    key={track.title}
                    className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-1 shadow-xs"
                  >
                    <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                      {track.title}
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
                  VENTURES &amp; MENTORS COMPETITION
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
              <div className="bg-white/10 border border-white/15 rounded-lg px-3.5 py-2.5 text-xs">
                <div className="font-mono font-bold uppercase text-[#CCFF00]">
                  JURY MEMBER
                </div>
                <div className="font-semibold text-white mt-0.5">
                  Suresh Sodhani · MD, Century Enka Ltd.
                </div>
              </div>
              <div className="text-xs font-mono font-extrabold uppercase text-[#00AEEF]">
                TOP 3 BUSINESS IDEAS RECEIVE PRIZES
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* REACTIVE D3 INTERACTIVE MAP OF INDIA (UNDERNEATH JOURNEY SO FAR)    */}
      {/* =================================================================== */}
      <IndiaMap3D
        categories={categories}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* DYNAMIC CALENDAR SUMMARY & LINK TO /calendar                        */}
      {/* =================================================================== */}
      <section
        id="agenda"
        className="py-16 bizcon-indigo-section border-b border-[#00AEEF]/25 text-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 bg-[#180946]/90 border border-[#00AEEF]/35 rounded-2xl p-6 sm:p-8 shadow-xl">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#00AEEF]">
                PROGRAM SCHEDULE · 08–09 JANUARY 2027 · FLAME UNIVERSITY, PUNE
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white">
                {settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM'} &gt;&gt;
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Explore the full two-day agenda including Keynotes, 4 Parallel
                Knowledge Tracks, Ventures &amp; Mentors Pitch Finale, and the
                MIG Awards 2027 Ceremony.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href="/calendar"
                onClick={(e) => {
                  e.preventDefault();
                  navigateToCalendar();
                }}
                className="px-6 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded-sm shadow-lg inline-flex items-center gap-2 transition-colors"
              >
                <span>OPEN FULL CALENDAR</span>
                <ArrowRight className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* MIG Awards 2027 Strip */}
          <div className="pt-8 border-t border-white/15 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#CCFF00]">
                  <Award className="w-4 h-4" /> NATIONAL HONOURS · DAY 2 (9TH JANUARY 2027)
                </div>
                <h3 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white mt-0.5">
                  MIG AWARDS 2027 | CELEBRATING EXCELLENCE
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="/awards"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToAwards();
                  }}
                  className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded-sm transition-colors inline-flex items-center gap-2"
                >
                  <span>VIEW AWARDS</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <span className="px-4 py-2.5 bg-[#1B0A4C] border border-[#CCFF00]/60 text-[#CCFF00] font-mono font-bold text-xs uppercase tracking-wider rounded-sm">
                  Nominations Closed
                </span>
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
                  className="bg-[#1B0A4C] border border-white/15 rounded-xl p-4 space-y-1 shadow-md"
                >
                  <div className="font-display text-2xl font-black text-[#00AEEF]">
                    {aw.num}
                  </div>
                  <div className="font-display text-xl font-extrabold uppercase text-white leading-tight">
                    {aw.title}
                  </div>
                  <div className="text-[11px] text-slate-300">{aw.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* STAY OPTIONS GALLERY (DUAL OCCUPANCY) & LOGISTICS                   */}
      {/* =================================================================== */}
      <section
        id="stay-options"
        className="py-16 bg-white border-b border-slate-200/90"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                NIGHT OF 8 JANUARY 2027 · DUAL OCCUPANCY ACCOMMODATION
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-1">
                STAY OPTIONS &amp; VENUE GALLERY &gt;&gt;
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openRegistrationWithCategory()}
              className="px-6 py-3 bg-[#14073A] hover:bg-[#00AEEF] text-white hover:text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded-sm transition-colors cursor-pointer shrink-0"
            >
              REGISTER NOW &gt;&gt;
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Option 1: FLAME University Campus Stay (Dual Occupancy) */}
            <div className="bizcon-white-card rounded-2xl p-6 space-y-5 border-t-4 border-t-[#14073A]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded bg-[#00AEEF]/15 text-[#0088CC] font-mono text-[11px] font-extrabold uppercase">
                    DUAL OCCUPANCY · ON-CAMPUS
                  </span>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-[#14073A] mt-2">
                    FLAME UNIVERSITY CAMPUS STAY
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Twin-sharing residential campus rooms at FLAME University, Lavale, Pune (Night of 8 Jan 2027).
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-extrabold text-[#14073A] tabular-nums">
                    + ₹2,000
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#0088CC]">
                    + 18% GST (Dual Occupancy)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { src: '/assets/stay/flame-3.jpg', alt: 'FLAME University Accommodation Spaces' },
                  { src: '/assets/stay/flame-1.jpg', alt: 'FLAME University Campus Spaces' },
                  { src: '/assets/stay/flame-2.jpg', alt: 'FLAME University Campus Grounds' },
                ].map((img) => (
                  <div key={img.src} className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={img.src}
                      alt={img.alt}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Option 2: Oxford Golf Club / Resort Stay (Dual Occupancy) */}
            <div className="bizcon-white-card rounded-2xl p-6 space-y-5 border-t-4 border-t-[#00AEEF]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-1 rounded bg-[#14073A] text-[#CCFF00] font-mono text-[11px] font-extrabold uppercase">
                    DUAL OCCUPANCY · RESORT STAY
                  </span>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-[#14073A] mt-2">
                    OXFORD GOLF CLUB / RESORT
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Dual-occupancy luxury resort suites &amp; chalets at Oxford Golf Resort, Pune (Night of 8 Jan 2027).
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-extrabold text-[#14073A] tabular-nums">
                    + ₹5,000
                  </div>
                  <div className="text-[11px] font-mono font-bold text-[#0088CC]">
                    + 18% GST (Dual Occupancy)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { src: '/assets/stay/oxford-1.jpg', alt: 'Oxford Golf Resort Pune Room' },
                  { src: '/assets/stay/oxford-2.jpg', alt: 'Oxford Golf Resort Luxury Suite' },
                  { src: '/assets/stay/oxford-3.jpg', alt: 'Oxford Golf Resort Balcony View' },
                ].map((img) => (
                  <div key={img.src} className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={img.src}
                      alt={img.alt}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                ))}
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
        </div>
      </section>

      {/* =================================================================== */}
      {/* LIVE DELEGATE REGISTRATION WALL                                     */}
      {/* =================================================================== */}
      <LiveRegistrationWall
        categories={categories}
        wallSettings={settings.wall_settings}
        onRegisterClick={() => openRegistrationWithCategory()}
      />

      {/* =================================================================== */}
      {/* VENUE DETAILS, EVENT FAQS & CONTACT INFORMATION (ROYAL INDIGO)      */}
      {/* =================================================================== */}
      <section className="py-16 bizcon-indigo-section border-t border-[#00AEEF]/25 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left 7 Cols: Event FAQs */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-4xl font-extrabold uppercase text-white">
              FAQS &gt;&gt;
            </h2>

            <div className="space-y-2.5">
              {settings.faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="bg-[#1B0A4C]/90 border border-white/15 rounded-xl overflow-hidden shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      <span className="font-bold text-xs sm:text-sm text-white">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#00AEEF] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 text-xs text-slate-200 leading-relaxed border-t border-white/10 pt-2.5">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 Cols: Venue & Secretariat Contact Details */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#1B0A4C] text-white border border-[#00AEEF]/35 rounded-2xl p-6 space-y-3.5 shadow-lg">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  HOST VENUE
                </div>
                <FlameUniversityLogo size="sm" />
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

            <div className="bg-white text-[#14073A] rounded-2xl p-6 space-y-2.5 text-xs shadow-lg">
              <div className="text-xs font-mono font-bold uppercase text-[#0088CC]">
                CONTACT DETAILS
              </div>
              <div className="flex items-center gap-2.5 text-slate-800 font-semibold">
                <Phone className="w-4 h-4 text-[#0088CC] shrink-0" />
                <a
                  href="tel:+918498980000"
                  className="font-mono hover:text-[#0088CC]"
                >
                  +91 849 898 0000
                </a>
              </div>
              <div className="flex items-center gap-2.5 text-slate-800 font-semibold">
                <Mail className="w-4 h-4 text-[#0088CC] shrink-0" />
                <a
                  href="mailto:register@migindia.org"
                  className="hover:text-[#0088CC]"
                >
                  register@migindia.org
                </a>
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
      {/* QUIET FOOTER (ONLY TERMS & PRIVACY IN BOTTOM NAVIGATION)            */}
      {/* =================================================================== */}
      <footer className="bg-[#0B0426] border-t border-white/10 py-8 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <HorizontalBrandLockup
              size="sm"
              migLogoUrl={settings.mig_logo_url}
            />
            <FlameUniversityLogo size="sm" />
            <div className="border-l border-white/15 pl-4 space-y-0.5">
              <div className="text-white font-bold">
                Mahesh Industrial Group
              </div>
              <div className="text-[11px] text-slate-300">
                CTS No. 3201B, Bldg No. A Symphony, Range Hills Road, Ashok Nagar, Pune - 411020, Maharashtra, India
              </div>
              <div>
                © {new Date().getFullYear()} MIG BIZCON 2027 · +91 849 898 0000 ·{' '}
                <a
                  href="mailto:register@migindia.org"
                  className="text-[#00AEEF] hover:underline"
                >
                  register@migindia.org
                </a>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-5">
            <a
              href="/calendar"
              onClick={(e) => {
                e.preventDefault();
                navigateToCalendar();
              }}
              className="text-[#00AEEF] hover:text-white cursor-pointer"
            >
              Program Calendar
            </a>
            <a
              href="/awards"
              onClick={(e) => {
                e.preventDefault();
                navigateToAwards();
              }}
              className="text-[#00AEEF] hover:text-white cursor-pointer"
            >
              MIG Awards 2027
            </a>
            <a
              href="/ventures-mentors"
              onClick={(e) => {
                e.preventDefault();
                navigateToVm();
              }}
              className="text-[#00AEEF] hover:text-white cursor-pointer"
            >
              Ventures &amp; Mentors
            </a>
            <button
              type="button"
              onClick={() => setLegalModalOpen(true)}
              className="hover:text-white cursor-pointer"
            >
              Terms, Refund &amp; Privacy
            </button>
          </div>
        </div>
      </footer>
        </>
      )}

      {/* Multi-Step Registration Modal */}
      <RegistrationWizardModal
        isOpen={regModalOpen}
        onClose={() => {
          setRegModalOpen(false);
          setEditPendingTicket(null);
          if (typeof window !== 'undefined' && window.location.hash.startsWith('#register')) {
            window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
          }
        }}
        settings={settings}
        categories={categories}
        initialCategoryId={preselectedCategoryId}
        editPendingTicket={editPendingTicket}
        onPendingUpdated={(opaqueToken) => {
          setEditPendingTicket(null);
          setRegModalOpen(false);
          navigateToMyPass(opaqueToken, 'LOOKUP');
          fetchBootstrap();
        }}
        onRegistrationCreated={(opaqueToken) => {
          setEditPendingTicket(null);
          setRegModalOpen(false);
          navigateToMyPass(opaqueToken, 'LOOKUP');
          fetchBootstrap();
        }}
      />

      {/* Attendee User Portal (OTP Login, Pass Download, Dynamic Calendar & Security/Marketing Preferences) */}
      <AttendeeTicketModal
        isOpen={ticketModalOpen}
        onClose={() => {
          setTicketModalOpen(false);
          setTicketInitialAuthMode('LOOKUP');
        }}
        initialToken={activeTicketToken}
        initialAuthMode={ticketInitialAuthMode}
        settings={settings}
        sessions={sessions}
        onDataUpdated={() => {
          fetchBootstrap();
        }}
        onSwitchToAdminLogin={() => {
          setTicketModalOpen(false);
          setViewMode('ADMIN');
        }}
        onUserAuthenticated={(token, email, name) => {
          setLoggedInUser({ token, email, name });
        }}
        onUserLogout={() => {
          setLoggedInUser(null);
        }}
        onEditPendingRegistration={(pendingTicket) => {
          setEditPendingTicket(pendingTicket);
          setTicketModalOpen(false);
          setRegModalOpen(true);
        }}
      />

      {/* Terms & Privacy Policy Modal */}
      {legalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-2xl w-full bg-white text-[#14073A] border border-slate-200 rounded-2xl p-6 space-y-4 max-h-[80vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A]">
                ABOUT, CONTACT, TERMS &amp; POLICIES
              </h3>
              <button
                type="button"
                onClick={() => setLegalModalOpen(false)}
                className="p-1 text-slate-500 hover:text-[#14073A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4 text-xs text-slate-700">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1">
                <h4 className="font-bold text-[#0088CC] uppercase">
                  About Us &amp; Contact Details
                </h4>
                <p>
                  <strong>Legal Name:</strong> Mahesh Industrial Group
                </p>
                <p>
                  <strong>Registered Address:</strong> CTS No. 3201B, Bldg No. A Symphony, Range Hills Road, Ashok Nagar, Pune - 411020, Maharashtra, India
                </p>
                <p>
                  <strong>Email:</strong>{' '}
                  <a href="mailto:register@migindia.org" className="text-[#0088CC] hover:underline">
                    register@migindia.org
                  </a>{' '}
                  · <strong>Phone:</strong> +91 849 898 0000
                </p>
              </div>

              <div>
                <h4 className="font-bold text-[#0088CC] uppercase mb-1">
                  Terms &amp; Conditions
                </h4>
                <p className="whitespace-pre-line leading-relaxed">
                  {settings.terms_content}
                </p>
                <div className="mt-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                  <div className="font-bold text-[#14073A] uppercase text-[11px]">
                    Product / Service Listing &amp; INR Pricing
                  </div>
                  <div>• <strong>MIG Member Pass:</strong> ₹3,000 + 18% GST (₹3,540 total)</div>
                  <div>• <strong>Non-Member (Delegate) Pass:</strong> ₹6,000 + 18% GST (₹7,080 total)</div>
                  <div>• <strong>Optional Accommodation (Dual Occupancy, Night of 8 Jan 2027):</strong> FLAME University Campus ₹2,000 + 18% GST · Oxford Golf Club / Resort ₹5,000 + 18% GST</div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-[#0088CC] uppercase mb-1">
                  Refund &amp; Cancellation Policy
                </h4>
                <p className="leading-relaxed font-semibold text-[#14073A]">
                  Passes are non-transferrable and non-refundable.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-[#0088CC] uppercase mb-1">
                  Data Security &amp; Privacy Policy
                </h4>
                <p className="whitespace-pre-line leading-relaxed">
                  {settings.privacy_content}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      <HelpMeWidget />
    </div>
  );
}
