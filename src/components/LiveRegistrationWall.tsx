import React, { useEffect, useState, useCallback } from 'react';
import {
  PublicRegistrationCard,
  RegistrationCategory,
  WallSettings,
} from '../types/bizcon';
import { INDIAN_STATES_LIST, INDUSTRIES_LIST } from '../data/indiaGeoData';
import { PixelDisplayText } from './BrandGraphics';
import { Search, Users, RotateCcw, Shield } from 'lucide-react';

interface LiveRegistrationWallProps {
  categories: RegistrationCategory[];
  wallSettings?: WallSettings;
  onRegisterClick: () => void;
}

export const LiveRegistrationWall: React.FC<LiveRegistrationWallProps> = ({
  categories,
  wallSettings,
  onRegisterClick,
}) => {
  const [delegates, setDelegates] = useState<PublicRegistrationCard[]>([]);
  const [enabled, setEnabled] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);

  const [search, setSearch] = useState<string>('');
  const [selectedState, setSelectedState] = useState<string>('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [selectedIndustry, setSelectedIndustry] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  const fetchWall = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedState) params.set('state', selectedState);
      if (selectedCity.trim()) params.set('city', selectedCity.trim());
      if (selectedIndustry) params.set('industry', selectedIndustry);
      if (selectedCategory) params.set('category', selectedCategory);

      const res = await fetch(`/api/public/wall?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setEnabled(data.enabled !== false);
        setDelegates(data.delegates || []);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [search, selectedState, selectedCity, selectedIndustry, selectedCategory]);

  useEffect(() => {
    fetchWall();
    const timer = window.setInterval(fetchWall, 10000);
    return () => window.clearInterval(timer);
  }, [fetchWall]);

  if (wallSettings && wallSettings.enabled === false) {
    return null;
  }

  return (
    <section
      id="registrations"
      className="py-20 bg-white border-t border-slate-200/90 bizcon-light-grid"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#0088CC] mb-1">
              CONFIRMED DELEGATES
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-[#14073A]">
              <PixelDisplayText
                text="LIVE REGISTRATION WALL >>"
                seed="live-reg-wall-2027"
                pixelDensity={0.9}
              />
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[#14073A] bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-lg">
            <Shield className="w-3.5 h-3.5 text-[#0088CC] shrink-0" />
            <span>Opt-in verified delegates</span>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-4 mb-8 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            {/* Search Input */}
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search delegate name, company, or city..."
                className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-xs text-[#14073A] placeholder:text-slate-400 focus:outline-none focus:border-[#00AEEF]"
              />
            </div>

            {/* State Filter */}
            <select
              aria-label="Filter registration wall by State"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
            >
              <option value="">All States</option>
              {INDIAN_STATES_LIST.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {/* City Input Filter */}
            <input
              type="text"
              value={selectedCity}
              onChange={(e) => setSelectedCity(e.target.value)}
              placeholder="Filter by city..."
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] placeholder:text-slate-400 focus:outline-none focus:border-[#00AEEF]"
            />

            {/* Industry Filter */}
            <select
              aria-label="Filter registration wall by Industry"
              value={selectedIndustry}
              onChange={(e) => setSelectedIndustry(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
            >
              <option value="">All Industries</option>
              {INDUSTRIES_LIST.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>

            {/* Category Filter */}
            <div className="flex gap-2">
              <select
                aria-label="Filter registration wall by Category"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              {(search ||
                selectedState ||
                selectedCity ||
                selectedIndustry ||
                selectedCategory) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedState('');
                    setSelectedCity('');
                    setSelectedIndustry('');
                    setSelectedCategory('');
                  }}
                  title="Clear filters"
                  className="px-2.5 py-2 bg-[#14073A] hover:bg-[#230E63] text-white rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grid of Delegate Cards (Zero-Pill Metadata Discipline) */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-32 rounded-xl bg-slate-100 border border-slate-200 animate-pulse p-5"
              />
            ))}
          </div>
        ) : !enabled ? (
          <div className="bizcon-white-card rounded-xl p-8 text-center">
            <p className="text-sm text-slate-600">
              The public registration wall is currently hidden by the event
              administrator.
            </p>
          </div>
        ) : delegates.length === 0 ? (
          <div className="bizcon-white-card rounded-xl p-10 text-center max-w-2xl mx-auto">
            <Users className="w-10 h-10 text-[#0088CC] mx-auto mb-3 opacity-80" />
            <h3 className="font-display text-2xl font-bold uppercase text-[#14073A]">
              NO PUBLIC DELEGATE PROFILES MATCH THIS VIEW YET
            </h3>
            <p className="text-sm text-slate-600 mt-2">
              The Live Registration Wall displays real, paid delegates who opt
              in to public profile visibility during registration. Complete your
              registration to feature your profile and download your
              personalised{' '}
              <strong className="text-[#0088CC]">#IRegistered</strong> badge!
            </p>
            <button
              type="button"
              onClick={onRegisterClick}
              className="mt-6 px-6 py-2.5 bg-[#14073A] hover:bg-[#230E63] text-white font-display font-extrabold text-base uppercase tracking-wider rounded-sm transition-colors"
            >
              REGISTER FOR MIG BIZCON 2027 &gt;&gt;
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {delegates.map((del) => (
              <article
                key={del.id}
                className="bizcon-white-card rounded-xl p-5 flex items-start gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#00AEEF]"
              >
                {del.profile_image ? (
                  <img
                    src={del.profile_image}
                    alt={del.full_name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-lg object-cover border-2 border-[#00AEEF] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-[#14073A] border-2 border-[#00AEEF] flex items-center justify-center font-display font-extrabold text-2xl text-white shrink-0">
                    {del.full_name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  {/* Unboxed Typography Metadata with subtle separators (Zero-Pill Rule) */}
                  <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-[#0088CC] truncate">
                    <span>{del.category_name || 'DELEGATE'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400 tabular-nums">
                      {del.registration_number}
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-extrabold uppercase text-[#14073A] tracking-tight truncate mt-0.5">
                    {del.full_name}
                  </h3>

                  {(del.designation || del.company) && (
                    <div className="text-xs font-medium text-slate-600 truncate mt-0.5">
                      {del.designation}
                      {del.designation && del.company ? ' · ' : ''}
                      <span className="font-bold text-[#14073A]">
                        {del.company}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate mt-1.5">
                    <span className="text-[#14073A] font-semibold">
                      {del.city}, {del.state}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{del.industry}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
