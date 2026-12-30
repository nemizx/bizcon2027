import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import * as d3Geo from 'd3-geo';
import { INDIAN_STATES_LIST, INDUSTRIES_LIST, findCityCoordinates } from '../data/indiaGeoData';
import {
  CityMapStat,
  PublicMapPayload,
  RegistrationCategory,
  StateMapStat,
} from '../types/bizcon';
import {
  RotateCcw,
  ZoomIn,
  ZoomOut,
  MapPin,
  X,
  ArrowUpRight,
} from 'lucide-react';

interface IndiaMap3DProps {
  categories: RegistrationCategory[];
  onRegisterClick: () => void;
}

const PUNE_COORDS: [number, number] = [73.8567, 18.5204];

function normalizeStateName(name: string): string {
  const n = String(name || '').trim().toLowerCase();
  if (n.includes('jammu') && n.includes('kashmir')) return 'jammu and kashmir';
  if (n.includes('nct of delhi') || n === 'delhi') return 'delhi';
  if (n.includes('odisha') || n.includes('orissa')) return 'odisha';
  if (n.includes('uttarakhand') || n.includes('uttaranchal')) return 'uttarakhand';
  if (n.includes('andaman')) return 'andaman and nicobar islands';
  if (n.includes('dadra') || n.includes('daman')) return 'dadra and nagar haveli and daman and diu';
  return n;
}

