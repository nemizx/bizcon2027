import React, { useEffect, useState } from 'react';
import { HelpCircle, Phone, MessageCircle, X } from 'lucide-react';

const HELP_PHONE_DISPLAY = '+91 98814 10030';
const HELP_PHONE_TEL = '+919881410030';
const HELP_WHATSAPP_NUMBER = '919881410030';

export function notifyHelpWidgetError(message: string) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent('bizcon:help-error', { detail: { message } })
  );
}

export const HelpMeWidget: React.FC = () => {
  const [open, setOpen] = useState<boolean>(false);
  const [errorHint, setErrorHint] = useState<string>('');
  const [nudge, setNudge] = useState<boolean>(false);

  useEffect(() => {
    let nudgeTimer: number | undefined;

    const handleErrorEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ message?: string }>;
      const msg = String(customEv.detail?.message || '').trim();
      if (!msg) return;
      setErrorHint(msg);
      setNudge(true);
      if (nudgeTimer) window.clearTimeout(nudgeTimer);
      nudgeTimer = window.setTimeout(() => setNudge(false), 3200);
    };

    window.addEventListener('bizcon:help-error', handleErrorEvent);
    return () => {
      window.removeEventListener('bizcon:help-error', handleErrorEvent);
      if (nudgeTimer) window.clearTimeout(nudgeTimer);
    };
  }, []);

  const waText = encodeURIComponent(
    errorHint
      ? `Hi MIG BIZCON 2027 Team, I need help with registration. I saw this error: "${errorHint}"`
      : 'Hi MIG BIZCON 2027 Team, I need help with my registration / pass.'
  );
  const waUrl = `https://wa.me/${HELP_WHATSAPP_NUMBER}?text=${waText}`;

  return (
    <div className="fixed bottom-3 left-3 sm:bottom-5 sm:left-5 z-[9999] flex flex-col items-start gap-2 pointer-events-none max-w-[calc(100vw-24px)]">
      {/* Compact Error Nudge Banner (when an error happens) */}
      {!open && errorHint && (
        <div className="pointer-events-auto bg-[#1B0A4C] border border-[#E11D74] text-white rounded-lg shadow-2xl px-3 py-2 flex items-start gap-2 max-w-[230px] sm:max-w-[270px] text-[11px] leading-snug">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-left flex-1 cursor-pointer"
          >
            <div className="font-bold text-[#CCFF00] uppercase tracking-wide text-[10px]">
              Need help?
            </div>
            <div className="text-slate-200 mt-0.5">
              Tap to call or WhatsApp our desk for quick assistance.
            </div>
          </button>
          <button
            type="button"
            onClick={() => setErrorHint('')}
            aria-label="Dismiss help hint"
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Popover Menu */}
      {open && (
        <div className="pointer-events-auto bg-[#130738] border-2 border-[#00AEEF] text-white rounded-xl shadow-2xl p-3.5 w-[248px] sm:w-[272px] space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#00AEEF]">
                Registration Help Desk
              </div>
              <div className="text-xs font-bold text-white font-mono">
                {HELP_PHONE_DISPLAY}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help menu"
              className="p-1 rounded bg-white/5 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <a
            href={`tel:${HELP_PHONE_TEL}`}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#00AEEF] hover:bg-[#33C3F7] text-[#0B0426] font-bold text-xs uppercase tracking-wide transition-colors"
          >
            <Phone className="w-4 h-4 shrink-0" />
            <span>Call {HELP_PHONE_DISPLAY}</span>
          </a>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-[#0B0426] font-bold text-xs uppercase tracking-wide transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>WhatsApp Support</span>
          </a>
        </div>
      )}

      {/* Always-Clickable Bottom-Left Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setNudge(false);
          setOpen((prev) => !prev);
        }}
        className={`pointer-events-auto inline-flex items-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-full bg-[#1C0B50] hover:bg-[#2A1173] text-white border-2 border-[#00AEEF] shadow-xl text-[11px] sm:text-xs font-extrabold uppercase tracking-wider transition-transform cursor-pointer ${
          nudge ? 'animate-bounce border-[#CCFF00] ring-4 ring-[#CCFF00]/30' : ''
        }`}
        aria-label="Help Me — Call or WhatsApp"
      >
        <HelpCircle className="w-4 h-4 text-[#CCFF00] shrink-0" />
        <span>Help Me</span>
      </button>
    </div>
  );
};
