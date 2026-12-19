import { useEffect, useRef } from "react";
import { AuraMood, SessionState } from "../types/voice";

export interface MoodTheme {
  primary: string;
  secondary: string;
  glow: string;
  surfaceTint: string;
}

export const MOOD_THEMES: Record<AuraMood, MoodTheme> = {
  crimson: {
    primary: "#FF4D5A",
    secondary: "#FF8E6E",
    glow: "rgba(255, 77, 90, 0.38)",
    surfaceTint: "rgba(255, 77, 90, 0.08)",
  },
  cobalt: {
    primary: "#38BDF8",
    secondary: "#7DD3FC",
    glow: "rgba(56, 189, 248, 0.42)",
    surfaceTint: "rgba(56, 189, 248, 0.11)",
  },
  emerald: {
    primary: "#22D39A",
    secondary: "#7AEFC8",
    glow: "rgba(34, 211, 154, 0.34)",
    surfaceTint: "rgba(34, 211, 154, 0.08)",
  },
  champagne: {
    primary: "#F5B951",
    secondary: "#FDE29C",
    glow: "rgba(245, 185, 81, 0.34)",
    surfaceTint: "rgba(245, 185, 81, 0.08)",
  },
};

interface VoiceOrbProps {
  sessionState: SessionState;
  mood: AuraMood;
  isMuted: boolean;
  getLevels: () => {
    inputLevel: number;
    outputLevel: number;
    spectrum: Uint8Array;
  };
}

