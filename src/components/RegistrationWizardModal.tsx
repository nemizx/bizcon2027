import React, { useState, useMemo } from 'react';
import { EventSettings, RegistrationCategory } from '../types/bizcon';
import {
  INDIA_CITIES_DIRECTORY,
  INDIAN_STATES_LIST,
  INDUSTRIES_LIST,
} from '../data/indiaGeoData';
import { BizconLogoLockup, MigOfficialCrest } from './BrandGraphics';
import {
  X,
  Upload,
  Check,
  Shield,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Lock,
  UserCheck,
} from 'lucide-react';

interface RegistrationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: EventSettings;
  categories: RegistrationCategory[];
  initialCategoryId?: string;
  onRegistrationCreated: (opaqueToken: string) => void;
}

export const RegistrationWizardModal: React.FC<RegistrationWizardModalProps> = ({
  isOpen,
  onClose,
  settings,
  categories,
  initialCategoryId,
  onRegistrationCreated,
}) => {
  const activeCategories = useMemo(
    () => categories.filter((c) => c.active),
    [categories]
  );

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId || activeCategories[0]?.id || 'cat_member'
  );

  // Personal & Professional Fields
  const [fullName, setFullName] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [profileImageData, setProfileImageData] = useState<string>('');
  const [company, setCompany] = useState<string>('');
  const [designation, setDesignation] = useState<string>('');
  const [industry, setIndustry] = useState<string>(INDUSTRIES_LIST[0]);

  // Separate Searchable State and City Fields
  const [state, setState] = useState<string>('Maharashtra');
  const [stateSearch, setStateSearch] = useState<string>('');
  const [city, setCity] = useState<string>('Pune');
  const [showCitySuggestions, setShowCitySuggestions] = useState<boolean>(false);

  // Privacy & Consent Fields
  const [consentProcessing, setConsentProcessing] = useState<boolean>(true);
  const [consentTerms, setConsentTerms] = useState<boolean>(true);
  const [consentPublicProfile, setConsentPublicProfile] = useState<boolean>(true);
  const [consentPublicPhoto, setConsentPublicPhoto] = useState<boolean>(true);
  const [showTermsModal, setShowTermsModal] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const selectedCategory = useMemo(
    () =>
      activeCategories.find((c) => c.id === selectedCategoryId) ||
      activeCategories[0],
    [activeCategories, selectedCategoryId]
  );

  const filteredStates = useMemo(() => {
    if (!stateSearch.trim()) return INDIAN_STATES_LIST;
    return INDIAN_STATES_LIST.filter((s) =>
      s.toLowerCase().includes(stateSearch.trim().toLowerCase())
    );
  }, [stateSearch]);

  const matchingCities = useMemo(() => {
    const q = city.trim().toLowerCase();
    const stateMatches = INDIA_CITIES_DIRECTORY.filter(
      (c) => !state || c.state.toLowerCase() === state.toLowerCase()
    );
    const pool = stateMatches.length > 0 ? stateMatches : INDIA_CITIES_DIRECTORY;
    if (!q) return pool.slice(0, 12);
    return pool.filter((c) => c.city.toLowerCase().includes(q)).slice(0, 12);
  }, [city, state]);

  if (!isOpen) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Resize smoothly to max 600x600 so upload is fast and high quality for 1080p badge
        const canvas = document.createElement('canvas');
        const maxDim = 600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          setProfileImageData(canvas.toDataURL('image/jpeg', 0.88));
          setError('');
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const generateDefaultAvatar = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const grad = ctx.createLinearGradient(0, 0, 480, 480);
    grad.addColorStop(0, '#220E63');
    grad.addColorStop(1, '#120638');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 480);
    ctx.strokeStyle = '#00AEEF';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 460, 460);
    const initials = (fullName || 'MB')
      .trim()
      .split(/\s+/)
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    ctx.fillStyle = '#00AEEF';
    ctx.font = '800 160px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, 240, 248);
    return canvas.toDataURL('image/png');
  };

  const validateStep2 = () => {
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return false;
    }
    const digits = phone.replace(/[^\d]/g, '');
    if (digits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (!company.trim() || !designation.trim() || !industry.trim()) {
      setError('Please enter your company/organisation name, designation, and industry.');
      return false;
    }
    if (!state.trim() || !city.trim()) {
      setError('Please select both your Indian State and City.');
      return false;
    }
    if (!profileImageData) {
      setError('Please upload a profile photograph (or click "Use Initials Portrait") for your #IRegistered badge.');
      return false;
    }
    setError('');
    return true;
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentProcessing || !consentTerms) {
      setError('Please accept the mandatory registration processing consent and event terms.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          company: company.trim(),
          designation: designation.trim(),
          industry,
          city: city.trim(),
          state: state.trim(),
          category_id: selectedCategory?.id,
          profile_image_data: profileImageData,
          consent_processing: consentProcessing,
          consent_terms: consentTerms,
          consent_public_profile: consentPublicProfile,
          consent_public_photo: consentPublicProfile && consentPublicPhoto,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.existingToken) {
          onRegistrationCreated(data.existingToken);
          return;
        }
        setError(data.error || 'Unable to submit registration.');
        return;
      }

      onRegistrationCreated(data.opaqueQrToken);
    } catch (err: any) {
      setError(err?.message || 'Network error while creating registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-[#130738] border-2 border-[#00AEEF] rounded-lg shadow-2xl overflow-hidden my-auto">
        {/* Top Bar Header */}
        <div className="bg-[#1C0B50] px-6 py-4 border-b border-[#00AEEF]/30 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
            <div className="hidden sm:block border-l border-white/15 pl-4">
              <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                OFFICIAL DELEGATE REGISTRATION
              </div>
              <div className="text-xs text-slate-300">
                {settings.dates_display} · {settings.venue_name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} />
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded bg-white/5"
              aria-label="Close registration modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* If Registration Closed by Admin */}
        {!settings.registration_open ? (
          <div className="p-10 text-center space-y-4">
            <Lock className="w-12 h-12 text-[#E11D74] mx-auto" />
            <h3 className="font-display text-3xl font-extrabold uppercase text-white">
              ONLINE REGISTRATION CURRENTLY CLOSED
            </h3>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              {settings.registration_closed_message}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded"
            >
              Return to Website
            </button>
          </div>
        ) : (
          <div className="p-6 sm:p-8 max-h-[82vh] overflow-y-auto">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-3 gap-2 mb-6">
              {[
                { num: 1, title: '1. Select Category' },
                { num: 2, title: '2. Delegate Profile' },
                { num: 3, title: '3. Privacy & Payment' },
              ].map((s) => (
                <div
                  key={s.num}
                  className={`px-3 py-2 rounded border text-xs font-bold uppercase tracking-wider transition-colors ${
                    step === s.num
                      ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                      : step > s.num
                      ? 'bg-[#1D0D52] text-[#CCFF00] border-[#CCFF00]/40'
                      : 'bg-[#170942] text-slate-400 border-white/10'
                  }`}
                >
                  {s.title}
                </div>
              ))}
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-3 rounded text-xs">
                <AlertCircle className="w-4 h-4 text-[#E11D74] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* STEP 1: CATEGORY SELECTION */}
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    SELECT YOUR REGISTRATION CATEGORY &gt;&gt;
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Self-select your applicable delegate category. No membership cards or student ID
                    document uploads are required.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeCategories.map((cat) => {
                    const isSelected = selectedCategory?.id === cat.id;
                    const effectiveFee = cat.effective_fee_inr ?? cat.fee_inr;
                    const hasDiscount = effectiveFee < cat.fee_inr;

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`text-left p-5 rounded border-2 transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-[#210E5E] border-[#00AEEF] shadow-lg'
                            : 'bg-[#170942] border-white/15 hover:border-white/35'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase text-[#00AEEF]">
                              {cat.discount_label || 'ALL-ACCESS PASS'}
                            </span>
                            {isSelected && (
                              <span className="w-5 h-5 rounded-full bg-[#00AEEF] text-[#0B0426] flex items-center justify-center">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          <h4 className="font-display text-2xl font-extrabold uppercase text-white mt-1">
                            {cat.name}
                          </h4>
                          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                            {cat.description}
                          </p>
                        </div>

                        <div className="mt-5 pt-3 border-t border-white/10 flex items-baseline justify-between">
                          <div>
                            <span className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums">
                              ₹{effectiveFee.toLocaleString('en-IN')}
                            </span>
                            {hasDiscount && (
                              <span className="ml-2 font-mono text-xs text-slate-400 line-through tabular-nums">
                                ₹{cat.fee_inr.toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                          {cat.early_bird_until && hasDiscount && (
                            <span className="text-[10px] font-mono uppercase text-[#00AEEF]">
                              Early Bird till {cat.early_bird_until}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-400">Applicable Registration Fee</div>
                    <div className="font-mono text-2xl font-bold text-white tabular-nums">
                      ₹
                      {(
                        selectedCategory?.effective_fee_inr ??
                        selectedCategory?.fee_inr ??
                        0
                      ).toLocaleString('en-IN')}{' '}
                      <span className="text-xs text-[#00AEEF] font-normal">
                        ({selectedCategory?.name})
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setStep(2);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                  >
                    CONTINUE TO DETAILS <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: PERSONAL, PROFESSIONAL & LOCATION DETAILS */}
            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    DELEGATE &amp; PROFESSIONAL INFORMATION &gt;&gt;
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Your photograph, name, and company will be automatically placed on your
                    personalised <strong>#IRegistered</strong> social badges.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Maheshwari"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Mobile Number (10-digit) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98220 XXXXX"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Company / Organisation Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="e.g. Apex Precision Industries Pvt Ltd"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Designation / Role *
                    </label>
                    <input
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      placeholder="e.g. Managing Director / Founder"
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      Industry Sector *
                    </label>
                    <select
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    >
                      {INDUSTRIES_LIST.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Separate Searchable Indian State Dropdown */}
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      State (Searchable Indian State) *
                    </label>
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        value={stateSearch}
                        onChange={(e) => setStateSearch(e.target.value)}
                        placeholder="Type to filter state list..."
                        className="w-full bg-[#15083B] border border-white/15 rounded px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-[#00AEEF]"
                      />
                      <select
                        value={state}
                        onChange={(e) => {
                          setState(e.target.value);
                          const firstCityInState = INDIA_CITIES_DIRECTORY.find(
                            (c) => c.state === e.target.value
                          );
                          if (firstCityInState) setCity(firstCityInState.city);
                        }}
                        className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                      >
                        {filteredStates.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Separate Searchable City Input */}
                  <div className="relative">
                    <label className="block text-xs font-bold uppercase text-slate-300 mb-1">
                      City (Searchable City Input) *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onFocus={() => setShowCitySuggestions(true)}
                      onBlur={() => window.setTimeout(() => setShowCitySuggestions(false), 180)}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setShowCitySuggestions(true);
                      }}
                      placeholder="Search or enter your city (e.g. Pune, Mumbai, Jaipur)..."
                      className="w-full bg-[#190A47] border border-white/20 rounded px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00AEEF]"
                    />
                    {showCitySuggestions && matchingCities.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#120636] border border-[#00AEEF] rounded shadow-xl max-h-44 overflow-y-auto">
                        {matchingCities.map((c) => (
                          <button
                            key={`${c.city}-${c.state}`}
                            type="button"
                            onMouseDown={() => {
                              setCity(c.city);
                              setState(c.state);
                              setShowCitySuggestions(false);
                            }}
                            className="w-full text-left px-3.5 py-2 text-xs hover:bg-[#230E61] text-white flex items-center justify-between"
                          >
                            <span className="font-bold">{c.city}</span>
                            <span className="text-slate-400">{c.state}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1">
                      Used only for city-level centroid mapping. Residential address is never collected.
                    </p>
                  </div>
                </div>

                {/* Profile Photograph Upload */}
                <div className="bg-[#180A44] border border-[#00AEEF]/30 rounded p-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    {profileImageData ? (
                      <img
                        src={profileImageData}
                        alt="Delegate preview"
                        className="w-20 h-20 rounded-lg object-cover border-2 border-[#00AEEF] shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-lg bg-[#241063] border-2 border-dashed border-[#00AEEF]/50 flex items-center justify-center text-xs text-slate-400 shrink-0">
                        Photo
                      </div>
                    )}

                    <div className="flex-1 text-center sm:text-left">
                      <div className="text-sm font-bold text-white">
                        Delegate Profile Photograph *
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Used on your personalised 1080×1080 and 1080×1920{' '}
                        <strong className="text-[#00AEEF]">#IRegistered</strong> social media
                        badges. Your photograph is only shown on the public registration wall if you
                        grant separate photo consent in the next step.
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                        <label className="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded transition-colors">
                          <Upload className="w-3.5 h-3.5" /> Upload Photograph
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            const avatar = generateDefaultAvatar();
                            if (avatar) {
                              setProfileImageData(avatar);
                              setError('');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#231060] hover:bg-[#2E167A] text-white border border-white/20 font-bold text-xs uppercase tracking-wider rounded transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-[#00AEEF]" /> Use Initials Portrait
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D0C50] text-slate-200 hover:text-white text-xs font-bold uppercase tracking-wider rounded"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (validateStep2()) setStep(3);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                  >
                    CONTINUE TO PRIVACY &amp; PAYMENT <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: PRIVACY & CONSENT + PAYMENT INITIATION */}
            {step === 3 && (
              <form onSubmit={handleSubmitRegistration} className="space-y-5">
                <div>
                  <h3 className="font-display text-3xl font-extrabold uppercase text-white">
                    PRIVACY PREFERENCES &amp; PAYMENT SUMMARY &gt;&gt;
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Your public visibility choices are completely optional and independent of your
                    event registration.
                  </p>
                </div>

                {/* Registration Summary Box */}
                <div className="bg-[#180A44] border border-[#00AEEF]/35 rounded p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Delegate</div>
                    <div className="text-sm font-bold text-white">{fullName}</div>
                    <div className="text-slate-300">
                      {designation} · {company}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Location &amp; Category</div>
                    <div className="text-sm font-bold text-[#00AEEF]">
                      {selectedCategory?.name}
                    </div>
                    <div className="text-slate-300">
                      {city}, {state} · {industry}
                    </div>
                  </div>
                </div>

                {/* Independent Privacy & Consent Controls */}
                <div className="space-y-3">
                  <div className="text-xs font-mono uppercase text-[#00AEEF]">
                    1. OPTIONAL PUBLIC VISIBILITY PREFERENCES
                  </div>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentPublicProfile}
                      onChange={(e) => {
                        setConsentPublicProfile(e.target.checked);
                        if (!e.target.checked) setConsentPublicPhoto(false);
                      }}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Display my Name, Company, City &amp; Category on the Public Registration Wall &amp; 3D India Map (Optional)
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        If unchecked, you can still register normally—your profile will be excluded
                        from public delegate listings while contributing anonymously to city and
                        state counts.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer ${
                      !consentPublicProfile ? 'opacity-50' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={!consentPublicProfile}
                      checked={consentPublicProfile && consentPublicPhoto}
                      onChange={(e) => setConsentPublicPhoto(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Display my Uploaded Profile Photograph on the Public Registration Wall (Optional)
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        If unchecked, your private #IRegistered social badge will still include your
                        photo for your personal download, but the public wall will display your
                        initials monogram instead.
                      </p>
                    </div>
                  </label>

                  <div className="text-xs font-mono uppercase text-[#00AEEF] pt-2">
                    2. MANDATORY REGISTRATION CONSENTS
                  </div>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={consentProcessing}
                      onChange={(e) => setConsentProcessing(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Consent for Processing Event Registration Information *
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        I consent to Mahesh Industrial Group (MIG) processing my registration data
                        for issuing my event ticket, check-in pass, and transactional notifications.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 bg-[#170942] border border-white/15 p-3.5 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={consentTerms}
                      onChange={(e) => setConsentTerms(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#00AEEF]"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        Acceptance of Event Terms &amp; Privacy Policy *
                      </div>
                      <p className="text-slate-300 mt-0.5">
                        I accept the MIG BIZCON 2027 terms and privacy policy.{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal((prev) => !prev)}
                          className="text-[#00AEEF] underline font-semibold"
                        >
                          {showTermsModal ? 'Hide Terms & Privacy Policy' : 'Read Terms & Privacy Policy'}
                        </button>
                      </p>
                    </div>
                  </label>

                  {showTermsModal && (
                    <div className="bg-[#0E042A] border border-[#00AEEF]/40 rounded p-4 text-xs text-slate-300 space-y-2 max-h-40 overflow-y-auto">
                      <div className="font-bold text-white">Event Terms &amp; Conditions</div>
                      <p className="whitespace-pre-line">{settings.terms_content}</p>
                      <div className="font-bold text-white pt-2">Privacy Policy</div>
                      <p className="whitespace-pre-line">{settings.privacy_content}</p>
                    </div>
                  )}
                </div>

                {/* Final Action Bar */}
                <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#1D0C50] text-slate-200 hover:text-white text-xs font-bold uppercase tracking-wider rounded"
                  >
                    <ArrowLeft className="w-4 h-4" /> Back to Details
                  </button>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Total Payable Fee</div>
                      <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums">
                        ₹
                        {(
                          selectedCategory?.effective_fee_inr ??
                          selectedCategory?.fee_inr ??
                          0
                        ).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-50 text-[#0B0426] font-display font-extrabold text-lg uppercase tracking-wider rounded transition-colors"
                    >
                      {submitting
                        ? 'CREATING PAYMENT LINK...'
                        : 'PROCEED TO RAZORPAY PAYMENT >>'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
