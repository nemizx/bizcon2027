import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { AdminRole, ProgramSession } from '../types/bizcon';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Calendar,
  ShieldAlert,
  UserCheck,
  Clock,
  Layers,
} from 'lucide-react';

interface StaffCheckInScannerProps {
  authToken: string;
  userRole: AdminRole;
  staffName: string;
  sessions?: ProgramSession[];
}

const EVENT_DAYS = [
  { date: '2027-01-08', label: 'Day 1 · 8 Jan' },
  { date: '2027-01-09', label: 'Day 2 · 9 Jan' },
];

export const StaffCheckInScanner: React.FC<StaffCheckInScannerProps> = ({
  authToken,
  userRole,
  staffName,
  sessions: propSessions,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>('2027-01-08');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('OVERALL');
  const [sessions, setSessions] = useState<ProgramSession[]>(propSessions || []);

  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [manualQuery, setManualQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  const [checkInOutcome, setCheckInOutcome] = useState<{
    type: 'SUCCESS' | 'DUPLICATE' | 'UNCONFIRMED' | 'INVALID';
    message: string;
    delegate?: any;
    existingAttendance?: any;
  } | null>(null);

  const [overrideNotes, setOverrideNotes] = useState<string>('');
  const [overview, setOverview] = useState<{
    totalConfirmed: number;
    byDay: Record<string, number>;
    byCategory: Record<string, number>;
    bySession?: Record<string, number>;
    recentCheckIns: any[];
  } | null>(null);

  useEffect(() => {
    if (propSessions && propSessions.length > 0) {
      setSessions(propSessions);
      return;
    }
    fetch('/api/public/sessions')
      .then((res) => res.json())
      .then((data) => {
        if (data.sessions) setSessions(data.sessions);
      })
      .catch(() => {});
  }, [propSessions]);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/checkin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setOverview(await res.json());
      }
    } catch {
      // ignore
    }
  }, [authToken]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const activeSessionObj = sessions.find((s) => s.id === selectedSessionId);
  const activeScopeTitle =
    selectedSessionId === 'OVERALL'
      ? `Overall Event Gate (${selectedDate})`
      : activeSessionObj
      ? `${activeSessionObj.track_name}: ${activeSessionObj.title}`
      : 'Selected Session';

  const executeCheckIn = useCallback(
    async (params: {
      registrationId?: string;
      opaqueQrToken?: string;
      forceOverride?: boolean;
      notes?: string;
    }) => {
      try {
        const res = await fetch('/api/admin/checkin/record', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            registrationId: params.registrationId,
            opaqueQrToken: params.opaqueQrToken,
            eventDate: activeSessionObj ? activeSessionObj.day_date : selectedDate,
            sessionId: selectedSessionId,
            sessionTitle: activeScopeTitle,
            forceOverride: params.forceOverride,
            overrideNotes: params.notes,
          }),
        });

        const data = await res.json();
        if (res.ok) {
          setCheckInOutcome({
            type: 'SUCCESS',
            message: data.message,
            delegate: data.delegate,
          });
          setOverrideNotes('');
          fetchOverview();
          if (manualQuery.trim()) {
            handleManualSearch();
          }
        } else if (res.status === 409 && data.status === 'DUPLICATE_CHECKIN') {
          setCheckInOutcome({
            type: 'DUPLICATE',
            message: data.error,
            delegate: data.delegate,
            existingAttendance: data.existingAttendance,
          });
        } else if (data.status === 'UNCONFIRMED_TICKET') {
          setCheckInOutcome({
            type: 'UNCONFIRMED',
            message: data.error,
            delegate: data.delegate,
          });
        } else {
          setCheckInOutcome({
            type: 'INVALID',
            message: data.error || 'Invalid QR Ticket.',
          });
        }
      } catch (err: any) {
        setCheckInOutcome({
          type: 'INVALID',
          message: err?.message || 'Network error while verifying ticket.',
        });
      }
    },
    [authToken, selectedDate, selectedSessionId, activeSessionObj, activeScopeTitle, fetchOverview, manualQuery]
  );

  // Camera QR Scanner Loop
  useEffect(() => {
    if (!cameraActive) return;
    let stream: MediaStream | null = null;
    let animId = 0;
    let lastScannedCode = '';
    let lastScanTime = 0;

    const startCamera = async () => {
      setCameraError('');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.setAttribute('playsinline', 'true');
          await videoRef.current.play();
        }

        const scanTick = () => {
          const video = videoRef.current;
          const canvas = scanCanvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qr = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });

              if (qr && qr.data) {
                const now = Date.now();
                if (qr.data !== lastScannedCode || now - lastScanTime > 4000) {
                  lastScannedCode = qr.data;
                  lastScanTime = now;
                  executeCheckIn({ opaqueQrToken: qr.data.trim() });
                }
              }
            }
          }
          animId = requestAnimationFrame(scanTick);
        };

        animId = requestAnimationFrame(scanTick);
      } catch (err: any) {
        setCameraError(err?.message || 'Camera unavailable. Use manual lookup.');
        setCameraActive(false);
      }
    };

    startCamera();

    return () => {
      cancelAnimationFrame(animId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraActive, executeCheckIn]);

  const handleManualSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!manualQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch('/api/admin/checkin/lookup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ query: manualQuery.trim() }),
      });
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.matches || []);
      }
    } finally {
      setSearching(false);
    }
  };

  const daySessions = sessions.filter((s) => s.day_date === selectedDate);
  const currentScopeCheckedIn =
    selectedSessionId === 'OVERALL'
      ? overview?.bySession?.['OVERALL'] ?? overview?.byDay?.[selectedDate] ?? 0
      : overview?.bySession?.[selectedSessionId] ?? 0;

  return (
    <div className="space-y-5">
      {/* Scope & Day Selector Bar: Overall Event OR Particular Session / Workshop */}
      <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-4">
          <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
            QR CHECK-IN · {staffName.toUpperCase()}
          </div>
          <h3 className="font-display text-2xl font-extrabold uppercase text-white">
            OVERALL OR SESSION SCAN
          </h3>
        </div>

        <div className="lg:col-span-3 flex gap-2">
          {EVENT_DAYS.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => {
                setSelectedDate(d.date);
                setSelectedSessionId('OVERALL');
                setCheckInOutcome(null);
              }}
              className={`flex-1 px-3 py-2 rounded font-display font-extrabold text-xs uppercase tracking-wider border transition-colors ${
                selectedDate === d.date
                  ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                  : 'bg-[#120636] text-slate-300 border-white/15 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
              {d.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-5 flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#CCFF00] shrink-0" />
          <select
            aria-label="Select Check-In Target (Overall Event or Specific Session)"
            value={selectedSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setCheckInOutcome(null);
            }}
            className="w-full bg-[#120636] border border-[#00AEEF]/45 rounded px-3 py-2 text-xs font-bold text-white focus:outline-none focus:border-[#CCFF00]"
          >
            <option value="OVERALL">★ Overall Event Gate Entry ({selectedDate})</option>
            {daySessions.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.time_label}] {s.track_name}: {s.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">Confirmed Passes</div>
          <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
            {overview?.totalConfirmed ?? 0}
          </div>
        </div>
        <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-[#00AEEF] truncate">
            Scanned ({selectedSessionId === 'OVERALL' ? 'Overall' : activeSessionObj?.track_name})
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums mt-1">
            {currentScopeCheckedIn}
          </div>
        </div>
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">Day Total Scans</div>
          <div className="font-mono text-2xl font-extrabold text-slate-200 tabular-nums mt-1">
            {overview?.byDay?.[selectedDate] ?? 0}
          </div>
        </div>
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">Active Target</div>
          <div className="text-xs font-bold text-[#00AEEF] truncate mt-2">{activeScopeTitle}</div>
        </div>
      </div>

      {/* Outcome Banner */}
      {checkInOutcome && (
        <div
          className={`rounded-lg p-4 border-2 ${
            checkInOutcome.type === 'SUCCESS'
              ? 'bg-[#092E20] border-[#22C55E]'
              : checkInOutcome.type === 'DUPLICATE'
              ? 'bg-[#362007] border-[#F59E0B]'
              : 'bg-[#3B0A26] border-[#E11D74]'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {checkInOutcome.type === 'SUCCESS' ? (
                <CheckCircle2 className="w-6 h-6 text-[#22C55E] shrink-0" />
              ) : checkInOutcome.type === 'DUPLICATE' ? (
                <AlertTriangle className="w-6 h-6 text-[#F59E0B] shrink-0" />
              ) : (
                <XCircle className="w-6 h-6 text-[#E11D74] shrink-0" />
              )}
              <div>
                <div className="text-[11px] font-mono uppercase font-bold text-white/80">
                  {checkInOutcome.type} · {activeScopeTitle}
                </div>
                <div className="text-base font-bold text-white mt-0.5">
                  {checkInOutcome.message}
                </div>

                {checkInOutcome.delegate && (
                  <div className="mt-2.5 flex items-center gap-3 bg-black/30 p-2.5 rounded border border-white/15">
                    {checkInOutcome.delegate.profile_image_data && (
                      <img
                        src={checkInOutcome.delegate.profile_image_data}
                        alt={checkInOutcome.delegate.full_name}
                        className="w-10 h-10 rounded object-cover border border-[#00AEEF]"
                      />
                    )}
                    <div className="text-xs">
                      <div className="font-bold text-white">
                        {checkInOutcome.delegate.full_name}{' '}
                        <span className="font-mono text-[#CCFF00]">
                          ({checkInOutcome.delegate.registration_number || 'UNCONFIRMED'})
                        </span>
                      </div>
                      <div className="text-slate-300">
                        {checkInOutcome.delegate.designation} · {checkInOutcome.delegate.company}
                      </div>
                    </div>
                  </div>
                )}

                {checkInOutcome.type === 'DUPLICATE' &&
                  checkInOutcome.delegate &&
                  (userRole === 'SUPER_ADMIN' || userRole === 'REGISTRATION_ADMIN') && (
                    <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={overrideNotes}
                        onChange={(e) => setOverrideNotes(e.target.value)}
                        placeholder="Override reason..."
                        className="bg-black/40 border border-white/25 rounded px-3 py-1.5 text-xs text-white w-56"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          executeCheckIn({
                            registrationId: checkInOutcome.delegate.id,
                            forceOverride: true,
                            notes: overrideNotes || 'Admin manual override',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F59E0B] text-[#0B0426] font-bold text-xs uppercase rounded"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Override Check-In
                      </button>
                    </div>
                  )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCheckInOutcome(null)}
              className="text-xs text-white/70 hover:text-white underline"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Main Split: Camera QR Scanner + Manual Search */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-mono uppercase text-[#00AEEF]">OPTICAL QR SCANNER</div>
              <button
                type="button"
                onClick={() => setCameraActive((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase ${
                  cameraActive ? 'bg-[#E11D74] text-white' : 'bg-[#00AEEF] text-[#0B0426]'
                }`}
              >
                {cameraActive ? (
                  <>
                    <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5" /> Start Camera
                  </>
                )}
              </button>
            </div>

            {cameraError && (
              <div className="mb-3 bg-[#3B0A26] border border-[#E11D74] p-2.5 rounded text-xs text-white">
                {cameraError}
              </div>
            )}

            <div className="relative w-full aspect-square max-h-64 bg-[#0A031E] border border-dashed border-[#00AEEF]/40 rounded-lg overflow-hidden flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video ref={videoRef} className="w-full h-full object-cover" muted />
                  <div className="absolute inset-8 border-2 border-[#CCFF00] rounded pointer-events-none" />
                </>
              ) : (
                <div className="text-center p-5 space-y-1.5">
                  <Camera className="w-9 h-9 text-[#00AEEF] mx-auto opacity-75" />
                  <div className="text-xs font-bold text-white">Scanner Ready</div>
                  <div className="text-[11px] text-slate-400">Target: {activeScopeTitle}</div>
                </div>
              )}
              <canvas ref={scanCanvasRef} className="hidden" />
            </div>
          </div>
        </div>

        {/* Manual Search & Recent Log */}
        <div className="lg:col-span-7 bg-[#160840] border border-white/15 rounded-lg p-4 space-y-4">
          <form onSubmit={handleManualSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Search MIG27-1001, Name, or QR Token..."
                className="w-full bg-[#120636] border border-white/20 rounded pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded"
            >
              {searching ? '...' : 'Find'}
            </button>
          </form>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {searchResults.map((m) => {
              const targetDate = activeSessionObj ? activeSessionObj.day_date : selectedDate;
              const attendedScope = (m.attendance || []).find(
                (a: any) =>
                  a.event_date === targetDate &&
                  (a.session_id || 'OVERALL') === selectedSessionId
              );
              const isConfirmed =
                m.registration_status === 'CONFIRMED' && m.payment_status === 'PAID';

              return (
                <div
                  key={m.id}
                  className="bg-[#120636] border border-white/15 rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    {m.profile_image_data && (
                      <img
                        src={m.profile_image_data}
                        alt={m.full_name}
                        className="w-10 h-10 rounded object-cover border border-[#00AEEF] shrink-0"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{m.full_name}</span>
                        <span className="font-mono text-xs text-[#CCFF00]">
                          {m.registration_number || 'PENDING'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300">
                        {m.company} · <span className="text-[#00AEEF]">{m.category_name_snapshot}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {attendedScope ? (
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#22C55E]">
                          <UserCheck className="w-4 h-4" /> Checked In
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {new Date(attendedScope.check_in_time).toLocaleTimeString()}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => executeCheckIn({ registrationId: m.id })}
                        className={`px-3.5 py-1.5 rounded font-bold text-xs uppercase tracking-wider ${
                          isConfirmed
                            ? 'bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426]'
                            : 'bg-[#3B0A26] text-white border border-[#E11D74]'
                        }`}
                      >
                        {isConfirmed ? 'Scan In' : 'Unconfirmed'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Attendance Log */}
          <div className="pt-3 border-t border-white/10">
            <div className="text-[11px] font-mono uppercase text-slate-400 mb-2">
              RECENT SCANS
            </div>
            {!overview?.recentCheckIns || overview.recentCheckIns.length === 0 ? (
              <div className="text-xs text-slate-400 bg-[#120636] p-2.5 rounded">
                No scans recorded yet.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {overview.recentCheckIns.map((rec: any) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between bg-[#120636] px-3 py-1.5 rounded border border-white/5"
                  >
                    <div className="truncate pr-2">
                      <span className="font-bold text-white">{rec.full_name}</span>{' '}
                      <span className="font-mono text-[#00AEEF]">({rec.registration_number})</span>{' '}
                      <span className="text-slate-400">
                        · {rec.session_title || 'Overall Event'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300 tabular-nums shrink-0">
                      <span className="text-[#CCFF00]">{rec.event_date}</span>
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{new Date(rec.check_in_time).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
