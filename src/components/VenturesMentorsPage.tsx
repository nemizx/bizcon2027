import React, { useEffect, useState } from 'react';
import { EventSettings, VmConfig } from '../types/bizcon';
import { VmApplicationForm } from './VmApplicationForm';
import { ArrowLeft, Calendar, Award, Users } from 'lucide-react';

interface VenturesMentorsPageProps {
  settings: EventSettings;
  onBackToConclave: () => void;
}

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

        {/* Header & Purpose */}
        <section className="bg-[#130738] border-2 border-[#00AEEF]/60 rounded-2xl p-6 sm:p-8 space-y-5 shadow-2xl">
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#00AEEF]">
              MIG BIZCON 2027 / INITIATIVE
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-black uppercase text-white mt-1">
              {vmConfig.title}
            </h1>
            <p className="text-base sm:text-lg text-slate-200 mt-1">
              {vmConfig.subtitle}
            </p>
          </div>

          <div className="bg-[#1B0A4E] border border-[#00AEEF]/35 rounded-xl p-4 sm:p-5 space-y-1.5">
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#CCFF00]">
              PURPOSE
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">
              {vmConfig.purpose}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-[#120636] border border-white/15 text-xs font-mono text-[#00AEEF]">
            <Calendar className="w-4 h-4" />
            <span>
              Final presentations: <strong className="text-white">{vmConfig.final_presentations_label}</strong>
            </span>
          </div>
        </section>

        {/* 1. About V&M */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-3">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            1. About V&amp;M
          </h2>
          <div className="space-y-3 text-sm text-slate-200 leading-relaxed">
            {vmConfig.about_paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
          </div>
        </section>

        {/* 2. The two V&M sections */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            2. The two V&amp;M sections
          </h2>
          <div className="overflow-x-auto border border-white/15 rounded-xl">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#1C0B50] text-[#CCFF00] font-mono uppercase">
                <tr>
                  <th className="py-3 px-4">Section</th>
                  <th className="py-3 px-4">Who Can Apply</th>
                  <th className="py-3 px-4">What They Will Present</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-slate-200">
                {vmConfig.sections.map((sec) => (
                  <tr key={sec.key} className="bg-[#120636]/70">
                    <td className="py-3.5 px-4 font-bold text-white whitespace-nowrap">
                      {sec.name}
                    </td>
                    <td className="py-3.5 px-4">{sec.who_can_apply}</td>
                    <td className="py-3.5 px-4">{sec.what_they_present}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. How the process will work */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF]">
            3. How the process will work
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vmConfig.process_steps.map((step, idx) => (
              <div
                key={idx}
                className="bg-[#120636] border border-white/10 rounded-xl p-4 space-y-1.5"
              >
                <div className="font-bold text-sm text-[#CCFF00]">{step.heading}</div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4. MIG jury for screening */}
        <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 sm:p-8 space-y-4">
          <h2 className="font-display text-3xl font-extrabold uppercase text-[#00AEEF] flex items-center gap-2">
            <Users className="w-6 h-6" /> 4. MIG jury for screening
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {vmConfig.jury_members.map((j, idx) => (
              <div
                key={idx}
                className="bg-[#120636] border border-[#00AEEF]/35 rounded-xl p-4"
              >
                <div className="font-display text-2xl font-extrabold uppercase text-white">
                  {j.name}
                </div>
                <div className="text-xs font-mono text-[#00AEEF]">{j.role}</div>
              </div>
            ))}
          </div>
          {vmConfig.jury_note && (
            <p className="text-xs text-slate-300">{vmConfig.jury_note}</p>
          )}
        </section>

        {/* Final presentation format & What participants get from V&M */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#00AEEF]">
              Final presentation format
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-200 list-disc list-inside">
              {vmConfig.presentation_format_points.map((pt, idx) => (
                <li key={idx}>{pt}</li>
              ))}
            </ul>
          </section>

          <section className="bg-[#130738] border border-white/15 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-extrabold uppercase text-[#CCFF00] flex items-center gap-2">
              <Award className="w-5 h-5" /> What participants get from V&amp;M
            </h2>
            <ul className="space-y-2 text-xs sm:text-sm text-slate-200 list-disc list-inside">
              {vmConfig.benefits.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
          </section>
        </div>

        {/* V&M Application Form */}
        <section id="vm-apply" className="space-y-4">
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white">
            APPLY FOR VENTURES &amp; MENTORS &gt;&gt;
          </h2>
          <VmApplicationForm vmConfig={vmConfig} />
        </section>
      </div>
    </div>
  );
};