export const IndiaMap3D: React.FC<IndiaMap3DProps> = ({ categories, onRegisterClick }) => {
  const [geoJson, setGeoJson] = useState<any | null>(null);
  const [mapData, setMapData] = useState<PublicMapPayload | null>(null);
  const [, setLoading] = useState<boolean>(true);

  // Filters
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>('');
  const [selectedCityFilter, setSelectedCityFilter] = useState<string>('');
  const [selectedIndustryFilter, setSelectedIndustryFilter] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('');
  const [activeCategoryNames, setActiveCategoryNames] = useState<string[]>([]);

  // Interactive D3 state & zoom transform
  const [zoomTransform, setZoomTransform] = useState<{ x: number; y: number; k: number }>({
    x: 0,
    y: 0,
    k: 1,
  });
  const [hoveredFeature, setHoveredFeature] = useState<{
    name: string;
    count: number;
    citiesCount: number;
    isCity?: boolean;
  } | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeStateDetail, setActiveStateDetail] = useState<StateMapStat | null>(null);
  const [activeCityDetail, setActiveCityDetail] = useState<CityMapStat | null>(null);
  const [loadingCityProfiles, setLoadingCityProfiles] = useState<boolean>(false);

  const openCityDetail = useCallback(
    async (city: CityMapStat) => {
      setActiveCityDetail(city);
      const stStat = stateStatLookup.get(normalizeStateName(city.state));
      if (stStat) setActiveStateDetail(stStat);
      setLoadingCityProfiles(true);
      try {
        const params = new URLSearchParams({
          state: city.state,
          city: city.city,
        });
        if (selectedIndustryFilter) params.set('industry', selectedIndustryFilter);
        if (selectedCategoryFilter) params.set('category', selectedCategoryFilter);
        const res = await fetch(`/api/public/map/city-profiles?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          const profiles = data.publicDelegates || [];
          setActiveCityDetail((prev) =>
            prev && prev.city === city.city && prev.state === city.state
              ? { ...prev, publicDelegates: profiles }
              : prev
          );
        }
      } catch {
        // Keep empty list on error
      } finally {
        setLoadingCityProfiles(false);
      }
    },
    [selectedIndustryFilter, selectedCategoryFilter]
  );

  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  // Load contiguous GeoJSON of India states
  useEffect(() => {
    let cancelled = false;
    fetch('/india-states.geojson')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setGeoJson(data);
      })
      .catch(() => {
        // Ignore fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchMapStats = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedStateFilter) params.set('state', selectedStateFilter);
      if (selectedCityFilter) params.set('city', selectedCityFilter);
      if (selectedIndustryFilter) params.set('industry', selectedIndustryFilter);
      if (selectedCategoryFilter) params.set('category', selectedCategoryFilter);

      const res = await fetch(`/api/public/map?${params.toString()}`);
      if (res.ok) {
        const data: PublicMapPayload = await res.json();
        setMapData(data);
        const nonZeroNames = Object.entries(data.categoryBreakdown || {})
          .filter(([, count]) => Number(count) > 0)
          .map(([name]) => name);
        if (!selectedStateFilter && !selectedCityFilter && !selectedIndustryFilter && !selectedCategoryFilter) {
          setActiveCategoryNames(nonZeroNames);
        } else if (nonZeroNames.length > 0) {
          setActiveCategoryNames((prev) => Array.from(new Set([...prev, ...nonZeroNames])));
        }
      }
    } catch {
      // Keep previous data
    } finally {
      setLoading(false);
    }
  }, [selectedStateFilter, selectedCityFilter, selectedIndustryFilter, selectedCategoryFilter]);

  useEffect(() => {
    fetchMapStats();
    const interval = window.setInterval(fetchMapStats, 12000);
    return () => window.clearInterval(interval);
  }, [fetchMapStats]);

  // Build D3 Mercator projection & path generator fitted cleanly to 800x860 viewBox
  const { projection, pathGenerator, features } = useMemo(() => {
    if (!geoJson || !geoJson.features) {
      return { projection: null, pathGenerator: null, features: [] };
    }
    const proj = d3Geo.geoMercator().fitExtent(
      [
        [32, 24],
        [768, 836],
      ],
      geoJson
    );
    const pathGen = d3Geo.geoPath().projection(proj);
    return {
      projection: proj,
      pathGenerator: pathGen,
      features: geoJson.features as any[],
    };
  }, [geoJson]);

  const stateStatLookup = useMemo(() => {
    const map = new Map<string, StateMapStat>();
    if (mapData?.states) {
      for (const s of mapData.states) {
        map.set(normalizeStateName(s.state), s);
      }
    }
    return map;
  }, [mapData]);

  const maxStateCount = useMemo(() => {
    if (!mapData?.states || mapData.states.length === 0) return 10;
    return Math.max(5, ...mapData.states.map((s) => s.totalCount));
  }, [mapData]);

  // Compute choropleth color for each state
  const getStateFillColor = useCallback(
    (stateName: string, isSelected: boolean, isHovered: boolean) => {
      const norm = normalizeStateName(stateName);
      const stat = stateStatLookup.get(norm);
      const count = stat?.totalCount || 0;
      const isHost = norm === 'maharashtra';

      if (isSelected) return '#00AEEF';
      if (isHovered) return '#2780E3';
      if (count > 0) {
        const ratio = Math.min(1, count / maxStateCount);
        if (ratio > 0.7) return '#0088CC';
        if (ratio > 0.4) return '#0F5C9E';
        if (ratio > 0.15) return '#1B3F8B';
        return '#242A75';
      }
      return isHost ? '#23135C' : '#150A3A';
    },
    [stateStatLookup, maxStateCount]
  );

  // Smooth D3 Bounding-Box Zoom to a specific GeoJSON feature
  const zoomToStateFeature = useCallback(
    (feature: any | null) => {
      if (!feature || !pathGenerator) {
        setZoomTransform({ x: 0, y: 0, k: 1 });
        return;
      }
      const bounds = pathGenerator.bounds(feature);
      const dx = bounds[1][0] - bounds[0][0];
      const dy = bounds[1][1] - bounds[0][1];
      const cx = (bounds[0][0] + bounds[1][0]) / 2;
      const cy = (bounds[0][1] + bounds[1][1]) / 2;
      const scale = Math.max(1.3, Math.min(4.2, 0.72 / Math.max(dx / 800, dy / 860)));
      const tx = 400 - scale * cx;
      const ty = 430 - scale * cy;
      setZoomTransform({ x: tx, y: ty, k: scale });
    },
    [pathGenerator]
  );

  const handleStateClick = (feature: any) => {
    const stName = feature?.properties?.ST_NM || 'Maharashtra';
    const norm = normalizeStateName(stName);
    const stStat = stateStatLookup.get(norm);

    if (activeStateDetail && normalizeStateName(activeStateDetail.state) === norm) {
      setActiveStateDetail(null);
      setActiveCityDetail(null);
      zoomToStateFeature(null);
      return;
    }

    setActiveCityDetail(null);
    setActiveStateDetail(
      stStat || {
        state: stName,
        code: stName.slice(0, 2).toUpperCase(),
        totalCount: 0,
        aggregatedMinorCitiesCount: 0,
        categories: {},
        industries: {},
        cities: [],
      }
    );
    zoomToStateFeature(feature);
  };

  const handleResetView = () => {
    setSelectedStateFilter('');
    setSelectedCityFilter('');
    setSelectedIndustryFilter('');
    setSelectedCategoryFilter('');
    setActiveStateDetail(null);
    setActiveCityDetail(null);
    setZoomTransform({ x: 0, y: 0, k: 1 });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!svgContainerRef.current) return;
    const rect = svgContainerRef.current.getBoundingClientRect();
    setPointerPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const puneProjected = useMemo(() => {
    if (!projection) return [245, 520] as [number, number];
    return (projection(PUNE_COORDS) || [245, 520]) as [number, number];
  }, [projection]);

  return (
    <section
      id="india-map"
      className="relative py-16 border-t border-[#00AEEF]/25 bizcon-indigo-section text-white"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact Header + Live Metrics */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
          <div>
            <div className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-[#00AEEF] mb-1">
              LIVE NATIONAL FOOTPRINT
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-white">
              INDIA PARTICIPATION MAP &gt;&gt;
            </h2>
          </div>

          {(() => {
            const hideParticipantCount =
              Date.now() < new Date('2026-12-17T00:00:00+05:30').getTime();
            return (
              <div
                className={`grid ${
                  hideParticipantCount ? 'grid-cols-2' : 'grid-cols-3'
                } gap-5 bg-[#1B0B4D]/90 border border-[#00AEEF]/35 shadow-md px-5 py-2.5 rounded-xl`}
              >
                {!hideParticipantCount && (
                  <div className="pr-4 border-r border-white/15">
                    <div className="text-[10px] font-mono uppercase text-slate-300">Delegates</div>
                    <div className="font-mono text-2xl font-bold text-white tabular-nums">
                      {mapData?.totalConfirmed ?? 0}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-[10px] font-mono uppercase text-slate-300">States</div>
                  <div className="font-mono text-2xl font-bold text-[#00AEEF] tabular-nums">
                    {mapData?.statesRepresented ?? 0}
                  </div>
                </div>
                <div className="border-l border-white/15 pl-4">
                  <div className="text-[10px] font-mono uppercase text-slate-300">Cities</div>
                  <div className="font-mono text-2xl font-bold text-[#CCFF00] tabular-nums">
                    {mapData?.citiesRepresented ?? 0}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-5 bg-[#1B0B4D]/80 border border-[#00AEEF]/30 shadow-xs p-3 rounded-xl">
          <select
            aria-label="Filter by State"
            value={selectedStateFilter}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedStateFilter(val);
              setSelectedCityFilter('');
              if (!val) {
                zoomToStateFeature(null);
                setActiveStateDetail(null);
              } else {
                const feat = features.find(
                  (f) => normalizeStateName(f.properties?.ST_NM) === normalizeStateName(val)
                );
                if (feat) handleStateClick(feat);
              }
            }}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
          >
            <option value="">All States & UTs</option>
            {INDIAN_STATES_LIST.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by City"
            value={selectedCityFilter}
            onChange={(e) => setSelectedCityFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
          >
            <option value="">All Participating Cities</option>
            {mapData?.cities.map((c) => (
              <option key={`${c.city}-${c.state}`} value={c.city}>
                {c.city} ({c.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Industry"
            value={selectedIndustryFilter}
            onChange={(e) => setSelectedIndustryFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
          >
            <option value="">All Industries</option>
            {INDUSTRIES_LIST.map((ind) => (
              <option key={ind} value={ind}>
                {ind}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Pass Category"
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-[#14073A] focus:outline-none focus:border-[#00AEEF]"
          >
            <option value="">All Categories</option>
            {categories
              .filter((cat) => activeCategoryNames.includes(cat.name))
              .map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={handleResetView}
            className="inline-flex items-center justify-center gap-1.5 bg-[#14073A] hover:bg-[#230E63] text-white rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset View
          </button>
        </div>

        {/* Main Interactive D3 Geo Canvas + Right Analytics Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* D3 Interactive Map Viewport (8 cols) */}
          <div
            ref={svgContainerRef}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredFeature(null)}
            className="lg:col-span-8 relative h-[640px] rounded-lg overflow-hidden border border-[#00AEEF]/35 bg-[#09031E] shadow-2xl select-none"
          >
            {/* Subtle Radial Background Glow */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle at 46% 54%, rgba(0, 174, 239, 0.14) 0%, rgba(20, 7, 58, 0.4) 52%, rgba(9, 3, 30, 0.98) 100%)',
              }}
            />

            {/* Top-Left Host Venue Badge */}
            <div className="absolute top-4 left-4 z-10 pointer-events-none bg-[#120636]/90 border border-[#00AEEF]/35 px-3.5 py-2 rounded">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#CCFF00] animate-ping" />
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#00AEEF] font-bold">
                  HOST: FLAME UNIVERSITY, PUNE
                </span>
              </div>
            </div>

            {/* Top-Right Zoom Controls */}
            <div className="absolute top-4 right-4 z-10 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setZoomTransform((prev) => {
                    const nextK = Math.min(4.5, prev.k * 1.35);
                    return {
                      k: nextK,
                      x: 400 - (400 - prev.x) * (nextK / prev.k),
                      y: 430 - (430 - prev.y) * (nextK / prev.k),
                    };
                  })
                }
                className="p-2 bg-[#15083B] hover:bg-[#00AEEF] text-white hover:text-[#0B0426] border border-[#00AEEF]/40 rounded transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoomTransform((prev) => {
                    const nextK = Math.max(1, prev.k / 1.35);
                    if (nextK === 1) return { x: 0, y: 0, k: 1 };
                    return {
                      k: nextK,
                      x: 400 - (400 - prev.x) * (nextK / prev.k),
                      y: 430 - (430 - prev.y) * (nextK / prev.k),
                    };
                  })
                }
                className="p-2 bg-[#15083B] hover:bg-[#00AEEF] text-white hover:text-[#0B0426] border border-[#00AEEF]/40 rounded transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              {zoomTransform.k > 1.05 && (
                <button
                  type="button"
                  onClick={handleResetView}
                  className="p-2 bg-[#15083B] hover:bg-[#CCFF00] text-[#CCFF00] hover:text-[#0B0426] border border-[#CCFF00]/40 rounded transition-colors"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Bottom-Left Choropleth Scale Legend */}
            <div className="absolute bottom-4 left-4 z-10 pointer-events-none bg-[#120636]/90 border border-white/10 px-3 py-2 rounded">
              <div className="text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                DELEGATE DENSITY
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-2.5 rounded-xs bg-[#150A3A] border border-white/15" />
                <span className="w-4 h-2.5 rounded-xs bg-[#242A75]" />
                <span className="w-4 h-2.5 rounded-xs bg-[#1B3F8B]" />
                <span className="w-4 h-2.5 rounded-xs bg-[#0F5C9E]" />
                <span className="w-4 h-2.5 rounded-xs bg-[#0088CC]" />
                <span className="w-4 h-2.5 rounded-xs bg-[#00AEEF]" />
                <span className="text-[10px] font-mono text-slate-300 ml-1">High</span>
              </div>
            </div>

            {/* Floating Mouse-Follow Tooltip */}
            {hoveredFeature && (
              <div
                className="absolute z-30 pointer-events-none bg-[#0B0324]/95 border border-[#00AEEF] px-3.5 py-2 rounded shadow-2xl transition-transform duration-75"
                style={{
                  left: Math.min(pointerPos.x + 16, 540),
                  top: Math.max(pointerPos.y - 48, 12),
                }}
              >
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#CCFF00] font-bold">
                  {hoveredFeature.name}
                </div>
                <div className="text-xs font-bold text-white tabular-nums mt-0.5">
                  {hoveredFeature.count} Confirmed Delegate{hoveredFeature.count === 1 ? '' : 's'}
                  {!hoveredFeature.isCity && hoveredFeature.citiesCount > 0
                    ? ` · ${hoveredFeature.citiesCount} Cit${hoveredFeature.citiesCount === 1 ? 'y' : 'ies'}`
                    : ''}
                </div>
              </div>
            )}

            {/* D3 Geo SVG Map */}
            {!pathGenerator ? (
              <div className="w-full h-full flex items-center justify-center text-xs font-mono uppercase tracking-widest text-[#00AEEF]">
                Loading Contiguous India Map...
              </div>
            ) : (
              <svg
                viewBox="0 0 800 860"
                className="w-full h-full"
                aria-label="Interactive D3 Map of India"
              >
                <defs>
                  <filter id="mapGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#00AEEF" floodOpacity="0.22" />
                  </filter>
                  <linearGradient id="flightArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#CCFF00" stopOpacity="0.9" />
                    <stop offset="100%" stopColor="#00AEEF" stopOpacity="0.85" />
                  </linearGradient>
                </defs>

                <g
                  style={{
                    transform: `translate(${zoomTransform.x}px, ${zoomTransform.y}px) scale(${zoomTransform.k})`,
                    transition: 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)',
                    transformOrigin: '0 0',
                  }}
                >
                  {/* Contiguous Indian States Layer */}
                  <g filter="url(#mapGlow)">
                    {features.map((feature, idx) => {
                      const stName = feature?.properties?.ST_NM || `State-${idx}`;
                      const norm = normalizeStateName(stName);
                      const stStat = stateStatLookup.get(norm);
                      const isSelected =
                        activeStateDetail &&
                        normalizeStateName(activeStateDetail.state) === norm;
                      const isHovered =
                        hoveredFeature &&
                        !hoveredFeature.isCity &&
                        normalizeStateName(hoveredFeature.name) === norm;
                      const d = pathGenerator(feature) || '';

                      return (
                        <path
                          key={stName}
                          d={d}
                          fill={getStateFillColor(stName, Boolean(isSelected), Boolean(isHovered))}
                          stroke={isSelected ? '#CCFF00' : isHovered ? '#FFFFFF' : '#00AEEF'}
                          strokeWidth={
                            (isSelected ? 1.8 : isHovered ? 1.4 : 0.75) /
                            Math.sqrt(zoomTransform.k)
                          }
                          strokeOpacity={isSelected || isHovered ? 1 : 0.55}
                          strokeLinejoin="round"
                          className="cursor-pointer transition-colors duration-200"
                          onMouseEnter={() =>
                            setHoveredFeature({
                              name: stName,
                              count: stStat?.totalCount || 0,
                              citiesCount: stStat?.cities.length || 0,
                            })
                          }
                          onClick={() => handleStateClick(feature)}
                        />
                      );
                    })}
                  </g>

                  {/* Curved Flight Arcs from Participating Cities to Pune */}
                  {projection &&
                    mapData?.cities.map((city) => {
                      const coords =
                        city.lat && city.lng
                          ? { lat: city.lat, lng: city.lng }
                          : findCityCoordinates(city.city, city.state);
                      const pt = projection([coords.lng, coords.lat]);
                      if (!pt) return null;
                      const [cx, cy] = pt;
                      const [px, py] = puneProjected;
                      const dist = Math.hypot(cx - px, cy - py);
                      if (dist < 6) return null;
                      const midX = (cx + px) / 2 - (py - cy) * 0.18;
                      const midY = (cy + py) / 2 - Math.min(70, dist * 0.22);
                      const arcPath = `M ${cx} ${cy} Q ${midX} ${midY} ${px} ${py}`;

                      return (
                        <path
                          key={`arc-${city.city}-${city.state}`}
                          d={arcPath}
                          fill="none"
                          stroke="url(#flightArcGrad)"
                          strokeWidth={1.3 / Math.sqrt(zoomTransform.k)}
                          strokeDasharray="4 4"
                          opacity={0.75}
                          className="pointer-events-none"
                        />
                      );
                    })}

                  {/* Participating City Nodes */}
                  {projection &&
                    mapData?.cities.map((city) => {
                      const coords =
                        city.lat && city.lng
                          ? { lat: city.lat, lng: city.lng }
                          : findCityCoordinates(city.city, city.state);
                      const pt = projection([coords.lng, coords.lat]);
                      if (!pt) return null;
                      const [cx, cy] = pt;
                      const r =
                        Math.min(11, 4.2 + Math.sqrt(city.count) * 1.6) /
                        Math.sqrt(zoomTransform.k);

                        return (
                          <g
                            key={`city-${city.city}-${city.state}`}
                            className="cursor-pointer"
                            onMouseEnter={() =>
                              setHoveredFeature({
                                name: `${city.city}, ${city.state}`,
                                count: city.count,
                                citiesCount: 1,
                                isCity: true,
                              })
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              void openCityDetail(city);
                            }}
                          >
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r * 1.7}
                              fill="#00AEEF"
                              opacity={0.25}
                            />
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r}
                              fill="#CCFF00"
                              stroke="#0B0324"
                              strokeWidth={1.2 / Math.sqrt(zoomTransform.k)}
                            />
                          </g>
                        );
                      })}

                  {/* Host Conclave Beacon: Pune (FLAME University) */}
                  <g
                    transform={`translate(${puneProjected[0]}, ${puneProjected[1]})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      const mhFeat = features.find(
                        (f) => normalizeStateName(f.properties?.ST_NM) === 'maharashtra'
                      );
                      if (mhFeat) handleStateClick(mhFeat);
                    }}
                  >
                    <circle
                      r={14 / Math.sqrt(zoomTransform.k)}
                      fill="none"
                      stroke="#CCFF00"
                      strokeWidth={1.4 / Math.sqrt(zoomTransform.k)}
                      opacity={0.75}
                    />
                    <circle
                      r={6 / Math.sqrt(zoomTransform.k)}
                      fill="#CCFF00"
                      stroke="#0B0324"
                      strokeWidth={1.5 / Math.sqrt(zoomTransform.k)}
                    />
                    <text
                      x={10 / Math.sqrt(zoomTransform.k)}
                      y={4 / Math.sqrt(zoomTransform.k)}
                      fill="#CCFF00"
                      fontSize={11 / Math.sqrt(zoomTransform.k)}
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      PUNE ★
                    </text>
                  </g>
                </g>
              </svg>
            )}
          </div>

          {/* Right Inspection & Leaderboard Panel (4 cols) */}
          <div className="lg:col-span-4 bg-[#140738] border border-[#00AEEF]/35 rounded-lg p-5 flex flex-col justify-between">
            {activeCityDetail || activeStateDetail ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#00AEEF]">
                      {activeCityDetail ? 'CITY BREAKDOWN' : 'STATE BREAKDOWN'}
                    </div>
                    <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                      {activeCityDetail
                        ? `${activeCityDetail.city}, ${activeCityDetail.state}`
                        : activeStateDetail?.state}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetView}
                    className="p-1.5 text-slate-400 hover:text-white bg-white/5 rounded"
                    title="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {activeCityDetail ? (
                  <div className="space-y-4">
                    {Date.now() >= new Date('2026-12-17T00:00:00+05:30').getTime() && (
                      <div className="flex items-center justify-between bg-[#1C0B4E] px-4 py-3 rounded border border-white/10">
                        <span className="text-xs text-slate-300">Confirmed Delegates</span>
                        <span className="font-mono text-2xl font-bold text-[#CCFF00] tabular-nums">
                          {activeCityDetail.count}
                        </span>
                      </div>
                    )}

                    <div>
                      <div className="text-[11px] font-mono uppercase text-slate-400 mb-2">
                        Public Profiles ({activeCityDetail.publicDelegates.length})
                      </div>
                      {loadingCityProfiles ? (
                        <div className="text-xs text-slate-400 bg-[#190A46] p-3 rounded border border-white/5">
                          Loading profiles for {activeCityDetail.city}...
                        </div>
                      ) : activeCityDetail.publicDelegates.length === 0 ? (
                        <div className="text-xs text-slate-400 bg-[#190A46] p-3 rounded border border-white/5">
                          No public profiles opted in for {activeCityDetail.city} yet.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                          {activeCityDetail.publicDelegates.map((del) => (
                            <div
                              key={del.id}
                              className="flex items-center gap-3 bg-[#1B0C4D] p-2.5 rounded border border-white/10"
                            >
                              {del.profile_image ? (
                                <img
                                  src={del.profile_image}
                                  alt={del.full_name}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded object-cover border border-[#00AEEF] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded bg-[#2A1570] border border-[#00AEEF]/40 flex items-center justify-center font-display font-bold text-sm text-[#00AEEF] shrink-0">
                                  {del.full_name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white truncate">
                                  {del.full_name}
                                </div>
                                <div className="text-xs text-slate-300 truncate">
                                  {del.designation} · {del.company}
                                </div>
                                <div className="text-[11px] text-[#00AEEF] truncate">
                                  {del.category_name}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  activeStateDetail && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-2.5">
                        {Date.now() >= new Date('2026-12-17T00:00:00+05:30').getTime() && (
                          <div className="bg-[#1C0B4E] p-3 rounded border border-white/10">
                            <div className="text-[10px] font-mono uppercase text-slate-400">
                              Delegates
                            </div>
                            <div className="font-mono text-2xl font-bold text-[#00AEEF] tabular-nums">
                              {activeStateDetail.totalCount}
                            </div>
                          </div>
                        )}
                        <div className="bg-[#1C0B4E] p-3 rounded border border-white/10">
                          <div className="text-[10px] font-mono uppercase text-slate-400">
                            Cities
                          </div>
                          <div className="font-mono text-2xl font-bold text-white tabular-nums">
                            {activeStateDetail.cities.length}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-mono uppercase text-slate-400 mb-2">
                          Cities in {activeStateDetail.state}
                        </div>
                        {activeStateDetail.cities.length === 0 ? (
                          <div className="text-xs text-slate-400 bg-[#190A46] p-3.5 rounded border border-white/5">
                            No confirmed registrations in {activeStateDetail.state} yet.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                            {activeStateDetail.cities.map((c) => (
                              <button
                                key={c.city}
                                type="button"
                                onClick={() => void openCityDetail(c)}
                                className="w-full flex items-center justify-between bg-[#1B0C4D] hover:bg-[#251266] px-3 py-2.5 rounded border border-white/10 text-left transition-colors"
                              >
                                <div className="flex items-center gap-2">
                                  <MapPin className="w-3.5 h-3.5 text-[#00AEEF]" />
                                  <span className="text-xs font-bold text-white">{c.city}</span>
                                </div>
                                <span className="font-mono text-xs font-bold text-[#CCFF00] tabular-nums">
                                  {c.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="pb-3 border-b border-white/10">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#00AEEF]">
                    TOP STATES & BUSINESS HUBS
                  </div>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white mt-0.5">
                    LIVE LEADERBOARD
                  </h3>
                </div>

                {!mapData || mapData.states.length === 0 ? (
                  <div className="bg-[#1B0C4D] border border-white/10 rounded p-4 text-xs text-slate-300">
                    Click any state on the map to zoom in, or register to place your city on the
                    national leaderboard.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {mapData.states.slice(0, 10).map((st, idx) => (
                      <button
                        key={st.state}
                        type="button"
                        onClick={() => {
                          const feat = features.find(
                            (f) =>
                              normalizeStateName(f.properties?.ST_NM) ===
                              normalizeStateName(st.state)
                          );
                          if (feat) handleStateClick(feat);
                          else setActiveStateDetail(st);
                        }}
                        className="w-full flex items-center justify-between bg-[#1B0C4D] hover:bg-[#251266] px-3.5 py-2.5 rounded border border-white/10 transition-colors text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[11px] font-mono text-[#00AEEF] font-bold w-5">
                            #{idx + 1}
                          </span>
                          <div className="truncate">
                            <div className="text-xs font-bold text-white truncate">{st.state}</div>
                            <div className="text-[10px] text-slate-400">
                              {st.cities.length} cit{st.cities.length === 1 ? 'y' : 'ies'}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#CCFF00] tabular-nums">
                          {st.totalCount}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onRegisterClick}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-[#00AEEF] hover:bg-[#33C1F3] text-[#0B0426] font-extrabold text-xs uppercase tracking-wider px-4 py-3 rounded transition-colors cursor-pointer"
            >
              REPRESENT YOUR CITY <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
