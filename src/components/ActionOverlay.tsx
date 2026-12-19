import { Check, Clock, ExternalLink, Palette, X } from "lucide-react";
import {
  ActionToast,
  ActiveTimer,
  AuraMood,
  WebsitePortalAction,
} from "../types/voice";
import { MOOD_THEMES } from "./VoiceOrb";

interface ActionOverlayProps {
  portals: WebsitePortalAction[];
  timers: ActiveTimer[];
  toasts: ActionToast[];
  mood: AuraMood;
  onDismissPortal: (id: string) => void;
  onDismissTimer: (id: string) => void;
}

function formatTimerClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) {
    return `${hrs}:${String(remMins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(remMins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ActionOverlay({
  portals,
  timers,
  toasts,
  mood,
  onDismissPortal,
  onDismissTimer,
}: ActionOverlayProps) {
  const theme = MOOD_THEMES[mood];
  const hasItems = portals.length > 0 || timers.length > 0 || toasts.length > 0;

  if (!hasItems) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-30 flex flex-col items-center gap-2.5 px-4 sm:px-6">
      <div className="w-full max-w-md flex flex-col gap-2.5">
        {portals.map((portal) => (
          <div
            key={portal.id}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-[#10131C]/90 backdrop-blur-xl border border-white/10 px-4 py-3 shadow-2xl"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#F4F5F8] truncate">
                {portal.label}
              </p>
              <p className="text-xs text-[#8E94A8] truncate mt-0.5">
                {portal.url.replace(/^https?:\/\//, "")}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={portal.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold text-[#06070B] transition-transform active:scale-[0.97] whitespace-nowrap"
                style={{ backgroundColor: theme.secondary }}
              >
                <span>Open</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => onDismissPortal(portal.id)}
                aria-label={`Dismiss ${portal.label}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8E94A8] hover:text-white hover:bg-white/5 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {timers.map((timer) => (
          <div
            key={timer.id}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-2xl bg-[#10131C]/90 backdrop-blur-xl border border-white/10 px-4 py-3 shadow-2xl"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: theme.surfaceTint, color: theme.secondary }}
              >
                <Clock className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#F4F5F8] truncate">
                  {timer.label}
                </p>
                <p className="text-xs text-[#8E94A8]">
                  {timer.completed ? "Time's up" : "Running timer"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className="font-mono-tabular text-lg font-medium tracking-tight"
                style={{
                  color: timer.completed ? theme.primary : "#F4F5F8",
                }}
              >
                {formatTimerClock(timer.remainingSeconds)}
              </span>
              <button
                type="button"
                onClick={() => onDismissTimer(timer.id)}
                aria-label={`Dismiss timer ${timer.label}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8E94A8] hover:text-white hover:bg-white/5 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-[#10131C]/90 backdrop-blur-xl border border-white/10 px-4 py-2.5 shadow-xl"
          >
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: theme.surfaceTint, color: theme.secondary }}
            >
              {toast.kind === "mood" ? (
                <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F4F5F8] truncate">
                {toast.title}
              </p>
              <p className="text-xs text-[#8E94A8] truncate">{toast.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
