import { FormEvent, useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import {
  PlanDefinition,
  PlanId,
  PublicUser,
  UpiOrder,
} from "../types/account";
import { AuraMood } from "../types/voice";
import { MOOD_THEMES } from "./VoiceOrb";
import { apiUrl } from "../config/api";

interface SubscriptionModalProps {
  isOpen: boolean;
  mood: AuraMood;
  currentUser: PublicUser | null;
  authToken: string | null;
  onClose: () => void;
  onRequireLogin: () => void;
  onSubscriptionUpdated: (user: PublicUser) => void;
}

const FALLBACK_PLANS: PlanDefinition[] = [
  {
    id: "free",
    name: "Free",
    priceInr: 0,
    durationDays: 0,
    tagline: "Everyday Hindi voice & instant chat",
    features: [
      "Real-time Hindi Voice companion",
      "Instant Q&A chat & Write Studio",
      "Camera, Photos, Video & File analysis",
    ],
  },
  {
    id: "plus",
    name: "Plus",
    priceInr: 199,
    durationDays: 30,
    tagline: "Faster priority & smart web plugins",
    features: [
      "Everything in Free",
      "Priority low-latency response lane",
      "Live Web Search plugins & Think Harder",
      "Unlimited saved chat history & pins",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    priceInr: 499,
    durationDays: 30,
    tagline: "Full power workspace & deep context",
    features: [
      "Everything in Plus",
      "Extended multi-turn reasoning & files",
      "All custom Aura themes & early features",
      "Priority UPI billing & invoice history",
    ],
  },
];

export function SubscriptionModal({
  isOpen,
  mood,
  currentUser,
  authToken,
  onClose,
  onRequireLogin,
  onSubscriptionUpdated,
}: SubscriptionModalProps) {
  const [plans, setPlans] = useState<PlanDefinition[]>(FALLBACK_PLANS);
  const [activeOrder, setActiveOrder] = useState<UpiOrder | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [loadingPlan, setLoadingPlan] = useState<PlanId | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const theme = MOOD_THEMES[mood];
  const currentPlanId = currentUser?.subscription.planId ?? "free";
  const isSuspended = currentUser?.subscription.status === "suspended";

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    fetch(apiUrl("/api/subscriptions/plans"))
      .then((r) => r.json())
      .then((data: { plans?: PlanDefinition[] }) => {
        if (Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans);
        }
      })
      .catch(() => {
        // Use fallback plan list
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartUpiCheckout = async (planId: Exclude<PlanId, "free">) => {
    if (!currentUser || !authToken) {
      onRequireLogin();
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setLoadingPlan(planId);

    try {
      const res = await fetch(apiUrl("/api/subscriptions/create-order"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ planId }),
      });

      const payload = (await res.json()) as {
        order?: UpiOrder;
        qrDataUrl?: string;
        error?: string;
      };

      if (!res.ok || !payload.order || !payload.qrDataUrl) {
        throw new Error(payload.error || "Could not create UPI checkout.");
      }

      setActiveOrder(payload.order);
      setQrDataUrl(payload.qrDataUrl);
      setUtrInput("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initialize UPI order."
      );
    } finally {
      setLoadingPlan(null);
    }
  };

  const handleConfirmUtr = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeOrder || !authToken) return;

    setError(null);
    setConfirming(true);

    try {
      const res = await fetch(apiUrl("/api/subscriptions/confirm"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          orderId: activeOrder.id,
          utr: utrInput,
        }),
      });

      const payload = (await res.json()) as {
        user?: PublicUser;
        order?: UpiOrder;
        error?: string;
      };

      if (!res.ok || !payload.user) {
        throw new Error(payload.error || "Could not verify UTR.");
      }

      onSubscriptionUpdated(payload.user);
      setSuccessMsg(
        `बधाई हो! आपका ${activeOrder.planId.toUpperCase()} प्लान सक्रिय हो गया है।`
      );
      setActiveOrder(null);
      setQrDataUrl(null);
      setUtrInput("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "UTR verification failed."
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleCopyUpiId = async () => {
    if (!activeOrder) return;
    try {
      await navigator.clipboard.writeText(activeOrder.upiId);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Subscription plans and UPI checkout"
    >
      <div className="relative w-full max-w-3xl rounded-3xl bg-[#0D1018] border border-white/12 p-5 sm:p-7 shadow-2xl my-auto max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {activeOrder && (
              <button
                type="button"
                onClick={() => {
                  setActiveOrder(null);
                  setQrDataUrl(null);
                  setError(null);
                }}
                aria-label="Back to plans"
                className="min-h-[40px] min-w-[40px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-white transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-white">
                {activeOrder ? "UPI से पेमेंट करें" : "Yogisha सब्सक्रिप्शन प्लान"}
              </h2>
              <p className="text-xs sm:text-sm text-[#8E94A8] mt-0.5">
                {activeOrder
                  ? "GPay, PhonePe, Paytm या BHIM से QR स्कैन करें या UPI ऐप खोलें"
                  : currentUser
                    ? `अकाउंट: ${currentUser.email} · वर्तमान प्लान: ${isSuspended ? "बंद (SUSPENDED)" : currentPlanId.toUpperCase()}`
                    : "सब्सक्रिप्शन खरीदने के लिए ईमेल से लॉगिन करें और UPI से पेमेंट करें"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription modal"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#8E94A8] hover:text-white hover:bg-white/8 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {successMsg && (
          <div className="mt-4 rounded-2xl bg-[#0E241C] border border-[#22D39A]/35 px-4 py-3 text-sm text-[#B7F7DE] flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#22D39A] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {isSuspended && (
          <div className="mt-4 rounded-2xl bg-[#1C1216] border border-[#FF4D5A]/40 px-4 py-3 text-xs sm:text-sm text-[#FFD2D6]">
            {currentUser?.subscription.revokedReason ||
              "हिंदू धर्म के प्रति अपमानजनक भाषा के कारण आपका सब्सक्रिप्शन बंद कर दिया गया है।"}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-2xl bg-[#1C1216] border border-[#FF4D5A]/30 px-4 py-3 text-xs sm:text-sm text-[#FFD2D6]">
            {error}
          </div>
        )}

        {activeOrder && qrDataUrl ? (
          /* Step 2: UPI Payment QR & UTR Verification */
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div className="flex flex-col items-center text-center rounded-2xl bg-[#121622] border border-white/10 p-5">
              <div className="p-3 rounded-2xl bg-white shadow-lg">
                <img
                  src={qrDataUrl}
                  alt="UPI Payment QR Code"
                  className="w-48 h-48 block"
                />
              </div>

              <p className="mt-4 font-mono-tabular text-2xl font-bold text-white">
                ₹{activeOrder.amountInr}
              </p>
              <p className="mt-0.5 text-xs text-[#8E94A8]">
                {activeOrder.merchantName} · Ref {activeOrder.txnRef}
              </p>

              <div className="mt-4 w-full space-y-2.5">
                <a
                  href={activeOrder.upiUri}
                  className="w-full min-h-[46px] px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold text-[#06070B] transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: theme.primary }}
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Pay ₹{activeOrder.amountInr} via UPI App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyUpiId}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 flex items-center justify-between gap-2 text-xs text-[#E2E6F2] transition-colors"
                >
                  <span className="font-mono-tabular truncate">
                    {activeOrder.upiId}
                  </span>
                  <span className="flex items-center gap-1 shrink-0 font-medium">
                    {copiedUpi ? (
                      <>
                        <Check className="w-3.5 h-3.5" style={{ color: theme.secondary }} />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy UPI</span>
                      </>
                    )}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4">
              <div className="rounded-2xl bg-[#121622] border border-white/10 p-5">
                <h3 className="text-sm font-semibold text-white">
                  पेमेंट पूरा करने के बाद कन्फ़र्म करें
                </h3>
                <p className="mt-1.5 text-xs text-[#9AA0B4] leading-relaxed">
                  अपने UPI ऐप (GPay, PhonePe, Paytm, BHIM) से पेमेंट करने के बाद वहाँ मिला 12-अंकों का UTR / Transaction Reference नंबर नीचे डालें।
                </p>

                {activeOrder.isDemoVpa && (
                  <p className="mt-3 text-xs text-[#F5B951] leading-relaxed">
                    नोट: अभी डिफ़ॉल्ट प्रीव्यू UPI ID सक्रिय है। लाइव मर्चेंट पेमेंट के लिए Settings &gt; Secrets में MERCHANT_UPI_ID सेट करें।
                  </p>
                )}

                <form onSubmit={handleConfirmUtr} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#B8BECE] mb-1.5">
                      UTR / UPI Reference Number
                    </label>
                    <input
                      type="text"
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="उदाहरण: 435219804512"
                      className="w-full rounded-xl bg-[#0A0C12] border border-white/12 px-3.5 py-3 text-sm font-mono-tabular text-white placeholder:text-[#666C80] focus:outline-none focus:border-white/30"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={confirming || utrInput.trim().length < 8}
                    className="w-full min-h-[46px] rounded-xl text-sm font-semibold text-[#06070B] transition-transform active:scale-[0.98] disabled:opacity-45"
                    style={{ backgroundColor: theme.secondary }}
                  >
                    {confirming ? "जाँच हो रही है..." : "Verify & Activate Plan"}
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : (
          /* Step 1: Plans Grid */
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const isCurrent = currentPlanId === plan.id;
              const isHighlighted = plan.id === "plus";

              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl p-5 border transition-colors ${
                    isHighlighted
                      ? "bg-[#131724] border-white/25"
                      : "bg-[#10131C] border-white/10"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-semibold text-white">
                        {plan.name}
                      </h3>
                      {isCurrent && (
                        <span
                          className="text-xs font-medium"
                          style={{ color: theme.secondary }}
                        >
                          Current
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="font-mono-tabular text-2xl font-bold text-white">
                        ₹{plan.priceInr}
                      </span>
                      <span className="text-xs text-[#8E94A8]">
                        {plan.priceInr > 0 ? "/ month" : "forever"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-[#9AA0B4]">
                      {plan.tagline}
                    </p>

                    <ul className="mt-4 space-y-2">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-xs text-[#D5D9E8] leading-relaxed"
                        >
                          <Check
                            className="w-3.5 h-3.5 mt-0.5 shrink-0"
                            style={{ color: theme.secondary }}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 pt-4 border-t border-white/8">
                    {plan.id === "free" ? (
                      <button
                        type="button"
                        onClick={onClose}
                        className="w-full min-h-[44px] rounded-xl bg-white/8 text-xs font-medium text-[#D5D9E8] hover:bg-white/12 transition-colors"
                      >
                        {isCurrent ? "Active Plan" : "Included Free"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={loadingPlan === plan.id || isSuspended}
                        onClick={() =>
                          void handleStartUpiCheckout(
                            plan.id as Exclude<PlanId, "free">
                          )
                        }
                        className="w-full min-h-[46px] rounded-xl text-xs font-semibold text-[#06070B] transition-transform active:scale-[0.98] disabled:opacity-50"
                        style={{
                          backgroundColor: isHighlighted
                            ? theme.primary
                            : theme.secondary,
                        }}
                      >
                        {isSuspended
                          ? "Subscription Suspended"
                          : loadingPlan === plan.id
                            ? "Loading UPI..."
                            : !currentUser
                              ? `Login & Pay ₹${plan.priceInr} (UPI)`
                              : isCurrent
                                ? `Renew ₹${plan.priceInr} via UPI`
                                : `Pay ₹${plan.priceInr} via UPI`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
