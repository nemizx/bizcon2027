import React, { useEffect, useState } from 'react';
import { EventSettings, VmConfig } from '../types/bizcon';
import { VmApplicationForm } from './VmApplicationForm';
import { ArrowLeft, Calendar, Award } from 'lucide-react';

interface VenturesMentorsPageProps {
  settings: EventSettings;
  onBackToConclave: () => void;
}

const ASK_OPTIONS = [
  {
    title: 'Customers',
    description: 'Seek a buyer willing to test your product.',
  },
  {
    title: 'Capital',
    description: 'Explain how much you need and what it will fund.',
  },
  {
    title: 'Collaboration',
    description: 'Find a partner to build a prototype or run a pilot.',
  },
  {
    title: 'Business opportunities',
    description: 'Seek a distributor, supplier or first commercial order.',
  },
];

const APPLICATION_TO_PITCH_STEPS = [
  {
    step: '01',
    title: 'Apply',
    description: 'Share the problem, your solution, a deck link and one specific ask.',
  },
  {
    step: '02',
    title: 'Prepare',
    description: 'Shortlisted founders meet online and get help refining their pitch.',
  },
  {
    step: '03',
    title: 'Pitch',
    description: 'Present in Pune and discuss next steps with potential partners.',
  },
];

export const VenturesMentorsPage: React.FC<VenturesMentorsPageProps> = ({
  onBackToConclave,
}) => {
  const [vmConfig, setVmConfig] = useState<VmConfig | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch('/api/public/vm-config')
      .then((r) => r.json())
      .then((d) => {
        if (d.config) setVmConfig(d.config);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !vmConfig) {
    return (
      <div className="min-h-screen bizcon-scanlines text-white flex items-center justify-center p-6">
        <div className="text-xs font-mono uppercase tracking-widest text-[#00AEEF]">
          LOADING VENTURES &amp; MENTORS...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bizcon-scanlines text-white py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-10">
        <div>
          <button
            type="button"
            onClick={onBackToConclave}
            className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#00AEEF] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to MIG BIZCON 2027
          </button>
        </div>

        {/* Header & Beyond Funding */}
        <section className="bg-[#130738] border-2 border-[#00AEEF]/60 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#CCFF00]">
              STARTUP PITCH SESSION
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-black uppercase text-white mt-1">
              {vmConfig.title}
            </h1>
            <div className="inline-flex items-center gap-2 mt-3 px-3.5 py-2 rounded bg-[#120636] border border-white/15 text-xs font-mono text-[#00AEEF]">
              <Calendar className="w-4 h-4" />
              <span className="font-bold text-white">9 JANUARY 2027 / FLAME UNIVERSITY, PUNE</span>
            </div>
          </div>

          <div className="bg-[#1B0A4E] border border-[#00AEEF]/35 rounded-xl p-4 sm:p-5 space-y-2">
            <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#CCFF00]">
              Beyond Funding
            </div>
            <p className="text-sm sm:text-base font-bold text-white">
              Access to Customers, Capital, Collaboration and Business Opportunities.
            </p>
            <div className="text-xs sm:text-sm font-bold text-[#00AEEF] pt-1">
              Who could help you take the next step?
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">
              Pitch your idea to the MIG business community. Tell us what you need, whether it&apos;s a first buyer, a pilot partner or an investor.
            </p>
            <div className="pt-2 text-xs font-mono text-[#00AEEF]">
              register@migindia.org / +91 84989 80000
            </div>
          </div>
        </section>

        {/* What will you ask for? */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            What will you ask for?
          </h2>
          <div className="divide-y divide-white/10 border border-white/15 rounded-xl overflow-hidden">
            {ASK_OPTIONS.map((item) => (
              <div
                key={item.title}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 px-4 py-3.5 bg-[#120636]/70"
              >
                <div className="sm:col-span-4 font-bold text-sm text-white">
                  {item.title}
                </div>
                <div className="sm:col-span-8 text-xs sm:text-sm text-slate-200">
                  {item.description}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Who can apply? */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-3">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            Who can apply?
          </h2>
          <p className="text-sm text-slate-200 leading-relaxed">
            From early ideas to growing businesses, ventures with at least one Maheshwari founder or co-founder are welcome to apply.
          </p>
        </section>

        {/* From application to pitch */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            From application to pitch
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {APPLICATION_TO_PITCH_STEPS.map((s) => (
              <div
                key={s.step}
                className="bg-[#120636] border border-white/10 rounded-xl p-4 space-y-1.5"
              >
                <div className="font-mono font-bold text-sm text-[#CCFF00]">
                  {s.step} <span className="text-white ml-1">{s.title}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {s.description}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-[#CCFF00] text-[#0B0426] rounded-xl px-5 py-3.5 font-bold text-sm flex items-center gap-2.5">
            <Award className="w-5 h-5 shrink-0" />
            <span>The three best business ideas will be recognised and rewarded.</span>
          </div>

          <p className="text-xs text-slate-300">
            Participation does not guarantee funding, introductions or orders.
          </p>
        </section>

        {/* V&M Application Form */}
        <section id="vm-apply" className="space-y-4">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white">
            REGISTER YOUR VENTURE &gt;&gt;
          </h2>
          <VmApplicationForm vmConfig={vmConfig} />
        </section>
      </div>
    </div>
  );
};
