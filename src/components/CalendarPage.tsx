import React, { useMemo, useState } from 'react';
import { EventSettings, ProgramSession } from '../types/bizcon';
import {
  FlameUniversityLogo,
  HorizontalBrandLockup,
} from './BrandGraphics';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  ExternalLink,
  Mail,
  MapPin,
} from 'lucide-react';

interface CalendarPageProps {
  settings: EventSettings;
  sessions: ProgramSession[];
  onBackToConclave: () => void;
  onNavigateToPasses: () => void;
  onNavigateToAwards: () => void;
  onOpenRegistration: () => void;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  settings,
  sessions,
  onBackToConclave,
  onNavigateToPasses,
  onNavigateToAwards,
  onOpenRegistration,
}) => {
  const [activeDay, setActiveDay] = useState<1 | 2>(1);

  const groupedSlotsByDay = useMemo(() => {
    const result: Record<1 | 2, { slotGroup: string; items: ProgramSession[] }[]> = {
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
      const map = new Map<string, ProgramSession[]>();
      daySessions.forEach((s) => {
        const list = map.get(s.slot_id) || [];
        list.push(s);
        map.set(s.slot_id, list);
      });
      result[day] = Array.from(map.entries()).map(([slotGroup, items]) => ({
        slotGroup,
        items,
      }));
    });
    return result;
  }, [sessions]);

  return (
    <div className="min-h-screen bg-[#110533] text-white">
      {/* Header & Basic Event Details */}
      <section className="bizcon-scanlines border-b border-[#00AEEF]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/15">
            <button
              type="button"
              onClick={onBackToConclave}
              className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00AEEF] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back to MIG BIZCON 2027 Home
            </button>

            <div className="flex flex-wrap items-center gap-4 text-xs font-mono font-bold uppercase">
              <a
                href="/#stay-options"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateToPasses();
                }}
                className="text-slate-200 hover:text-[#00AEEF] transition-colors"
              >
                Stay Options
              </a>
              <a
                href="/awards"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateToAwards();
                }}
                className="inline-flex items-center gap-1 text-[#CCFF00] hover:text-[#00AEEF] transition-colors"
              >
                <Award className="w-3.5 h-3.5" /> MIG Awards 2027
              </a>
              <button
                type="button"
                onClick={onOpenRegistration}
                className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-black text-base uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Register Now &gt;&gt;
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-5">
                <HorizontalBrandLockup
                  size="md"
                  migLogoUrl={settings.mig_logo_url}
                />
              </div>

              <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#00AEEF]">
                OFFICIAL EVENT CALENDAR &amp; PROGRAM SCHEDULE
              </div>

              <h1 className="font-display text-4xl sm:text-6xl font-black uppercase tracking-tight text-white leading-none">
                {settings.calendar_title || '48-HOUR HIGH-IMPACT PROGRAM'} &gt;&gt;
              </h1>

              <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                Explore the full two-day schedule of keynotes, parallel knowledge
                tracks, workshops, Ventures &amp; Mentors Pitch Finale, and the
                MIG Awards 2027 Ceremony at FLAME University, Pune.
              </p>
            </div>

            {/* Basic Event Details Card */}
            <div className="lg:col-span-4 bg-[#180946]/95 border border-[#00AEEF]/40 rounded-2xl p-6 space-y-4 shadow-xl">
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#CCFF00]">
                BASIC EVENT DETAILS
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">08–09 January 2027</div>
                    <div className="text-xs text-slate-300">
                      Friday &amp; Saturday · Two Full Days
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">
                      {settings.venue_name}
                    </div>
                    <div className="text-xs text-slate-300">
                      {settings.venue_address}
                    </div>
                    {settings.venue_map_url && (
                      <a
                        href={settings.venue_map_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#00AEEF] hover:underline mt-1"
                      >
                        Open Venue Map <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">Organiser Queries</div>
                    <a
                      href={`mailto:${settings.contact?.email || 'register@migindia.org'}`}
                      className="text-xs font-mono text-[#CCFF00] hover:underline"
                    >
                      {settings.contact?.email || 'register@migindia.org'}
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Schedule */}
      <section className="py-14 bizcon-indigo-section border-b border-[#00AEEF]/25">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveDay(1)}
                className={`px-5 py-2.5 rounded-lg font-display text-xl font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                  activeDay === 1
                    ? 'bg-[#00AEEF] text-[#0B0426] shadow-md'
                    : 'bg-[#1D0B54] text-slate-200 border border-white/15 hover:border-[#00AEEF]'
                }`}
              >
                DAY 1 · FRI 08 JAN
              </button>
              <button
                type="button"
                onClick={() => setActiveDay(2)}
                className={`px-5 py-2.5 rounded-lg font-display text-xl font-extrabold uppercase tracking-wider transition-colors cursor-pointer ${
                  activeDay === 2
                    ? 'bg-[#00AEEF] text-[#0B0426] shadow-md'
                    : 'bg-[#1D0B54] text-slate-200 border border-white/15 hover:border-[#00AEEF]'
                }`}
              >
                DAY 2 · SAT 09 JAN
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/#stay-options"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateToPasses();
                }}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-display font-bold text-base uppercase tracking-wider rounded-sm inline-flex items-center gap-1.5"
              >
                View Stay Options <ArrowRight className="w-4 h-4 text-[#00AEEF]" />
              </a>
              <button
                type="button"
                onClick={onOpenRegistration}
                className="px-5 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] font-display font-black text-base uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Book Your Seat &gt;&gt;
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {groupedSlotsByDay[activeDay].map((slot) => {
              const isConcurrent = slot.items.length > 1;
              const firstItem = slot.items[0];

              return (
                <div
                  key={slot.slotGroup}
                  className="rounded-2xl border border-[#00AEEF]/30 bg-[#1B0A4C]/85 p-4 sm:p-5 shadow-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-[#0B0426] bg-[#00AEEF] px-2.5 py-0.5 rounded tabular-nums">
                        {firstItem.time_label}
                      </span>
                      <span className="text-xs font-mono font-bold uppercase text-[#CCFF00]">
                        {isConcurrent
                          ? `${slot.items.length} PARALLEL TRACKS`
                          : firstItem.session_type}
                      </span>
                    </div>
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
                    {slot.items.map((sess) => (
                      <div
                        key={sess.id}
                        className={`rounded-xl p-4 flex flex-col justify-between ${
                          isConcurrent
                            ? 'bg-[#130638]/90 border border-white/15'
                            : 'bg-transparent p-1'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase">
                            <span className="font-bold truncate text-[#00AEEF]">
                              {sess.track_name}
                            </span>
                            <span className="shrink-0 text-slate-300">
                              {sess.venue_room}
                            </span>
                          </div>

                          <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase leading-tight text-white">
                            {sess.title}
                          </h3>

                          {sess.speaker && (
                            <div className="text-xs font-bold text-[#CCFF00]">
                              {sess.speaker}
                            </div>
                          )}

                          {sess.description && (
                            <p className="text-xs leading-relaxed text-slate-300">
                              {sess.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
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

          <div className="flex flex-wrap items-center gap-4 font-mono font-bold uppercase">
            <a
              href="/awards"
              onClick={(e) => {
                e.preventDefault();
                onNavigateToAwards();
              }}
              className="text-[#CCFF00] hover:underline"
            >
              MIG Awards 2027
            </a>
            <button
              type="button"
              onClick={onBackToConclave}
              className="text-[#00AEEF] hover:underline cursor-pointer"
            >
              &larr; Return to Home
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
