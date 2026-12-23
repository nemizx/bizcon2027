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
        question: 'Venture name, city, sector and website',
        answer: [ventureName, city, sector, websiteOrLinkedin].filter(Boolean).join(' · '),
      },
      {
        question: 'Maheshwari founder aged 35 or younger on 9 January 2027 (Name & Age)',
        answer: maheshwariUnder35.trim(),
      },
      {
        question: 'Team members, roles and relevant experience',
        answer: teamDetails.trim(),
      },
      {
        question: 'Target customer and problem solved',
        answer: targetCustomerProblem.trim(),
      },
      {
        question: 'How the solution works and competitive edge',
        answer: solutionAndEdge.trim(),
      },
      {
        question: 'Progress or next milestone and target date',
        answer: progressMilestone.trim(),
      },
      {
        question: 'Current stage',
        answer: currentStage.trim(),
      },
      {
        question: 'Stage details (figures, dates and results)',
        answer: stageDescription.trim(),
      },
      {
        question: 'Monthly revenue and growth',
        answer: revenueSummary || 'N/A',
      },
      {
        question: 'Main request (person or organisation to meet)',
        answer: mainRequest.trim(),
      },
      {
        question: 'Pilot scope/timing or funding amount/use',
        answer: pilotOrFundingDetails.trim() || 'Skipped',
      },
      {
        question: 'Pitch deck / video link',
        answer: mediaLink.trim(),
      },
      {
        question: 'Founder available to pitch in person on 9 January 2027',
        answer: pitchInPerson.trim(),
      },
      {
        question: 'Consent to share application with selection panel',
        answer: consentSharePanel.trim(),
      },
      {
        question: '13. Previous funding raised',
        answer: q13Funding.trim() || 'None',
      },
      {
        question: '14. Direct and indirect competitors',
        answer: q14Competitors.trim() || 'None',
      },
      {
        question: '15. Other ventures founded or incubated',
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
              Mobile number *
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
                className="w-full bg-transparent px-3 py-2.5 text-white font-mono focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-bold text-white mb-1">
              Venture name *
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
              Website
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
              Maheshwari founder aged 35 or younger on 9 January 2027 (Name &amp; Age) *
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
              Team members, roles and relevant experience *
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
              Target customer and problem solved *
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
              How your solution works and why customers choose it *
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
              Progress shown (or next milestone and target date) *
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
            Current stage *
          </label>
          <select
            required
            value={currentStage}
            onChange={(e) => setCurrentStage(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
          >
            <option value="">Select</option>
            <option value="Idea">Idea</option>
            <option value="Prototype">Prototype</option>
            <option value="Pilot">Pilot</option>
            <option value="Revenue">Revenue</option>
            <option value="Scaling">Scaling</option>
          </select>
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Stage details (figures, dates and results) *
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
          <div className="grid grid-cols-3 gap-2 font-mono text-[11px] font-bold text-[#00AEEF]">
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
            Main request (person or organisation to meet) *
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
            Pilot scope/timing or funding amount/use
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
            Pitch deck / video link *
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
              Can a founder pitch in person on 9 January 2027? *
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
              May MIG contact you and share with the selection panel? *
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
          <label className="block font-bold text-white mb-1">
            Has this venture raised funding before? *
          </label>
          <textarea
            required
            rows={2}
            value={q13Funding}
            onChange={(e) => setQ13Funding(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Direct and indirect competitors *
          </label>
          <textarea
            required
            rows={2}
            value={q14Competitors}
            onChange={(e) => setQ14Competitors(e.target.value)}
            className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2 text-white"
          />
        </div>

        <div>
          <label className="block font-bold text-white mb-1">
            Other ventures founded or incubated *
          </label>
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
            <span>Attach Supporting File</span>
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
            {submitting ? 'SUBMITTING...' : 'REGISTER YOUR VENTURE >>'}
          </button>
        </div>
      </div>
    </form>
  );
};
