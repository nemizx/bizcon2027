import React, { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { AdminRole } from '../types/bizcon';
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
} from 'lucide-react';

interface StaffCheckInScannerProps {
  authToken: string;
  userRole: AdminRole;
  staffName: string;
}

const EVENT_DAYS = [
  { date: '2027-01-06', label: 'Day 1 · 6 Jan 2027' },
  { date: '2027-01-07', label: 'Day 2 · 7 Jan 2027' },
  { date: '2027-01-08', label: 'Day 3 · 8 Jan 2027' },
];

export const StaffCheckInScanner: React.FC<StaffCheckInScannerProps> = ({
  authToken,
  userRole,
  staffName,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>('2027-01-06');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [manualQuery, setManualQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  // Check-in result banner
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
    recentCheckIns: any[];
  } | null>(null);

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
            eventDate: selectedDate,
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
    [authToken, selectedDate, fetchOverview, manualQuery]
  );

  // Camera QR Scanner Loop using HTML5 Video + jsQR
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
        setCameraError(
          err?.message ||
            'Camera access unavailable in this browser frame. Use the Manual QR Token / Registration ID Lookup below.'
        );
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

  return (
    <div className="space-y-6">
      {/* Event Day Selector Bar (6, 7, 8 January 2027) */}
      <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono uppercase text-[#00AEEF]">
            DAILY GATE CHECK-IN OPERATIONS · STAFF: {staffName.toUpperCase()}
          </div>
          <h3 className="font-display text-2xl font-extrabold uppercase text-white">
            SELECT ACTIVE EVENT ATTENDANCE DAY
          </h3>
        </div>

        <div className="inline-flex flex-wrap gap-2">
          {EVENT_DAYS.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => {
                setSelectedDate(d.date);
                setCheckInOutcome(null);
              }}
              className={`px-4 py-2 rounded font-display font-extrabold text-sm uppercase tracking-wider border transition-colors ${
                selectedDate === d.date
                  ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                  : 'bg-[#120636] text-slate-300 border-white/15 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 inline mr-1.5 -mt-0.5" />
              {d.label} ({overview?.byDay?.[d.date] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Attendance KPI Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">
            Total Confirmed
          </div>
          <div className="font-mono text-2xl font-extrabold text-white tabular-nums mt-1">
            {overview?.totalConfirmed ?? 0}
          </div>
        </div>
        <div className="bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
            Checked In ({selectedDate})
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#CCFF00] tabular-nums mt-1">
            {overview?.byDay?.[selectedDate] ?? 0}
          </div>
        </div>
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">
            Not Yet Checked In
          </div>
          <div className="font-mono text-2xl font-extrabold text-slate-200 tabular-nums mt-1">
            {Math.max(
              0,
              (overview?.totalConfirmed ?? 0) -
                (overview?.byDay?.[selectedDate] ?? 0)
            )}
          </div>
        </div>
        <div className="bg-[#160840] border border-white/15 rounded-lg p-4">
          <div className="text-[11px] font-mono uppercase text-slate-400">
            Day Completion Rate
          </div>
          <div className="font-mono text-2xl font-extrabold text-[#00AEEF] tabular-nums mt-1">
            {overview?.totalConfirmed
              ? Math.round(
                  ((overview.byDay?.[selectedDate] ?? 0) /
                    overview.totalConfirmed) *
                    100
                )
              : 0}
            %
          </div>
        </div>
      </div>

      {/* Live Check-In Verification Outcome Banner */}
      {checkInOutcome && (
        <div
          className={`rounded-lg p-5 border-2 ${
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
                <CheckCircle2 className="w-7 h-7 text-[#22C55E] shrink-0" />
              ) : checkInOutcome.type === 'DUPLICATE' ? (
                <AlertTriangle className="w-7 h-7 text-[#F59E0B] shrink-0" />
              ) : (
                <XCircle className="w-7 h-7 text-[#E11D74] shrink-0" />
              )}
              <div>
                <div className="text-xs font-mono uppercase font-bold text-white/80">
                  {checkInOutcome.type} · {selectedDate}
                </div>
                <div className="text-lg font-bold text-white mt-0.5">
                  {checkInOutcome.message}
                </div>

                {checkInOutcome.delegate && (
                  <div className="mt-3 flex items-center gap-3 bg-black/30 p-3 rounded border border-white/15">
                    {checkInOutcome.delegate.profile_image_data && (
                      <img
                        src={checkInOutcome.delegate.profile_image_data}
                        alt={checkInOutcome.delegate.full_name}
                        className="w-12 h-12 rounded object-cover border border-[#00AEEF]"
                      />
                    )}
                    <div className="text-xs">
                      <div className="text-sm font-bold text-white">
                        {checkInOutcome.delegate.full_name}{' '}
                        <span className="font-mono text-[#CCFF00]">
                          ({checkInOutcome.delegate.registration_number || 'UNCONFIRMED'})
                        </span>
                      </div>
                      <div className="text-slate-300">
                        {checkInOutcome.delegate.designation} ·{' '}
                        {checkInOutcome.delegate.company}
                      </div>
                      <div className="text-[#00AEEF] font-semibold">
                        Category: {checkInOutcome.delegate.category_name}
                      </div>
                    </div>
                  </div>
                )}

                {/* Authorised Admin Override for Duplicate Check-In */}
                {checkInOutcome.type === 'DUPLICATE' &&
                  checkInOutcome.delegate &&
                  (userRole === 'SUPER_ADMIN' ||
                    userRole === 'REGISTRATION_ADMIN') && (
                    <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={overrideNotes}
                        onChange={(e) => setOverrideNotes(e.target.value)}
                        placeholder="Enter audit reason for check-in override..."
                        className="bg-black/40 border border-white/25 rounded px-3 py-1.5 text-xs text-white w-64"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          executeCheckIn({
                            registrationId: checkInOutcome.delegate.id,
                            forceOverride: true,
                            notes: overrideNotes || 'Admin manual gate override',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#F59E0B] text-[#0B0426] font-bold text-xs uppercase rounded"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" /> Authorize Override Check-In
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

      {/* Main Split: Camera QR Scanner (Left) + Manual Lookup & History (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Camera Scanner Box */}
        <div className="lg:col-span-5 bg-[#160840] border border-[#00AEEF]/35 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-mono uppercase text-[#00AEEF]">
                MOBILE &amp; WEBCAM QR SCANNER
              </div>
              <button
                type="button"
                onClick={() => setCameraActive((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold uppercase ${
                  cameraActive
                    ? 'bg-[#E11D74] text-white'
                    : 'bg-[#00AEEF] text-[#0B0426]'
                }`}
              >
                {cameraActive ? (
                  <>
                    <CameraOff className="w-3.5 h-3.5" /> Stop Camera
                  </>
                ) : (
                  <>
                    <Camera className="w-3.5 h-3.5" /> Start QR Camera
                  </>
                )}
              </button>
            </div>

            {cameraError && (
              <div className="mb-3 bg-[#3B0A26] border border-[#E11D74] p-3 rounded text-xs text-white">
                {cameraError}
              </div>
            )}

            <div className="relative w-full aspect-square max-h-72 bg-[#0A031E] border-2 border-dashed border-[#00AEEF]/40 rounded-lg overflow-hidden flex items-center justify-center">
              {cameraActive ? (
                <>
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                  />
                  <div className="absolute inset-8 border-2 border-[#CCFF00] rounded pointer-events-none" />
                </>
              ) : (
                <div className="text-center p-6 space-y-2">
                  <Camera className="w-10 h-10 text-[#00AEEF] mx-auto opacity-75" />
                  <div className="text-xs font-bold text-white">
                    Camera Scanner Standby
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Click &ldquo;Start QR Camera&rdquo; to scan delegate QR passes directly, or use
                    the manual Registration ID / Delegate Name search.
                  </p>
                </div>
              )}
              <canvas ref={scanCanvasRef} className="hidden" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-400">
            Validates opaque QR tokens against live database payment status and prevents duplicate
            check-ins for <strong>{selectedDate}</strong>.
          </div>
        </div>

        {/* Manual Search Fallback & Check-In Execution */}
        <div className="lg:col-span-7 bg-[#160840] border border-white/15 rounded-lg p-5 space-y-4">
          <div>
            <div className="text-xs font-mono uppercase text-[#00AEEF]">
              MANUAL DELEGATE SEARCH &amp; INSTANT CHECK-IN
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Search by Registration ID (e.g. <code>MIG27-1001</code>), delegate name, or paste an
              opaque QR token.
            </p>
          </div>

          <form onSubmit={handleManualSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder="Enter MIG27-1001, Delegate Name, or QR Token..."
                className="w-full bg-[#120636] border border-white/20 rounded pl-9 pr-3 py-2.5 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-5 py-2.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-bold text-xs uppercase tracking-wider rounded"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </form>

          {/* Search Results List */}
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {searchResults.map((m) => {
              const attendedToday = (m.attendance || []).find(
                (a: any) => a.event_date === selectedDate
              );
              const isConfirmed =
                m.registration_status === 'CONFIRMED' && m.payment_status === 'PAID';

              return (
                <div
                  key={m.id}
                  className="bg-[#120636] border border-white/15 rounded p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    {m.profile_image_data && (
                      <img
                        src={m.profile_image_data}
                        alt={m.full_name}
                        className="w-11 h-11 rounded object-cover border border-[#00AEEF] shrink-0"
                      />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          {m.full_name}
                        </span>
                        <span className="font-mono text-xs text-[#CCFF00]">
                          {m.registration_number || 'PENDING'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-300">
                        {m.designation} · {m.company} ({m.city})
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        Category: <span className="text-[#00AEEF]">{m.category_name_snapshot}</span>{' '}
                        · Status: {m.registration_status} ({m.payment_status})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {attendedToday ? (
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#22C55E]">
                          <UserCheck className="w-4 h-4" /> Checked In ({selectedDate})
                        </span>
                        <div className="text-[10px] text-slate-400">
                          {new Date(attendedToday.check_in_time).toLocaleTimeString()}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => executeCheckIn({ registrationId: m.id })}
                        className={`px-4 py-2 rounded font-bold text-xs uppercase tracking-wider ${
                          isConfirmed
                            ? 'bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426]'
                            : 'bg-[#3B0A26] text-white border border-[#E11D74]'
                        }`}
                      >
                        {isConfirmed ? `Check In (${selectedDate})` : 'Verify Ticket'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Attendance Log */}
          <div className="pt-3 border-t border-white/10">
            <div className="text-xs font-mono uppercase text-slate-400 mb-2">
              RECENT CHECK-IN HISTORY
            </div>
            {!overview?.recentCheckIns || overview.recentCheckIns.length === 0 ? (
              <div className="text-xs text-slate-400 bg-[#120636] p-3 rounded">
                No check-ins recorded yet.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                {overview.recentCheckIns.map((rec: any) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between bg-[#120636] px-3 py-2 rounded border border-white/5"
                  >
                    <div>
                      <span className="font-bold text-white">{rec.full_name}</span>{' '}
                      <span className="font-mono text-[#00AEEF]">
                        ({rec.registration_number})
                      </span>{' '}
                      <span className="text-slate-400">· {rec.category_name_snapshot}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300 tabular-nums">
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
