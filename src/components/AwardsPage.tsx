import React from 'react';
import { EventSettings } from '../types/bizcon';
import {
  BizconLogoLockup,
  FlameUniversityLogo,
  HorizontalBrandLockup,
  MigOfficialCrest,
} from './BrandGraphics';
import {
  Award,
  Calendar,
  CheckCircle2,
  Lock,
  Mail,
  ArrowLeft,
  Building2,
  TrendingUp,
} from 'lucide-react';

export interface AwardCategoryItem {
  number: string;
  title: string;
  tag: string;
  eligibility: string[];
  turnoverHeadline: string;
  turnoverSubnote?: string;
}

export const MIG_AWARDS_2027_CATEGORIES: AwardCategoryItem[] = [
  {
    number: '01',
    title: 'Bhagirathji Tapadia Male Entrepreneur Award',
    tag: 'Entrepreneur · Male',
    eligibility: [
      'Open to all',
      'Minimum 5 years and maximum 10 years in the same business',
      'Must be a first-generation entrepreneur',
    ],
    turnoverHeadline:
      'Business turnover (last working year): ₹7 crore (Manufacturing) & ₹2 crore (Services)',
    turnoverSubnote: 'Flyer reference: ₹10 crore (Manufacturing) & ₹3 crore (Services)',
  },
  {
    number: '02',
    title: 'Omkarnathji Malpani Female Entrepreneur Award',
    tag: 'Entrepreneur · Female',
    eligibility: [
      'Open to all',
      'Minimum 3 years and maximum 10 years in the same business',
      'Must be a first-generation entrepreneur',
    ],
    turnoverHeadline:
      'Business turnover (last working year): ₹1 crore (Manufacturing) & ₹0.5 crore (Services)',
  },
  {
    number: '03',
    title: 'Champalalji Sarda Professional Executive Award',
    tag: 'Professional Executive · Male / Female',
    eligibility: [
      'Up to 45 years of age',
      'Minimum 3 years in a senior decision-making position in the organisation',
      'Full-time employment',
    ],
    turnoverHeadline: 'Company turnover: minimum ₹100 crore',
  },
  {
    number: '04',
    title: 'Vishwanathji Behede Innovation Award',
    tag: 'Innovation · Male / Female',
    eligibility: [
      'Below 40 years of age',
      'Minimum 3 years of commercial sales / viable product innovation (services will not be considered)',
      'Key driver of innovation',
    ],
    turnoverHeadline: 'Business turnover (last working year): ₹50 lakh',
  },
  {
    number: '05',
    title: 'Sevaramji Lakhotia Outstanding Civil Services Award',
    tag: 'Civil Services · Male / Female',
    eligibility: [
      'Up to 45 years of age',
      'Minimum 5 years of experience at a senior Central Government / State Government position',
      'Full-time employment',
    ],
    turnoverHeadline:
      'Should be in the service of the State or Central Government and a Class 1 officer',
  },
  {
    number: '06',
    title: 'Rukhminiji Narayandasji Karwa Next-Gen Business Legacy Award',
    tag: 'Next-Gen Business Legacy',
    eligibility: [
      'Maximum 35 years of age (Below 35 years)',
      'At least 3 years of involvement in decision-making',
      'Average business growth of 20% (YoY) in the last 3 years, or the addition of a new product',
    ],
    turnoverHeadline:
      'Next generation showing excellence in operational scaling and implementation of modern practices',
  },
];

interface AwardsPageProps {
  settings: EventSettings;
  onBackToConclave: () => void;
  onOpenRegistration: () => void;
}

