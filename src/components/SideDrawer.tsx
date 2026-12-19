import { useMemo, useState } from "react";
import {
  AudioWaveform,
  Crown,
  FolderOpen,
  LogIn,
  LogOut,
  MessageSquare,
  PenLine,
  Pin,
  Search,
  Settings,
  SlidersHorizontal,
  SquarePen,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { PublicUser } from "../types/account";
import { ChatThread } from "../types/chat";
import { AuraMood } from "../types/voice";
import { MOOD_THEMES } from "./VoiceOrb";
import { BrandLogo } from "./BrandLogo";

interface SideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  threads: ChatThread[];
  activeThreadId: string | null;
  mood: AuraMood;
  currentUser: PublicUser | null;
  onSelectMood: (mood: AuraMood) => void;
  onSelectThread: (threadId: string) => void;
  onNewChat: (mode?: "chat" | "write") => void;
  onTogglePinThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onStartVoice: () => void;
  onOpenAuth: () => void;
  onOpenSubscriptions: () => void;
  onSignOut: () => void;
}

const MOOD_LABELS: Array<{ id: AuraMood; label: string }> = [
  { id: "crimson", label: "Crimson" },
  { id: "cobalt", label: "Cobalt" },
  { id: "emerald", label: "Emerald" },
  { id: "champagne", label: "Champagne" },
];