export function VoiceOrb({
  sessionState,
  mood,
  isMuted,
  getLevels,
}: VoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = MOOD_THEMES[mood];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let rafId = 0;
    let smoothedAmp = 0;
    let phase = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      const cx = width / 2;
      const cy = height / 2;
      const minDim = Math.min(width, height);
      const baseRadius = minDim * 0.23;

      ctx.clearRect(0, 0, width, height);

      const { inputLevel, outputLevel, spectrum } = getLevels();
      const targetAmp =
        sessionState === "speaking"
          ? Math.max(0.18, outputLevel * 1.9)
          : sessionState === "listening" && !isMuted
            ? Math.max(0.06, inputLevel * 1.7)
            : sessionState === "connecting"
              ? 0.14
              : 0.03;

      smoothedAmp += (targetAmp - smoothedAmp) * 0.16;
      phase += sessionState === "speaking" ? 0.045 : 0.02;

      // Ambient core aura
      const auraRadius = baseRadius * (1.75 + smoothedAmp * 0.9);
      const auraGrad = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.25,
        cx,
        cy,
        auraRadius
      );
      auraGrad.addColorStop(
        0,
        sessionState === "disconnected"
          ? "rgba(255, 255, 255, 0.06)"
          : theme.glow
      );
      auraGrad.addColorStop(0.55, theme.surfaceTint);
      auraGrad.addColorStop(1, "rgba(6, 7, 11, 0)");

      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
      ctx.fill();

      // Radial harmonic waveform bars
      const barCount = 64;
      const innerR = baseRadius * 1.06;
      const maxBarLen = minDim * 0.14;

      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const binIndex = Math.floor((i / barCount) * Math.min(40, spectrum.length));
        const specNorm = spectrum.length > 0 ? spectrum[binIndex] / 255 : 0;

        let waveFactor = 0;
        if (!prefersReducedMotion) {
          if (sessionState === "connecting") {
            waveFactor =
              0.25 + 0.22 * Math.sin(phase * 2.5 + i * 0.35);
          } else if (sessionState === "speaking") {
            waveFactor =
              Math.max(
                specNorm * 0.95,
                smoothedAmp * (0.4 + 0.4 * Math.sin(phase * 2 + i * 0.45))
              );
          } else if (sessionState === "listening") {
            waveFactor = isMuted
              ? 0.04
              : Math.max(
                  specNorm * 0.85,
                  0.06 + smoothedAmp * 0.55 * (0.6 + 0.4 * Math.sin(phase + i * 0.25))
                );
          } else {
            waveFactor = 0.035 + 0.02 * Math.sin(phase * 0.6 + i * 0.2);
          }
        } else {
          waveFactor = sessionState === "disconnected" ? 0.04 : 0.18 + specNorm * 0.5;
        }

        const barLen = 3 + waveFactor * maxBarLen;
        const x1 = cx + Math.cos(angle) * innerR;
        const y1 = cy + Math.sin(angle) * innerR;
        const x2 = cx + Math.cos(angle) * (innerR + barLen);
        const y2 = cy + Math.sin(angle) * (innerR + barLen);

        ctx.strokeStyle =
          sessionState === "disconnected"
            ? "rgba(255, 255, 255, 0.14)"
            : sessionState === "speaking"
              ? theme.secondary
              : theme.primary;
        ctx.globalAlpha =
          sessionState === "disconnected"
            ? 0.45
            : 0.35 + Math.min(0.65, waveFactor * 1.2);
        ctx.lineWidth = minDim < 320 ? 2 : 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;

      // Central core sphere
      const coreScale = 1 + smoothedAmp * 0.16;
      const coreR = baseRadius * 0.82 * coreScale;

      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.28,
        cy - coreR * 0.28,
        coreR * 0.08,
        cx,
        cy,
        coreR
      );

      if (sessionState === "disconnected") {
        coreGrad.addColorStop(0, "#232634");
        coreGrad.addColorStop(0.65, "#11131C");
        coreGrad.addColorStop(1, "#090A10");
      } else {
        coreGrad.addColorStop(0, "#FFFFFF");
        coreGrad.addColorStop(0.22, theme.secondary);
        coreGrad.addColorStop(0.7, theme.primary);
        coreGrad.addColorStop(1, "#120B12");
      }

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Hairline orbital ring
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 0.96, 0, Math.PI * 2);
      ctx.strokeStyle =
        sessionState === "disconnected"
          ? "rgba(255, 255, 255, 0.08)"
          : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [sessionState, mood, isMuted, getLevels, theme]);

  const visualLabel =
    sessionState === "disconnected"
      ? "Idle"
      : sessionState === "connecting"
        ? "Connecting"
        : sessionState === "speaking"
          ? "Speaking"
          : isMuted
            ? "Mic Muted"
            : "Listening";

  const subCaption =
    sessionState === "disconnected"
      ? "Tap the mic below when you're ready to talk."
      : sessionState === "connecting"
        ? "Warming up the audio stream..."
        : sessionState === "speaking"
          ? "Interrupt anytime — I can keep up."
          : isMuted
            ? "Unmute your mic whenever you want to jump back in."
            : "Go ahead, I'm all ears.";

  return (
    <div className="relative flex flex-col items-center justify-center w-full flex-1 min-h-0 px-4">
      <div className="relative flex items-center justify-center w-[min(78vw,340px)] h-[min(78vw,340px)] sm:w-[380px] sm:h-[380px] lg:w-[440px] lg:h-[440px]">
        {sessionState === "listening" && !isMuted && (
          <div
            className="pointer-events-none absolute inset-10 rounded-full border animate-ring-expand"
            style={{ borderColor: theme.primary }}
          />
        )}

        {sessionState === "connecting" && (
          <div
            className="pointer-events-none absolute inset-12 rounded-full border border-dashed animate-spin-slow opacity-50"
            style={{ borderColor: theme.secondary }}
          />
        )}

        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-label={`Yogisha voice state: ${visualLabel}`}
        />
      </div>

      <div className="mt-2 sm:mt-4 text-center max-w-md px-4">
        <p
          className="font-display text-xl sm:text-2xl font-semibold tracking-tight transition-colors duration-200"
          style={{
            color:
              sessionState === "disconnected" ? "#E2E5EE" : theme.secondary,
          }}
        >
          {visualLabel}
        </p>
        <p className="mt-1.5 text-sm text-[#9499AB] leading-relaxed">
          {subCaption}
        </p>
      </div>
    </div>
  );
}