export const AwardsPage: React.FC<AwardsPageProps> = ({
  settings,
  onBackToConclave,
  onOpenRegistration,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#14073A]">
      {/* =================================================================== */}
      {/* HERO BANNER — MIG AWARDS 2027                                       */}
      {/* =================================================================== */}
      <section className="relative overflow-hidden bg-white border-b-2 border-[#00AEEF]/35 text-[#14073A]">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16">
          {/* Top Back to Conclave link */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-slate-200">
            <button
              type="button"
              onClick={onBackToConclave}
              className="inline-flex items-center gap-2 text-sm font-mono font-bold uppercase tracking-wider text-[#14073A] hover:text-[#0088CC] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back to MIG BIZCON 2027 Conclave
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left 7 Columns: Key Dates & Primary CTAs */}
            <div className="lg:col-span-7 space-y-6">
              <div className="flex flex-wrap items-center gap-5">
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

              <div className="space-y-2">
                <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-black uppercase tracking-tight leading-none text-[#14073A]">
                  MIG AWARDS <span className="text-[#0088CC]">2027</span> &gt;&gt;
                </h1>
                <p className="font-display text-2xl sm:text-4xl font-black uppercase tracking-wide text-[#14073A]">
                  Honoring Visionaries, Inspirers &amp; Change Makers
                </p>
              </div>

              <div className="space-y-3 text-base sm:text-lg font-bold text-[#14073A] leading-relaxed max-w-2xl">
                <p>
                  <strong className="font-black text-[#14073A]">
                    Mahesh Industrial Group (MIG)
                  </strong>{' '}
                  invites entries for the{' '}
                  <strong className="font-black text-[#0088CC]">MIG Awards 2027</strong>{' '}
                  from all eligible Maheshwari members across India.
                </p>
                <p>
                  The MIG Awards honour the visionaries, inspirers and change
                  makers of our community. If you or someone you know deserves
                  this recognition, please apply or nominate today.
                </p>
              </div>

              {/* Key Dates Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="bg-[#180946]/90 border-2 border-[#00AEEF] rounded-xl p-4 flex items-start gap-3.5 shadow-lg">
                  <div className="p-2.5 rounded-lg bg-[#00AEEF]/20 text-[#00AEEF] shrink-0">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#00AEEF]">
                      SUBMISSION DEADLINE
                    </div>
                    <div className="font-display text-2xl sm:text-3xl font-black uppercase text-white mt-0.5">
                      25th December 2026
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Last date for submission of form
                    </div>
                  </div>
                </div>

                <div className="bg-[#180946]/90 border-2 border-[#CCFF00]/75 rounded-xl p-4 flex items-start gap-3.5 shadow-lg">
                  <div className="p-2.5 rounded-lg bg-[#CCFF00]/20 text-[#CCFF00] shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#CCFF00]">
                      GRAND AWARD CEREMONY
                    </div>
                    <div className="font-display text-2xl sm:text-3xl font-black uppercase text-white mt-0.5">
                      9th January 2027
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      Award Ceremony at the MIG BizCon 2027 Conference
                    </div>
                  </div>
                </div>
              </div>

              {/* Bold & Centered Official Proclamation: Awards Nominations Closed */}
              <div className="bg-[#14073A] border-2 border-[#CCFF00] rounded-xl p-6 sm:p-8 shadow-xl text-center space-y-2">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#CCFF00]/15 border border-[#CCFF00]/50 text-[#CCFF00] mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="font-display text-3xl sm:text-4xl font-black uppercase tracking-wide text-[#CCFF00]">
                  AWARDS NOMINATIONS ARE NOW CLOSED
                </div>
                <p className="text-xs sm:text-sm font-mono font-bold uppercase tracking-wider text-slate-200">
                  Submissions closed on 25th December 2026
                </p>
              </div>
            </div>

            {/* Right 5 Columns: Ceremony & Status Card */}
            <div className="lg:col-span-5">
              <div className="bg-[#15083E]/95 border-2 border-[#00AEEF] rounded-2xl p-6 shadow-2xl space-y-5 text-center">
                <div className="border-b border-white/15 pb-4">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#00AEEF]">
                    MIG AWARDS 2027
                  </div>
                  <h2 className="font-display text-3xl font-black uppercase text-white mt-1">
                    NOMINATIONS CLOSED
                  </h2>
                </div>

                <div className="bg-[#1D0C52] border border-white/10 rounded-xl p-5 space-y-2">
                  <Award className="w-10 h-10 text-[#CCFF00] mx-auto" />
                  <div className="font-display text-xl font-extrabold uppercase text-white">
                    AWARDS CEREMONY
                  </div>
                  <div className="text-sm font-mono font-bold text-[#CCFF00]">
                    9th January 2027 · FLAME University, Pune
                  </div>
                </div>

                <div className="pt-3 border-t border-white/15 flex items-center justify-between text-xs text-slate-300">
                  <span>Queries:</span>
                  <a
                    href="mailto:register@migindia.org"
                    className="font-mono font-bold text-[#CCFF00] hover:underline"
                  >
                    register@migindia.org
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 6 AWARD CATEGORIES & ELIGIBILITY CRITERIA (CRISP WHITE + INDIGO)    */}
      {/* =================================================================== */}
      <section className="py-16 bg-white border-b border-slate-200/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC]">
                ELIGIBILITY &amp; TURNOVER BENCHMARKS
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#14073A] mt-1">
                AWARD CATEGORIES &gt;&gt;
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {MIG_AWARDS_2027_CATEGORIES.map((cat) => (
              <div
                key={cat.number}
                className="bizcon-white-card rounded-2xl p-6 flex flex-col justify-between border-t-4 border-t-[#14073A] hover:border-[#00AEEF] transition-all shadow-md"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#14073A] text-[#00AEEF] font-display text-2xl font-black">
                      {cat.number}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-[#00AEEF]/15 text-[#0088CC] font-mono text-xs font-extrabold uppercase">
                      {cat.tag}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#14073A] leading-tight">
                    {cat.title}
                  </h3>

                  <div className="space-y-2 pt-2 border-t border-slate-200/80">
                    <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
                      ELIGIBILITY CRITERIA
                    </div>
                    <ul className="space-y-2 text-xs sm:text-sm text-slate-700">
                      {cat.eligibility.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#0088CC] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-200">
                  <div className="bg-[#160840] text-white rounded-xl p-3.5 space-y-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#CCFF00]">
                      <TrendingUp className="w-3.5 h-3.5" /> REQUIREMENT / TURNOVER
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-white leading-snug">
                      {cat.turnoverHeadline}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* OFFICIAL ANNOUNCEMENT SECTION                                       */}
      {/* =================================================================== */}
      <section className="py-16 bizcon-indigo-section border-b border-[#00AEEF]/25 text-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-white/10 border border-white/15 text-xs font-mono font-bold uppercase tracking-widest text-[#CCFF00]">
              OFFICIAL ANNOUNCEMENT · MIG BIZCON 2027
            </div>

            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-white leading-none">
              MIG AWARDS <span className="text-[#00AEEF]">2027</span> — NOMINATIONS CLOSED
            </h2>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              Nominations for MIG Awards 2027 closed on{' '}
              <strong className="text-[#CCFF00]">25th December 2026</strong>.
              The awardees will be honoured on{' '}
              <strong className="text-white">9th January 2027</strong> during
              the MIG BizCon 2027 Conference at FLAME University, Pune.
            </p>

            {/* Contact Box for Queries */}
            <div className="bg-[#1B0A4C] border border-[#00AEEF]/40 rounded-2xl p-6 space-y-3">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#00AEEF]">
                FOR QUERIES, WRITE TO:
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <a
                  href="mailto:register@migindia.org"
                  className="inline-flex items-center gap-2.5 text-lg sm:text-xl font-mono font-extrabold text-[#CCFF00] hover:underline"
                >
                  <Mail className="w-5 h-5 text-[#00AEEF]" />
                  register@migindia.org
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onOpenRegistration}
                className="px-6 py-3.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white font-display font-extrabold text-xl uppercase tracking-wider rounded-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <Building2 className="w-4 h-4 text-[#00AEEF]" />
                <span>Register for BizCon 2027</span>
              </button>
            </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* FOOTER                                                              */}
      {/* =================================================================== */}
      <footer className="bg-[#0B0426] border-t border-white/10 py-8 text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <HorizontalBrandLockup
              size="sm"
              migLogoUrl={settings.mig_logo_url}
            />
            <FlameUniversityLogo size="sm" />
            <div className="border-l border-white/15 pl-4">
              <div className="text-white font-bold">
                {settings.organiser_name}
              </div>
              <div>
                © {new Date().getFullYear()} MIG AWARDS 2027 · MIG BIZCON 2027 ·
                Queries: register@migindia.org
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToConclave}
            className="text-[#00AEEF] hover:underline font-mono font-bold uppercase cursor-pointer"
          >
            &larr; Return to MIG BIZCON 2027 Home
          </button>
        </div>
      </footer>
    </div>
  );
};
