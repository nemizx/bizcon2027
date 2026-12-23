import React, { useEffect, useState } from 'react';
import { VmConfig } from '../types/bizcon';
import { notifyHelpWidgetError } from './HelpMeWidget';
import { CheckCircle2, FileText, Upload, AlertCircle } from 'lucide-react';

interface VmApplicationFormProps {
  vmConfig: VmConfig;
  prefill?: {
    full_name?: string;
    phone?: string;
    email?: string;
    city?: string;
    venture_name?: string;
    current_role?: string;
    registration_id?: string;
  };
}

interface MonthlyRevenueRow {
  monthYear: string;
  revenueInr: string;
  growthPct: string;
}

export const VmApplicationForm: React.FC<VmApplicationFormProps> = ({
  prefill,
}) => {
  // Section 01: Your Team and Business
  const [fullName, setFullName] = useState<string>(prefill?.full_name || '');
  const [email, setEmail] = useState<string>(prefill?.email || '');
  const [phone, setPhone] = useState<string>(() => {
    const d = String(prefill?.phone || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  });
  const [ventureName, setVentureName] = useState<string>(prefill?.venture_name || '');
  const [city, setCity] = useState<string>(prefill?.city || '');
  const [sector, setSector] = useState<string>('');
  const [websiteOrLinkedin, setWebsiteOrLinkedin] = useState<string>('');
  const [maheshwariUnder35, setMaheshwariUnder35] = useState<string>('');
  const [teamDetails, setTeamDetails] = useState<string>('');
  const [targetCustomerProblem, setTargetCustomerProblem] = useState<string>('');
  const [solutionAndEdge, setSolutionAndEdge] = useState<string>('');
  const [progressMilestone, setProgressMilestone] = useState<string>('');

  // Section 02: Current Stage and Progress
  const [currentStage, setCurrentStage] = useState<string>('');
  const [stageDescription, setStageDescription] = useState<string>('');
  const [revenueRows, setRevenueRows] = useState<MonthlyRevenueRow[]>([
    { monthYear: '', revenueInr: '', growthPct: '' },
    { monthYear: '', revenueInr: '', growthPct: '' },
    { monthYear: '', revenueInr: '', growthPct: '' },
  ]);

  // Section 03: Your Ask and Pitch Details
  const [mainRequest, setMainRequest] = useState<string>('');
  const [pilotOrFundingDetails, setPilotOrFundingDetails] = useState<string>('');
  const [mediaLink, setMediaLink] = useState<string>('');
  const [pitchInPerson, setPitchInPerson] = useState<string>('');
  const [consentSharePanel, setConsentSharePanel] = useState<string>('');

  // Section 04: Business Background (Q13–Q15)
  const [q13Funding, setQ13Funding] = useState<string>('');
  const [q14Competitors, setQ14Competitors] = useState<string>('');
  const [q15OtherVentures, setQ15OtherVentures] = useState<string>('');

  const [attachmentName, setAttachmentName] = useState<string>('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [confirmation, setConfirmation] = useState<{
    applicationRef: string;
    sectionLabel: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (error) notifyHelpWidgetError(error);
  }, [error]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setError('Supporting file/video must be 20 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentName(file.name);
      setAttachmentDataUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    const revenueSummary = revenueRows
      .filter((r) => r.monthYear.trim() || r.revenueInr.trim() || r.growthPct.trim())
      .map(
        (r) =>
          `${r.monthYear || 'N/A'} | INR ${r.revenueInr || 'N/A'} | ${r.growthPct || 'N/A'}`
      )
      .join('; ');

    const answersPayload = [
      {
        question: 'Venture name or working title, city, sector and website (if any)',
        answer: [ventureName, city, sector, websiteOrLinkedin].filter(Boolean).join(' · '),
      },
      {
        question: 'Is a Maheshwari founder aged 35 or younger on 9 January 2027? Give name and age.',
        answer: maheshwariUnder35.trim(),
      },
      {
        question: 'Who is on the team? Include roles and relevant experience.',
        answer: teamDetails.trim(),
      },
      {
        question: 'Who is your target customer and what problem do you solve for them?',
        answer: targetCustomerProblem.trim(),
      },
      {
        question: 'How does your solution work? Why would customers choose it over alternatives?',
        answer: solutionAndEdge.trim(),
      },
      {
        question: 'What progress can you show? If pre-launch, give your next milestone and target date.',
        answer: progressMilestone.trim(),
      },
      {
        question: 'Name your current stage (idea, prototype, pilot, revenue or scaling).',
        answer: currentStage.trim(),
      },
      {
        question: 'Describe your stage, including relevant figures, dates and results.',
        answer: stageDescription.trim(),
      },
      {
        question: 'Monthly revenue and growth (last three completed months)',
        answer: revenueSummary || 'N/A',
      },
      {
        question: 'What is your main request? Describe the person or organisation you want to meet.',
        answer: mainRequest.trim(),
      },
      {
        question: 'For a pilot, describe scope and timing. For funding, state the amount and use. If neither, skip.',
        answer: pilotOrFundingDetails.trim() || 'Skipped',
      },
      {
        question: 'Share a pitch deck link and an optional one-minute video link. Enable reviewer access.',
        answer: mediaLink.trim(),
      },
      {
        question: 'Can a founder pitch in person at FLAME University, Pune, on 9 January 2027? (Yes / No)',
        answer: pitchInPerson.trim(),
      },
      {
        question: 'May MIG contact you and share this application with the selection panel? (Yes / No)',
        answer: consentSharePanel.trim(),
      },
      {
        question: '13. Has this venture raised funding before?',
        answer: q13Funding.trim() || 'None',
      },
      {
        question: '14. Who are your direct and indirect competitors?',
        answer: q14Competitors.trim() || 'None',
      },
      {
        question: '15. Have you founded or helped incubate any other ventures?',
        answer: q15OtherVentures.trim() || 'None',
      },
    ];

    try {
      const res = await fetch('/api/public/vm-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section_key: 'NEW_IDEA',
          full_name: fullName.trim(),
          phone,
          email: email.trim(),
          city: city.trim(),
          venture_name: ventureName.trim(),
          website_or_linkedin: websiteOrLinkedin.trim(),
          current_role: prefill?.current_role || 'Founder',
          media_link: mediaLink.trim(),
          attachment_name: attachmentName,
          attachment_data_url: attachmentDataUrl,
          registration_id: prefill?.registration_id || '',
          answers: answersPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to submit application.');
      } else {
        setConfirmation({
          applicationRef: data.applicationRef,
          sectionLabel: data.sectionLabel,
          message: data.message,
        });
      }
    } catch {
      setError('Network error while submitting application.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <div className="bg-[#160840] border-2 border-[#22C55E] rounded-xl p-6 sm:p-8 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 text-[#22C55E] mx-auto" />
        <div className="text-xs font-mono uppercase text-[#22C55E]">
          APPLICATION REFERENCE: {confirmation.applicationRef}
        </div>
        <h3 className="font-display text-3xl font-extrabold uppercase text-white">
          APPLICATION SUBMITTED
        </h3>
        <p className="text-sm text-slate-200 max-w-xl mx-auto">
          {confirmation.message}
        </p>
        <button
          type="button"
          onClick={() => {
            setConfirmation(null);
            setAttachmentName('');
            setAttachmentDataUrl('');
          }}
          className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-sm uppercase tracking-wider rounded cursor-pointer"
        >
          Submit Another Application
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-3 rounded text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-[#E11D74] shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 01 YOUR TEAM AND BUSINESS */}
      <div className="bg-[#160840] border border-white/15 rounded-xl p-5 space-y-4">
        <div className="text-xs font-mono uppercase text-[#CCFF00] font-bold">
          01 YOUR TEAM AND BUSINESS
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-white mb-1">
              Founder name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Email address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Mobile number with country code *
            </label>
            <div className="flex items-stretch bg-[#120636] border border-white/20 rounded overflow-hidden">
              <span className="px-2.5 py-2.5 bg-[#190A47] border-r border-white/20 text-[#00AEEF] font-mono font-bold select-none flex items-center">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phone}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, '');
                  const clean =
                    d.length > 10 && d.startsWith('91')
                      ? d.slice(2, 12)
                      : d.length > 10 && d.startsWith('0')
                        ? d.slice(1, 11)
                        : d.slice(0, 10);
                  setPhone(clean);
                }}
                placeholder="9822012345"
                className="w-full bg-transparent px-3 py-2.5 text-white font-mono focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-bold text-white mb-1">
              Venture name or working title *
            </label>
            <input
              type="text"
              required
              value={ventureName}
              onChange={(e) => setVentureName(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              City *
            </label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Sector *
            </label>
            <input
              type="text"
              required
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Website (if any)
            </label>
            <input
              type="text"
              value={websiteOrLinkedin}
              onChange={(e) => setWebsiteOrLinkedin(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-white mb-1">
              Is a Maheshwari founder aged 35 or younger on 9 January 2027? Give name and age. *
            </label>
            <input
              type="text"
              required
              value={maheshwariUnder35}
              onChange={(e) => setMaheshwariUnder35(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Who is on the team? Include roles and relevant experience. *
            </label>
            <textarea
              required
              rows={2}
              value={teamDetails}
              onChange={(e) => setTeamDetails(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              Who is your target customer and what problem do you solve for them? *
            </label>
            <textarea
              required
              rows={2}
              value={targetCustomerProblem}
              onChange={(e) => setTargetCustomerProblem(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              How does your solution work? Why would customers choose it over alternatives? *
            </label>
            <textarea
              required
              rows={2}
              value={solutionAndEdge}
              onChange={(e) => setSolutionAndEdge(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              What progress can you show? If pre-launch, give your next milestone and target date. *
            </label>
            <textarea
              required
              rows={2}
              value={progressMilestone}
              onChange={(e) => setProgressMilestone(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
            />
          </div>
        </div>
      </div>

      {/* 02 CURRENT STAGE AND PROGRESS */}
      <div className="bg-[#160840] border border-white/15 rounded-xl p-5 space-y-4 text-xs">
        <div className="text-xs font-mono uppercase text-[#CCFF00] font-bold">
          02 CURRENT STAGE AND PROGRESS
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Name your current stage (idea, prototype, pilot, revenue or scaling). *
          </label>
          <select
            required
            value={currentStage}
            onChange={(e) => setCurrentStage(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
          >
            <option value="">Select stage</option>
            <option value="Idea">Idea</option>
            <option value="Prototype">Prototype</option>
            <option value="Pilot">Pilot</option>
            <option value="Revenue">Revenue</option>
            <option value="Scaling">Scaling</option>
          </select>
        </div>

        <div className="bg-[#120636] border border-white/10 rounded-lg p-3.5 space-y-1.5">
          <div className="font-bold text-[#CCFF00]">
            Describe your progress using the prompt that best fits your stage.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 text-slate-200">
            <span className="sm:col-span-2 font-bold text-[#00AEEF]">Idea</span>
            <span className="sm:col-span-10">What have you learned from potential customers? What will you test next?</span>
            <span className="sm:col-span-2 font-bold text-[#00AEEF]">Prototype</span>
            <span className="sm:col-span-10">What works today? Who has tested it and what feedback have you received?</span>
            <span className="sm:col-span-2 font-bold text-[#00AEEF]">Pilot</span>
            <span className="sm:col-span-10">How many pilots are paid or unpaid? What results have you measured?</span>
            <span className="sm:col-span-2 font-bold text-[#00AEEF]">Revenue</span>
            <span className="sm:col-span-10">How many paying customers do you have? What drives repeat sales?</span>
            <span className="sm:col-span-2 font-bold text-[#00AEEF]">Scaling</span>
            <span className="sm:col-span-10">Which markets or channels are growing? What limits further expansion?</span>
          </div>
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Describe your stage, including relevant figures, dates and results. *
          </label>
          <textarea
            required
            rows={3}
            value={stageDescription}
            onChange={(e) => setStageDescription(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div className="space-y-2">
          <div className="font-bold text-white">Monthly revenue and growth</div>
          <p className="text-slate-300">
            If you have started earning revenue, enter sales for the last three completed months. Use INR and show growth against the previous month. Enter N/A if no comparison is possible.
          </p>
          <div className="grid grid-cols-3 gap-2 font-mono text-[11px] font-bold text-[#00AEEF] pt-1">
            <div>Month and year</div>
            <div>Monthly revenue (INR)</div>
            <div>Month-on-month growth (%)</div>
          </div>
          {revenueRows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={row.monthYear}
                onChange={(e) =>
                  setRevenueRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, monthYear: e.target.value } : r))
                  )
                }
                className="w-full bg-[#120636] border border-white/20 rounded px-2.5 py-2 text-white"
              />
              <input
                type="text"
                value={row.revenueInr}
                onChange={(e) =>
                  setRevenueRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, revenueInr: e.target.value } : r))
                  )
                }
                className="w-full bg-[#120636] border border-white/20 rounded px-2.5 py-2 text-white"
              />
              <input
                type="text"
                value={row.growthPct}
                onChange={(e) =>
                  setRevenueRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, growthPct: e.target.value } : r))
                  )
                }
                className="w-full bg-[#120636] border border-white/20 rounded px-2.5 py-2 text-white"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 03 YOUR ASK AND PITCH DETAILS */}
      <div className="bg-[#160840] border border-white/15 rounded-xl p-5 space-y-4 text-xs">
        <div className="text-xs font-mono uppercase text-[#CCFF00] font-bold">
          03 YOUR ASK AND PITCH DETAILS
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            What is your main request? Describe the person or organisation you want to meet. *
          </label>
          <textarea
            required
            rows={2}
            value={mainRequest}
            onChange={(e) => setMainRequest(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            For a pilot, describe scope and timing. For funding, state the amount and use. If neither, skip.
          </label>
          <textarea
            rows={2}
            value={pilotOrFundingDetails}
            onChange={(e) => setPilotOrFundingDetails(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Share a pitch deck link and an optional one-minute video link. Enable reviewer access. *
          </label>
          <input
            type="text"
            required
            value={mediaLink}
            onChange={(e) => setMediaLink(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-bold text-white mb-1">
              Can a founder pitch in person at FLAME University, Pune, on 9 January 2027? (Yes / No) *
            </label>
            <select
              required
              value={pitchInPerson}
              onChange={(e) => setPitchInPerson(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            >
              <option value="">Select</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>

          <div>
            <label className="block font-bold text-white mb-1">
              May MIG contact you and share this application with the selection panel? (Yes / No) *
            </label>
            <select
              required
              value={consentSharePanel}
              onChange={(e) => setConsentSharePanel(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            >
              <option value="">Select</option>
              <option value="Yes">Yes</option>
              <option value="No">No</option>
            </select>
          </div>
        </div>
      </div>

      {/* 04 BUSINESS BACKGROUND */}
      <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-xl p-5 space-y-4 text-xs">
        <div className="text-xs font-mono uppercase text-[#CCFF00] font-bold">
          04 BUSINESS BACKGROUND
        </div>

        <div>
          <label className="block font-bold text-[#CCFF00] mb-0.5">
            13 Has this venture raised funding before? *
          </label>
          <p className="text-slate-300 mb-1.5">
            Include the amount, year, source and type of funding for each round. If no, write &ldquo;None&rdquo;.
          </p>
          <textarea
            required
            rows={2}
            value={q13Funding}
            onChange={(e) => setQ13Funding(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-[#CCFF00] mb-0.5">
            14 Who are your direct and indirect competitors? *
          </label>
          <p className="text-slate-300 mb-1.5">
            Name them and explain how your solution differs from theirs.
          </p>
          <textarea
            required
            rows={2}
            value={q14Competitors}
            onChange={(e) => setQ14Competitors(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-[#CCFF00] mb-0.5">
            15 Have you founded or helped incubate any other ventures? *
          </label>
          <p className="text-slate-300 mb-1.5">
            Include past and current ventures, your role and the status of each. If no, write &ldquo;None&rdquo;.
          </p>
          <textarea
            required
            rows={2}
            value={q15OtherVentures}
            onChange={(e) => setQ15OtherVentures(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div className="pt-1 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D0D52] border border-[#00AEEF]/40 text-[#00AEEF] font-bold rounded cursor-pointer hover:bg-[#27126b]">
            <Upload className="w-4 h-4" />
            <span>Attach Supporting Document / Short Video (Max 20 MB)</span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.mp4,.mov,.webm,video/*,application/pdf"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {attachmentName && (
            <span className="inline-flex items-center gap-1.5 text-[#CCFF00] font-mono">
              <FileText className="w-3.5 h-3.5" /> {attachmentName}
            </span>
          )}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-8 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded transition-colors cursor-pointer"
          >
            {submitting ? 'SUBMITTING APPLICATION...' : 'REGISTER YOUR VENTURE >>'}
          </button>
        </div>
      </div>
    </form>
  );
};