export function SideDrawer({
  isOpen,
  onClose,
  threads,
  activeThreadId,
  mood,
  currentUser,
  onSelectMood,
  onSelectThread,
  onNewChat,
  onTogglePinThread,
  onDeleteThread,
  onStartVoice,
  onOpenAuth,
  onOpenSubscriptions,
  onSignOut,
}: SideDrawerProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const theme = MOOD_THEMES[mood];

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (libraryFilter) {
        const hasMedia = t.messages.some(
          (m) => m.attachments && m.attachments.length > 0
        );
        if (!hasMedia) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.text.toLowerCase().includes(q))
      );
    });
  }, [libraryFilter, searchQuery, threads]);

  const pinnedThreads = filteredThreads.filter((t) => t.pinned);
  const recentThreads = filteredThreads.filter((t) => !t.pinned);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-sm transition-opacity"
      />

      {/* Left Slide-Out Drawer */}
      <aside
        className="relative z-10 flex flex-col w-[84%] max-w-[330px] h-full bg-[#0C0E15] border-r border-white/10 shadow-2xl"
        aria-label="Navigation menu"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-semibold text-white tracking-tight truncate">
              Yogisha
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                setSearchQuery("");
              }}
              aria-label="Search chats"
              className={`min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center transition-colors ${
                searchOpen
                  ? "bg-white/16 text-white"
                  : "bg-white/8 text-[#C7CCE0] hover:text-white hover:bg-white/12"
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="min-h-[42px] min-w-[42px] rounded-full bg-white/8 text-[#C7CCE0] hover:text-white hover:bg-white/12 flex items-center justify-center transition-colors sm:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Search Box */}
        {searchOpen && (
          <div className="px-4 pb-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="चैट खोजें..."
              autoFocus
              className="w-full rounded-xl bg-[#141723] border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-[#6E7488] focus:outline-none focus:border-white/25"
            />
          </div>
        )}

        {/* Scrollable Navigation + History */}
        <div className="flex-1 overflow-y-auto px-3 py-1 space-y-5 min-h-0">
          {/* Account & Subscription Card */}
          <div className="mx-1 rounded-2xl bg-[#121520] border border-white/10 p-3 space-y-2.5">
            {currentUser ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[#06070B]"
                      style={{ backgroundColor: theme.secondary }}
                    >
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {currentUser.name}
                      </p>
                      <p className="text-[11px] text-[#8E94A8] truncate">
                        {currentUser.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Sign out"
                    className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#8E94A8] hover:text-white hover:bg-white/8 transition-colors shrink-0"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscriptions();
                  }}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-white/8 hover:bg-white/12 flex items-center justify-between text-xs font-medium text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Crown className="w-3.5 h-3.5" style={{ color: theme.secondary }} />
                    <span>Plan: {currentUser.subscription.planId.toUpperCase()}</span>
                  </span>
                  <span style={{ color: theme.secondary }}>Manage · UPI</span>
                </button>
              </>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/16 flex items-center gap-2.5 text-xs font-semibold text-white transition-colors"
                >
                  <LogIn className="w-4 h-4" style={{ color: theme.secondary }} />
                  <span>ईमेल से लॉगिन करें (Email Login)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSubscriptions();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-transparent hover:bg-white/6 border border-white/8 flex items-center justify-between text-xs font-medium text-[#D5D9E8] transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Crown className="w-3.5 h-3.5" style={{ color: theme.primary }} />
                    <span>Subscription Plans</span>
                  </span>
                  <span className="text-[#8E94A8]">UPI</span>
                </button>
              </div>
            )}
          </div>

          {/* Primary Options */}
          <nav className="space-y-0.5" aria-label="Workspace tools">
            <button
              type="button"
              onClick={() => {
                setLibraryFilter(false);
                onNewChat("chat");
                onClose();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3.5 text-sm font-medium text-[#EEF0F6] hover:bg-white/8 transition-colors"
            >
              <MessageSquare className="w-[18px] h-[18px] text-[#C7CCE0]" />
              <span>Chat & Ask</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLibraryFilter(false);
                onNewChat("write");
                onClose();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3.5 text-sm font-medium text-[#EEF0F6] hover:bg-white/8 transition-colors"
            >
              <PenLine className="w-[18px] h-[18px] text-[#C7CCE0]" />
              <span>Write Studio</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryFilter((prev) => !prev)}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors ${
                libraryFilter
                  ? "bg-white/10 text-white"
                  : "text-[#EEF0F6] hover:bg-white/8"
              }`}
            >
              <span className="flex items-center gap-3.5">
                <FolderOpen className="w-[18px] h-[18px] text-[#C7CCE0]" />
                <span>Library</span>
              </span>
              {libraryFilter && (
                <span className="text-xs" style={{ color: theme.secondary }}>
                  Media
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setCustomizeOpen((prev) => !prev)}
              className={`w-full min-h-[44px] px-3 rounded-xl flex items-center justify-between text-sm font-medium transition-colors ${
                customizeOpen
                  ? "bg-white/10 text-white"
                  : "text-[#EEF0F6] hover:bg-white/8"
              }`}
            >
              <span className="flex items-center gap-3.5">
                <SlidersHorizontal className="w-[18px] h-[18px] text-[#C7CCE0]" />
                <span>Customize</span>
              </span>
            </button>

            {customizeOpen && (
              <div className="mx-2 mt-1 mb-2 p-3 rounded-2xl bg-[#141723] border border-white/10">
                <p className="text-xs text-[#9499AB] mb-2.5">Aura Theme</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOOD_LABELS.map((item) => {
                    const active = mood === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectMood(item.id)}
                        className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium flex items-center gap-2 border transition-colors ${
                          active
                            ? "border-white/30 bg-white/10 text-white"
                            : "border-white/6 bg-transparent text-[#9499AB] hover:text-white"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: MOOD_THEMES[item.id].primary }}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onStartVoice();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3.5 text-sm font-medium text-[#EEF0F6] hover:bg-white/8 transition-colors"
            >
              <AudioWaveform
                className="w-[18px] h-[18px]"
                style={{ color: theme.secondary }}
              />
              <span>Hindi Voice Mode</span>
            </button>
          </nav>

          {/* Pinned Chats */}
          {pinnedThreads.length > 0 && (
            <div>
              <p className="px-3 mb-1.5 text-xs font-medium text-[#6E7488]">
                Pinned
              </p>
              <div className="space-y-0.5">
                {pinnedThreads.map((thread) => (
                  <div
                    key={thread.id}
                    className={`group flex items-center gap-1 rounded-xl px-2 transition-colors ${
                      thread.id === activeThreadId
                        ? "bg-white/12 text-white"
                        : "text-[#D5D9E8] hover:bg-white/6"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectThread(thread.id);
                        onClose();
                      }}
                      className="flex-1 min-h-[42px] px-1.5 py-2 text-left text-sm truncate"
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePinThread(thread.id)}
                      aria-label={`Unpin ${thread.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9499AB] hover:text-white"
                    >
                      <Pin className="w-3.5 h-3.5" style={{ color: theme.secondary }} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Chats */}
          <div>
            <p className="px-3 mb-1.5 text-xs font-medium text-[#6E7488]">
              Chats
            </p>
            {recentThreads.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#6E7488]">
                {libraryFilter
                  ? "No chats with media or files yet."
                  : "Start asking questions to see saved chats here."}
              </p>
            ) : (
              <div className="space-y-0.5">
                {recentThreads.map((thread) => (
                  <div
                    key={thread.id}
                    className={`group flex items-center gap-1 rounded-xl px-2 transition-colors ${
                      thread.id === activeThreadId
                        ? "bg-white/12 text-white"
                        : "text-[#D5D9E8] hover:bg-white/6"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectThread(thread.id);
                        onClose();
                      }}
                      className="flex-1 min-h-[42px] px-1.5 py-2 text-left text-sm truncate"
                    >
                      {thread.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePinThread(thread.id)}
                      aria-label={`Pin ${thread.title}`}
                      className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#8E94A8] hover:text-white transition-opacity"
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteThread(thread.id)}
                      aria-label={`Delete ${thread.title}`}
                      className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#8E94A8] hover:text-[#FF4D5A] transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Drawer Footer (matches Screenshot 2 bottom row) */}
        <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-white/8">
          <button
            type="button"
            onClick={() => {
              onNewChat("chat");
              onClose();
            }}
            className="min-h-[46px] px-5 rounded-full flex items-center gap-2 text-sm font-semibold text-[#06070B] transition-transform active:scale-[0.97]"
            style={{ backgroundColor: theme.primary }}
          >
            <SquarePen className="w-4 h-4" />
            <span>Chat</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizeOpen((prev) => !prev)}
              aria-label="Theme settings"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-[#D5D9E8] hover:text-white transition-colors"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartVoice();
              }}
              aria-label="Launch Hindi Voice mode"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#06070B] transition-transform active:scale-[0.95]"
              style={{ backgroundColor: theme.secondary }}
            >
              <AudioWaveform className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
