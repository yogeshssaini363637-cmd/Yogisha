import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Power,
  AlertCircle,
  X,
  MessageSquare,
  AudioWaveform,
  SquarePen,
  Crown,
  LogIn,
} from "lucide-react";
import { LiveSession } from "./live/LiveSession";
import { executeBrowserToolCall } from "./tools/browserActions";
import { VoiceOrb, MOOD_THEMES } from "./components/VoiceOrb";
import { ActionOverlay } from "./components/ActionOverlay";
import { BrandLogo } from "./components/BrandLogo";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { SideDrawer } from "./components/SideDrawer";
import { AuthModal } from "./components/AuthModal";
import { SubscriptionModal } from "./components/SubscriptionModal";
import { PublicUser } from "./types/account";
import { ChatMessage, ChatThread } from "./types/chat";
import {
  ActionToast,
  ActiveTimer,
  AuraMood,
  SessionState,
  ToolCallItem,
  WebsitePortalAction,
} from "./types/voice";

type ActiveTab = "voice" | "chat";

const STORAGE_KEY = "vesper_chat_threads_v1";

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function loadSavedThreads(): ChatThread[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatThread[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveThreadsSafely(threads: ChatThread[]): void {
  try {
    const compact = threads.slice(0, 30).map((t) => ({
      ...t,
      messages: t.messages.map((m) => ({
        ...m,
        attachments: m.attachments?.map((a) => ({
          ...a,
          data: "",
          previewUrl: undefined,
        })),
      })),
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [drawerOpen, setDrawerOpen] = useState(false);

  // In-memory Bearer session token & authenticated user profile
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);

  const [threads, setThreads] = useState<ChatThread[]>(() => loadSavedThreads());
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<"chat" | "write">("chat");
  const [draftMessages, setDraftMessages] = useState<ChatMessage[]>([]);

  const [sessionState, setSessionState] = useState<SessionState>("disconnected");
  const [isMuted, setIsMuted] = useState(false);
  const [mood, setMood] = useState<AuraMood>("cobalt");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [portals, setPortals] = useState<WebsitePortalAction[]>([]);
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [toasts, setToasts] = useState<ActionToast[]>([]);

  const sessionRef = useRef<LiveSession | null>(null);
  const theme = MOOD_THEMES[mood];

  useEffect(() => {
    saveThreadsSafely(threads);
  }, [threads]);

  const currentMessages = activeThreadId
    ? threads.find((t) => t.id === activeThreadId)?.messages ?? draftMessages
    : draftMessages;

  const handleMessagesChange = useCallback(
    (updater: (prev: ChatMessage[]) => ChatMessage[]) => {
      if (!activeThreadId) {
        setDraftMessages((prevDraft) => {
          const next = updater(prevDraft);
          if (next.length > 0) {
            const firstUser = next.find((m) => m.role === "user");
            const rawTitle =
              firstUser?.text.trim() ||
              firstUser?.attachments?.[0]?.name ||
              "New chat";
            const title =
              rawTitle.length > 42 ? `${rawTitle.slice(0, 42)}…` : rawTitle;
            const newId = `chat-${Date.now()}`;
            setActiveThreadId(newId);
            setThreads((prevThreads) => [
              {
                id: newId,
                title,
                mode: chatMode,
                pinned: false,
                updatedAt: Date.now(),
                messages: next,
              },
              ...prevThreads,
            ]);
          }
          return next;
        });
        return;
      }

      setThreads((prevThreads) =>
        prevThreads.map((t) => {
          if (t.id !== activeThreadId) return t;
          const nextMessages = updater(t.messages);
          return {
            ...t,
            updatedAt: Date.now(),
            messages: nextMessages,
          };
        })
      );
    },
    [activeThreadId, chatMode]
  );

  const handleNewChat = useCallback((mode: "chat" | "write" = "chat") => {
    setActiveThreadId(null);
    setDraftMessages([]);
    setChatMode(mode);
    setActiveTab("chat");
  }, []);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      const target = threads.find((t) => t.id === threadId);
      if (!target) return;
      setActiveThreadId(threadId);
      setDraftMessages([]);
      setChatMode(target.mode);
      setActiveTab("chat");
    },
    [threads]
  );

  const handleTogglePinThread = useCallback((threadId: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, pinned: !t.pinned } : t))
    );
  }, []);

  const handleDeleteThread = useCallback(
    (threadId: string) => {
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setDraftMessages([]);
      }
    },
    [activeThreadId]
  );

  const pushToast = useCallback((toast: Omit<ActionToast, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const handleToolCalls = useCallback(
    async (calls: ToolCallItem[]) => {
      const results = await Promise.all(
        calls.map((call) =>
          executeBrowserToolCall(call, {
            onOpenWebsite: (url, label) => {
              const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
              setPortals((prev) => [
                { id, url, label, createdAt: Date.now() },
                ...prev.slice(0, 2),
              ]);
            },
            onStartTimer: (seconds, label) => {
              const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
              setTimers((prev) => [
                {
                  id,
                  label,
                  totalSeconds: seconds,
                  remainingSeconds: seconds,
                  completed: false,
                },
                ...prev.slice(0, 1),
              ]);
            },
            onChangeMood: (nextMood) => {
              setMood(nextMood);
              pushToast({
                kind: "mood",
                title: "Mood shifted",
                detail: `Switched visual aura to ${nextMood}`,
              });
            },
            onCopiedToClipboard: (label, preview) => {
              pushToast({
                kind: "clipboard",
                title: label,
                detail: preview,
              });
            },
            onOpenSubscriptions: () => {
              setSubscriptionModalOpen(true);
            },
            onOpenAuth: () => {
              setAuthModalOpen(true);
            },
          })
        )
      );
      return results;
    },
    [pushToast]
  );

  useEffect(() => {
    const session = new LiveSession({
      onStateChange: (nextState) => {
        setSessionState(nextState);
        if (nextState === "disconnected") {
          setIsMuted(false);
        }
      },
      onToolCalls: handleToolCalls,
      onSubscriptionUpdated: (updatedUser) => {
        setCurrentUser(updatedUser);
        if (updatedUser.subscription.status === "suspended") {
          setErrorMessage(
            updatedUser.subscription.revokedReason ||
              "हिंदू धर्म के प्रति अपमानजनक भाषा के कारण आपका सब्सक्रिप्शन बंद कर दिया गया है।"
          );
        }
      },
      onError: (message) => {
        setErrorMessage(message);
      },
    });
    sessionRef.current = session;

    return () => {
      session.disconnect();
      sessionRef.current = null;
    };
  }, [handleToolCalls]);

  useEffect(() => {
    if (sessionState === "disconnected" || sessionState === "connecting") {
      if (sessionState === "disconnected") {
        setElapsedSeconds(0);
      }
      return;
    }

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => window.clearInterval(interval);
  }, [sessionState]);

  useEffect(() => {
    if (timers.every((t) => t.completed)) return;

    const interval = window.setInterval(() => {
      setTimers((prev) =>
        prev.map((timer) => {
          if (timer.completed) return timer;
          if (timer.remainingSeconds <= 1) {
            sessionRef.current?.playTimerChime();
            return { ...timer, remainingSeconds: 0, completed: true };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        })
      );
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timers]);

  const handleTogglePower = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;

    setErrorMessage(null);
    if (sessionState === "disconnected") {
      await session.connect(authToken);
    } else {
      session.disconnect();
    }
  }, [authToken, sessionState]);

  const handleToggleMute = useCallback(() => {
    const session = sessionRef.current;
    if (!session || sessionState === "disconnected") return;
    const nextMuted = !isMuted;
    session.setMuted(nextMuted);
    setIsMuted(nextMuted);
  }, [isMuted, sessionState]);

  const handleStartVoiceFromChat = useCallback(() => {
    setActiveTab("voice");
    if (sessionState === "disconnected") {
      void sessionRef.current?.connect(authToken);
    }
  }, [authToken, sessionState]);

  const getVisualizationLevels = useCallback(() => {
    return (
      sessionRef.current?.getVisualizationLevels() ?? {
        inputLevel: 0,
        outputLevel: 0,
        spectrum: new Uint8Array(64),
      }
    );
  }, []);

  const isConnected = sessionState !== "disconnected";
  const planId = currentUser?.subscription.planId ?? "free";

  return (
    <div className="relative flex flex-col w-full h-[100dvh] bg-[#060A14] text-[#F4F7FC] overflow-hidden select-none">
      {/* Slide-out Navigation Drawer */}
      <SideDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        threads={threads}
        activeThreadId={activeThreadId}
        mood={mood}
        currentUser={currentUser}
        onSelectMood={setMood}
        onSelectThread={handleSelectThread}
        onNewChat={handleNewChat}
        onTogglePinThread={handleTogglePinThread}
        onDeleteThread={handleDeleteThread}
        onStartVoice={handleStartVoiceFromChat}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenSubscriptions={() => setSubscriptionModalOpen(true)}
        onSignOut={() => {
          setAuthToken(null);
          setCurrentUser(null);
        }}
      />

      {/* Email Sign In / Register Modal */}
      <AuthModal
        isOpen={authModalOpen}
        mood={mood}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user, token) => {
          setCurrentUser(user);
          setAuthToken(token);
        }}
      />

      {/* Subscription Plans & UPI Checkout Modal */}
      <SubscriptionModal
        isOpen={subscriptionModalOpen}
        mood={mood}
        currentUser={currentUser}
        authToken={authToken}
        onClose={() => setSubscriptionModalOpen(false)}
        onRequireLogin={() => {
          setSubscriptionModalOpen(false);
          setAuthModalOpen(true);
        }}
        onSubscriptionUpdated={(updatedUser) => {
          setCurrentUser(updatedUser);
        }}
      />

      {/* Subtle atmospheric radial backdrop */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          background: isConnected
            ? `radial-gradient(circle at 50% 45%, ${theme.surfaceTint} 0%, rgba(6, 10, 20, 0) 64%)`
            : "radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.09) 0%, rgba(6, 10, 20, 0) 62%)",
        }}
      />

      {/* Screenshot-1 Minimal Header with Menu, Upgrade/Subscription & Email Login */}
      <header className="relative z-20 flex items-center justify-between gap-2.5 px-4 sm:px-8 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu and chat history"
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex flex-col items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <span className="w-4 h-[1.75px] bg-white rounded-full" />
            <span className="w-3 h-[1.75px] bg-white rounded-full -translate-x-0.5" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-semibold tracking-tight text-[#F4F7FC] whitespace-nowrap">
              Yogisha
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSubscriptionModalOpen(true)}
            className="min-h-[38px] px-3.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/10 flex items-center gap-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Crown className="w-3.5 h-3.5" style={{ color: theme.secondary }} />
            <span>
              {currentUser?.subscription.status === "suspended"
                ? "Suspended"
                : planId === "free"
                  ? "Subscribe"
                  : planId.toUpperCase()}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!currentUser ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Email Login"
              className="min-h-[44px] px-3.5 rounded-full bg-white/8 hover:bg-white/14 flex items-center gap-1.5 text-xs font-medium text-[#E2E6F2] hover:text-white transition-colors whitespace-nowrap"
            >
              <LogIn className="w-4 h-4" />
              <span className="hidden sm:inline">Login</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSubscriptionModalOpen(true)}
              aria-label="Account and plan"
              className="min-h-[44px] px-3 rounded-full bg-white/8 hover:bg-white/14 flex items-center gap-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <span
                className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-[#06070B]"
                style={{ backgroundColor: theme.secondary }}
              >
                {currentUser.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden sm:inline max-w-[90px] truncate">
                {currentUser.name}
              </span>
            </button>
          )}

          {activeTab === "chat" && currentMessages.length > 0 && (
            <button
              type="button"
              onClick={() => handleNewChat("chat")}
              aria-label="Start new chat"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-[#E2E6F2] hover:text-white transition-colors"
            >
              <SquarePen className="w-[18px] h-[18px]" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setActiveTab((prev) => (prev === "chat" ? "voice" : "chat"))
            }
            aria-label={
              activeTab === "chat" ? "Switch to Hindi Voice" : "Switch to Chat"
            }
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-[#E2E6F2] hover:text-white transition-colors"
          >
            {activeTab === "chat" ? (
              <AudioWaveform className="w-[18px] h-[18px]" />
            ) : (
              <MessageSquare className="w-[18px] h-[18px]" />
            )}
          </button>
        </div>
      </header>

      {/* Browser Action Overlay (Portals, Timers, Confirmations) */}
      <ActionOverlay
        portals={portals}
        timers={timers}
        toasts={toasts}
        mood={mood}
        onDismissPortal={(id) =>
          setPortals((prev) => prev.filter((item) => item.id !== id))
        }
        onDismissTimer={(id) =>
          setTimers((prev) => prev.filter((item) => item.id !== id))
        }
      />

      {/* Error Banner */}
      {errorMessage && activeTab === "voice" && (
        <div className="relative z-30 mx-auto mt-2 max-w-md px-4 w-full">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#1C1216] border border-[#FF4D5A]/30 px-4 py-3 text-sm text-[#FFD2D6]">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-[#FF4D5A]" />
              <span className="text-xs sm:text-sm leading-snug">
                {errorMessage}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#FF9EA6] hover:text-white transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {activeTab === "voice" ? (
        <>
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center min-h-0">
            <VoiceOrb
              sessionState={sessionState}
              mood={mood}
              isMuted={isMuted}
              getLevels={getVisualizationLevels}
            />
          </main>

          <footer className="relative z-20 flex flex-col items-center justify-center px-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-2">
            <div className="flex items-center justify-center gap-6">
              {isConnected && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                  className={`min-h-[52px] min-w-[52px] rounded-full flex items-center justify-center border transition-all duration-200 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    isMuted
                      ? "bg-white/15 border-white/25 text-white"
                      : "bg-[#11141E] border-white/12 text-[#B8BECE] hover:text-white hover:border-white/25"
                  }`}
                >
                  {isMuted ? (
                    <MicOff className="w-5 h-5" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleTogglePower}
                aria-label={
                  isConnected ? "End voice session" : "Start voice session"
                }
                className="relative group min-h-[76px] min-w-[76px] rounded-full flex items-center justify-center transition-transform duration-200 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                style={{
                  backgroundColor: isConnected ? "#141722" : theme.primary,
                  border: isConnected
                    ? `1.5px solid ${theme.primary}`
                    : "1.5px solid rgba(255,255,255,0.2)",
                  boxShadow: isConnected
                    ? `0 0 36px ${theme.glow}`
                    : `0 12px 36px ${theme.glow}`,
                }}
              >
                {sessionState === "connecting" ? (
                  <div
                    className="w-7 h-7 rounded-full border-2 border-t-transparent animate-spin"
                    style={{
                      borderColor: `${theme.secondary} transparent ${theme.secondary} ${theme.secondary}`,
                    }}
                  />
                ) : isConnected ? (
                  <Power
                    className="w-7 h-7 transition-colors"
                    style={{ color: theme.primary }}
                  />
                ) : (
                  <Mic className="w-7 h-7 text-[#06070B]" />
                )}
              </button>
            </div>

            <p className="mt-3.5 text-xs text-[#6E7488] tracking-wide">
              {sessionState === "disconnected"
                ? "Tap to connect"
                : sessionState === "connecting"
                  ? "Connecting..."
                  : "Tap power to end"}
            </p>
          </footer>
        </>
      ) : (
        <ChatWorkspace
          mood={mood}
          chatMode={chatMode}
          authToken={authToken}
          onChatModeChange={setChatMode}
          messages={currentMessages}
          onMessagesChange={handleMessagesChange}
          onStartVoice={handleStartVoiceFromChat}
          onSubscriptionUpdated={(updatedUser) => setCurrentUser(updatedUser)}
        />
      )}
    </div>
  );
}
