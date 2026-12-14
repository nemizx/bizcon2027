import React, { useEffect, useState } from 'react';
import { EventSettings } from '../types/bizcon';
import { BizconLogoLockup, MigOfficialCrest } from './BrandGraphics';
import { notifyHelpWidgetError } from './HelpMeWidget';
import { ArrowLeft, CheckCircle2, Copy, CreditCard, KeyRound, Users } from 'lucide-react';

interface GroupBookingCheckoutPageProps {
  linkToken: string;
  settings: EventSettings;
  onBackToHome: () => void;
  onOpenGroupPortalInMyPass: () => void;
}

export const GroupBookingCheckoutPage: React.FC<GroupBookingCheckoutPageProps> = ({
  linkToken,
  settings,
  onBackToHome,
  onOpenGroupPortalInMyPass,
}) => {
  const [group, setGroup] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [memberCount, setMemberCount] = useState<number>(20);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const fetchGroup = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/public/group-bookings/${encodeURIComponent(linkToken)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Group booking link is invalid.');
      } else {
        setGroup(data);
        if (data.member_count && data.member_count >= 2) {
          setMemberCount(data.member_count);
        }
      }
    } catch {
      setError('Unable to load group booking details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroup();
  }, [linkToken]);

  useEffect(() => {
    if (error) notifyHelpWidgetError(error);
  }, [error]);

  const safeCount = Math.max(2, Math.min(500, Math.floor(Number(memberCount) || 2)));
  const basePerMember = 6000;
  const discountPercent = safeCount >= 40 ? 15 : safeCount >= 20 ? 10 : 0;
  const slashedPerMember = Math.round((basePerMember * (100 - discountPercent)) / 100);
  const originalSubtotal = basePerMember * safeCount;
  const originalGst = Math.round(originalSubtotal * 0.18);
  const originalTotal = originalSubtotal + originalGst;
  const subtotal = slashedPerMember * safeCount;
  const gstAmount = Math.round(subtotal * 0.18);
  const totalPayable = subtotal + gstAmount;

  const handleProceedToPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/group-bookings/${encodeURIComponent(linkToken)}/checkout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ memberCount: safeCount }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to initiate group checkout.');
        return;
      }

      if (data.testConfirmed) {
        await fetchGroup();
        return;
      }

      if (data.ccavenue?.actionUrl) {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = data.ccavenue.actionUrl;
        const encInput = document.createElement('input');
        encInput.type = 'hidden';
        encInput.name = 'encRequest';
        encInput.value = data.ccavenue.encRequest;
        const accInput = document.createElement('input');
        accInput.type = 'hidden';
        accInput.name = 'access_code';
        accInput.value = data.ccavenue.accessCode;
        form.appendChild(encInput);
        form.appendChild(accInput);
        document.body.appendChild(form);
        form.submit();
      }
    } catch (err: any) {
      setError(err?.message || 'Network error initiating payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bizcon-scanlines text-white py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#00AEEF] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to MIG BIZCON 2027
          </button>
          <div className="flex items-center gap-3">
            <BizconLogoLockup size="sm" bizconLogoUrl={settings.bizcon_logo_url} />
            <MigOfficialCrest size="sm" migLogoUrl={settings.mig_logo_url} className="hidden sm:block" />
          </div>
        </div>

        <div className="bg-[#130738] border-2 border-[#00AEEF] rounded-xl p-6 sm:p-8 shadow-2xl space-y-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-300">
              Loading Group Booking...
            </div>
          ) : error && !group ? (
            <div className="py-10 text-center space-y-4">
              <div className="text-rose-300 text-sm font-bold">{error}</div>
              <button
                type="button"
                onClick={onBackToHome}
                className="px-5 py-2.5 bg-[#00AEEF] text-[#0B0426] font-bold text-xs uppercase rounded cursor-pointer"
              >
                Return Home
              </button>
            </div>
          ) : group?.payment_status === 'PAID' ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-8 h-8 text-[#22C55E] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-mono uppercase text-[#22C55E]">
                    GROUP BOOKING CONFIRMED
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white">
                    {group.group_name}
                  </h1>
                  <p className="text-xs text-slate-300 mt-1">
                    {group.member_count} Delegate Seats · Paid ₹
                    {Number(group.total_payable_inr || 0).toLocaleString('en-IN')} incl. 18% GST
                  </p>
                </div>
              </div>

              <div className="bg-[#1C0B50] border border-[#00AEEF]/50 rounded-lg p-5 space-y-3">
                <div className="text-xs font-mono uppercase text-[#00AEEF] flex items-center gap-2">
                  <KeyRound className="w-4 h-4" /> Your Group Booking Portal Login
                </div>
                <p className="text-xs text-slate-300">
                  These credentials have also been emailed to you. Use them under{' '}
                  <strong className="text-white">My Pass → Group Booking</strong> to add your{' '}
                  {group.member_count} delegates (line-by-line or via Excel).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-sm">
                  <div className="bg-[#120636] border border-white/15 rounded p-3">
                    <div className="text-[10px] uppercase text-slate-400">Login ID</div>
                    <div className="text-[#00AEEF] font-bold text-base">
                      {group.portal_username}
                    </div>
                  </div>
                  <div className="bg-[#120636] border border-white/15 rounded p-3">
                    <div className="text-[10px] uppercase text-slate-400">Password</div>
                    <div className="text-[#CCFF00] font-bold text-base">
                      {group.portal_password}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `Login ID: ${group.portal_username}\nPassword: ${group.portal_password}`
                    );
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#00AEEF] hover:underline cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Copied credentials!' : 'Copy Login & Password'}
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenGroupPortalInMyPass}
                className="w-full py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-display font-extrabold text-xl uppercase tracking-wider rounded transition-colors cursor-pointer"
              >
                OPEN MY PASS → GROUP BOOKING PORTAL &gt;&gt;
              </button>
            </div>
          ) : (
            <form onSubmit={handleProceedToPay} className="space-y-6">
              <div className="border-b border-white/15 pb-4">
                <div className="text-xs font-mono uppercase text-[#00AEEF]">
                  GROUP BOOKING CHECKOUT
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-white mt-1">
                  {group.group_name}
                </h1>
                <p className="text-xs text-slate-300 mt-1">
                  Prepared for <strong className="text-white">{group.booker_name}</strong>
                </p>
              </div>

              {error && (
                <div className="bg-[#3B0A26] border border-[#E11D74] text-white px-4 py-3 rounded text-xs">
                  {error}
                </div>
              )}

              <div className="space-y-3">
                <label className="block text-sm font-bold uppercase text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#00AEEF]" />
                  Select Number of Members
                </label>

                <div className="grid grid-cols-4 gap-2">
                  {[10, 20, 30, 40].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMemberCount(preset)}
                      className={`py-2 rounded border text-xs font-mono font-bold transition-colors cursor-pointer ${
                        safeCount === preset
                          ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                          : 'bg-[#190A47] text-slate-200 border-white/15 hover:border-[#00AEEF]'
                      }`}
                    >
                      {preset} Seats
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  min={2}
                  max={500}
                  required
                  value={memberCount}
                  onChange={(e) => setMemberCount(Number(e.target.value))}
                  className="w-full bg-[#190A47] border border-[#00AEEF]/60 rounded px-4 py-3 text-lg font-mono font-bold text-white focus:outline-none focus:border-[#00AEEF]"
                />
                <div className="text-[11px] text-slate-300 font-mono">
                  Tier Discounts: 20–39 members = <span className="text-[#CCFF00]">10% OFF</span> · 40+ members = <span className="text-[#CCFF00]">15% OFF</span>
                </div>
              </div>

              {/* Original & Slashed Pricing Summary */}
              <div className="bg-[#1B0B4D] border border-[#00AEEF]/40 rounded-lg p-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Per-Member Delegate Fee</span>
                  <div className="flex items-center gap-2 font-mono">
                    {discountPercent > 0 && (
                      <span className="line-through text-slate-400">
                        ₹{basePerMember.toLocaleString('en-IN')}
                      </span>
                    )}
                    <span className="text-white font-bold text-sm">
                      ₹{slashedPerMember.toLocaleString('en-IN')}
                    </span>
                    {discountPercent > 0 && (
                      <span className="px-2 py-0.5 rounded bg-[#CCFF00]/20 text-[#CCFF00] font-bold">
                        {discountPercent}% OFF
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">
                    Group Subtotal ({safeCount} members)
                  </span>
                  <div className="flex items-center gap-2 font-mono">
                    {discountPercent > 0 && (
                      <span className="line-through text-slate-400">
                        ₹{originalSubtotal.toLocaleString('en-IN')}
                      </span>
                    )}
                    <span className="text-white font-bold">
                      ₹{subtotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">GST (18%)</span>
                  <span className="font-mono text-slate-200">
                    ₹{gstAmount.toLocaleString('en-IN')}
                  </span>
                </div>

                <div className="border-t border-white/15 pt-3 flex items-center justify-between">
                  <span className="font-display text-xl uppercase font-extrabold text-white">
                    Total Payable
                  </span>
                  <div className="text-right font-mono">
                    {discountPercent > 0 && (
                      <div className="text-xs line-through text-slate-400">
                        ₹{originalTotal.toLocaleString('en-IN')}
                      </div>
                    )}
                    <div className="text-2xl font-extrabold text-[#CCFF00]">
                      ₹{totalPayable.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 bg-[#00AEEF] hover:bg-[#33C3F7] disabled:opacity-60 text-[#0B0426] font-display font-black text-xl uppercase tracking-wider rounded transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <CreditCard className="w-5 h-5" />
                {submitting
                  ? 'CONNECTING TO PAYMENT...'
                  : `PAY ₹${totalPayable.toLocaleString('en-IN')} & GET PORTAL LOGIN >>`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
