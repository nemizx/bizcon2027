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

export const VmApplicationForm: React.FC<VmApplicationFormProps> = ({
  vmConfig,
  prefill,
}) => {
  const [sectionKey, setSectionKey] = useState<'SCALE_UP' | 'NEW_IDEA' | ''>('');
  const [fullName, setFullName] = useState<string>(prefill?.full_name || '');
  const [phone, setPhone] = useState<string>(() => {
    const d = String(prefill?.phone || '').replace(/\D/g, '');
    return d.length >= 10 ? d.slice(-10) : d;
  });
  const [email, setEmail] = useState<string>(prefill?.email || '');
  const [city, setCity] = useState<string>(prefill?.city || '');
  const [ventureName, setVentureName] = useState<string>(prefill?.venture_name || '');
  const [websiteOrLinkedin, setWebsiteOrLinkedin] = useState<string>('');
  const [currentRole, setCurrentRole] = useState<string>(prefill?.current_role || '');
  const [mediaLink, setMediaLink] = useState<string>('');
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string>('');
  const [answers, setAnswers] = useState<string[]>(Array(10).fill(''));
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

  const activeQuestions =
    sectionKey === 'SCALE_UP'
      ? vmConfig.scale_up_questions
      : sectionKey === 'NEW_IDEA'
      ? vmConfig.new_idea_questions
      : [];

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
    if (!sectionKey) {
      setError('Please select either Next Gen Scale-up Plan or New Business Idea.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/public/vm-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section_key: sectionKey,
          full_name: fullName.trim(),
          phone,
          email: email.trim(),
          city: city.trim(),
          venture_name: ventureName.trim(),
          website_or_linkedin: websiteOrLinkedin.trim(),
          current_role: currentRole.trim(),
          media_link: mediaLink.trim(),
          attachment_name: attachmentName,
          attachment_data_url: attachmentDataUrl,
          registration_id: prefill?.registration_id || '',
          answers: activeQuestions.map((q, idx) => ({
            question: q,
            answer: answers[idx] || '',
          })),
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
            setSectionKey('');
            setAnswers(Array(10).fill(''));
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

      {/* Section Selection */}
      <div className="bg-[#160840] border border-[#00AEEF]/40 rounded-xl p-5 space-y-3">
        <div className="text-xs font-mono uppercase text-[#00AEEF] font-bold">
          Select V&amp;M Section *
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              key: 'SCALE_UP' as const,
              title: 'Next Gen Scale-up Plan',
              desc: vmConfig.sections[0]?.who_can_apply || '',
            },
            {
              key: 'NEW_IDEA' as const,
              title: 'New Business Idea',
              desc: vmConfig.sections[1]?.who_can_apply || '',
            },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                const len =
                  opt.key === 'SCALE_UP'
                    ? vmConfig.scale_up_questions.length
                    : vmConfig.new_idea_questions.length;
                setSectionKey(opt.key);
                setAnswers(Array(len).fill(''));
                setError('');
              }}
              className={`text-left p-4 rounded-lg border-2 transition-colors cursor-pointer ${
                sectionKey === opt.key
                  ? 'bg-[#1F0E59] border-[#CCFF00] text-white'
                  : 'bg-[#120636] border-white/15 text-slate-300 hover:border-[#00AEEF]'
              }`}
            >
              <div className="font-display text-xl font-extrabold uppercase text-white">
                {opt.title}
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Common Applicant Details */}
      <div className="bg-[#160840] border border-white/15 rounded-xl p-5 space-y-4">
        <div className="text-xs font-mono uppercase text-[#00AEEF] font-bold">
          Applicant Details
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Applicant&apos;s Full Name *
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
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Mobile Number *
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

          <div>
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Email Address *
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
            <label className="block font-bold uppercase text-slate-300 mb-1">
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
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Name of the Family Business or Proposed Venture *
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
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Applicant&apos;s Current Role / Occupation *
            </label>
            <input
              type="text"
              required
              value={currentRole}
              onChange={(e) => setCurrentRole(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Website or LinkedIn Profile (Optional)
            </label>
            <input
              type="text"
              value={websiteOrLinkedin}
              onChange={(e) => setWebsiteOrLinkedin(e.target.value)}
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>

          <div>
            <label className="block font-bold uppercase text-slate-300 mb-1">
              Supporting Document / Short Video Link (Optional)
            </label>
            <input
              type="text"
              value={mediaLink}
              onChange={(e) => setMediaLink(e.target.value)}
              placeholder="URL (Google Drive / YouTube) or upload below"
              className="w-full bg-[#120636] border border-white/20 rounded px-3 py-2.5 text-white"
            />
          </div>
        </div>

        <div className="pt-1 flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D0D52] border border-[#00AEEF]/40 text-[#00AEEF] font-bold rounded cursor-pointer hover:bg-[#27126b]">
            <Upload className="w-4 h-4" />
            <span>Upload Supporting Document or Short Video (Max 20 MB)</span>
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
      </div>

      {/* Relevant 15 Section-Specific Questions */}
      {sectionKey && activeQuestions.length > 0 && (
        <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-xl p-5 space-y-4">
          <div className="text-xs font-mono uppercase text-[#CCFF00] font-bold">
            {sectionKey === 'SCALE_UP'
              ? `Section 1 – Next Gen Scale-up Plan (${activeQuestions.length} Questions)`
              : `Section 2 – New Business Idea (${activeQuestions.length} Questions)`}
          </div>

          <div className="space-y-4 text-xs">
            {activeQuestions.map((q, idx) => (
              <div key={idx} className="space-y-1.5">
                <label className="block font-bold text-white leading-relaxed">
                  {idx + 1}. {q} *
                </label>
                <textarea
                  required
                  rows={3}
                  value={answers[idx] || ''}
                  onChange={(e) =>
                    setAnswers((prev) => {
                      const next = [...prev];
                      next[idx] = e.target.value;
                      return next;
                    })
                  }
                  className="w-full bg-[#120636] border border-white/20 focus:border-[#00AEEF] focus:outline-none rounded px-3 py-2 text-white"
                />
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-8 py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded transition-colors cursor-pointer"
            >
              {submitting ? 'SUBMITTING APPLICATION...' : 'SUBMIT V&M APPLICATION >>'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
};
