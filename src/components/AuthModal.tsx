import { FormEvent, useState } from "react";
import { Lock, Mail, User, X } from "lucide-react";
import { PublicUser } from "../types/account";
import { AuraMood } from "../types/voice";
import { MOOD_THEMES } from "./VoiceOrb";
import { BrandLogo } from "./BrandLogo";
import { apiUrl } from "../config/api";

interface AuthModalProps {
  isOpen: boolean;
  mood: AuraMood;
  initialMode?: "login" | "register";
  subtitle?: string;
  onClose: () => void;
  onAuthenticated: (user: PublicUser, token: string) => void;
}

export function AuthModal({
  isOpen,
  mood,
  initialMode = "login",
  subtitle,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const theme = MOOD_THEMES[mood];

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = apiUrl(
        mode === "register" ? "/api/auth/register" : "/api/auth/login"
      );
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(mode === "register" ? { name } : {}),
        }),
      });

      const payload = (await res.json()) as {
        user?: PublicUser;
        token?: string;
        error?: string;
      };

      if (!res.ok || !payload.user || !payload.token) {
        throw new Error(payload.error || "Authentication failed.");
      }

      onAuthenticated(payload.user, payload.token);
      setPassword("");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete request."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Email Sign In"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[#0E111A] border border-white/12 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in"
          className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#8E94A8] hover:text-white hover:bg-white/8 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <BrandLogo size="sm" />
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              {mode === "login" ? "ईमेल से लॉगिन करें" : "नया अकाउंट बनाएँ"}
            </h2>
            <p className="text-xs text-[#8E94A8] mt-0.5">
              {subtitle ||
                "अपना सब्सक्रिप्शन और अकाउंट सुरक्षित रखने के लिए साइन इन करें।"}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#080A10] border border-white/8">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
              mode === "login"
                ? "bg-white/12 text-white"
                : "text-[#8E94A8] hover:text-white"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
              mode === "register"
                ? "bg-white/12 text-white"
                : "text-[#8E94A8] hover:text-white"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode === "register" && (
            <div>
              <label className="block text-xs font-medium text-[#B8BECE] mb-1.5">
                Name
              </label>
              <div className="flex items-center gap-2.5 rounded-xl bg-[#141824] border border-white/10 px-3.5 focus-within:border-white/25">
                <User className="w-4 h-4 text-[#7D849B] shrink-0" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="आपका नाम"
                  maxLength={60}
                  className="w-full py-3 bg-transparent text-sm text-white placeholder:text-[#666C80] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#B8BECE] mb-1.5">
              Email Address
            </label>
            <div className="flex items-center gap-2.5 rounded-xl bg-[#141824] border border-white/10 px-3.5 focus-within:border-white/25">
              <Mail className="w-4 h-4 text-[#7D849B] shrink-0" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                autoComplete="email"
                className="w-full py-3 bg-transparent text-sm text-white placeholder:text-[#666C80] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B8BECE] mb-1.5">
              Password
            </label>
            <div className="flex items-center gap-2.5 rounded-xl bg-[#141824] border border-white/10 px-3.5 focus-within:border-white/25">
              <Lock className="w-4 h-4 text-[#7D849B] shrink-0" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="कम से कम 6 अक्षर"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                className="w-full py-3 bg-transparent text-sm text-white placeholder:text-[#666C80] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-[#1C1216] border border-[#FF4D5A]/30 px-3.5 py-2.5 text-xs text-[#FFD2D6]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl text-sm font-semibold text-[#06070B] transition-transform active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: theme.primary }}
          >
            {loading
              ? "प्रतीक्षा करें..."
              : mode === "login"
                ? "लॉगिन करें"
                : "अकाउंट बनाएँ"}
          </button>
        </form>
      </div>
    </div>
  );
}
