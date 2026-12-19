import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioWaveform,
  Camera,
  Check,
  Copy,
  FileText,
  Film,
  Gauge,
  GraduationCap,
  Image as ImageIcon,
  MessageSquareText,
  Mic,
  MicOff,
  Paperclip,
  PenLine,
  Plug,
  Plus,
  Square,
  Video,
  X,
} from "lucide-react";
import { PublicUser } from "../types/account";
import { AttachmentItem, ChatMessage, SourceLink } from "../types/chat";
import { AuraMood } from "../types/voice";
import { MOOD_THEMES } from "./VoiceOrb";
import { BrandLogo } from "./BrandLogo";
import { CameraCaptureModal } from "./CameraCaptureModal";
import { apiUrl } from "../config/api";

interface ChatWorkspaceProps {
  mood: AuraMood;
  chatMode: "chat" | "write";
  authToken?: string | null;
  onChatModeChange: (mode: "chat" | "write") => void;
  messages: ChatMessage[];
  onMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
  onStartVoice: () => void;
  onSubscriptionUpdated?: (user: PublicUser) => void;
}

const MAX_MEDIA_BYTES = 16 * 1024 * 1024;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function ChatWorkspace({
  mood,
  chatMode,
  authToken,
  onChatModeChange,
  messages,
  onMessagesChange,
  onStartVoice,
  onSubscriptionUpdated,
}: ChatWorkspaceProps) {
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [useSearch, setUseSearch] = useState(false);
  const [thinkHarder, setThinkHarder] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isDictating, setIsDictating] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const theme = MOOD_THEMES[mood];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [inputValue]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failures
    }
  }, []);

  const stopGeneration = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const handleFilesSelected = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorText(null);

    const added: AttachmentItem[] = [];
    for (const file of Array.from(files).slice(0, 4)) {
      if (file.size > MAX_MEDIA_BYTES) {
        setErrorText(`"${file.name}" 16 MB से बड़ा है। कृपया छोटा क्लिप या फ़ाइल चुनें।`);
        continue;
      }

      const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const base64 = await fileToBase64(file);

      if (file.type.startsWith("image/")) {
        added.push({
          id,
          kind: "image",
          name: file.name,
          mimeType: file.type,
          data: base64,
          previewUrl: `data:${file.type};base64,${base64}`,
        });
      } else if (file.type.startsWith("video/")) {
        added.push({
          id,
          kind: "video",
          name: file.name,
          mimeType: file.type,
          data: base64,
          previewUrl: URL.createObjectURL(file),
        });
      } else if (file.type === "application/pdf") {
        added.push({
          id,
          kind: "document",
          name: file.name,
          mimeType: "application/pdf",
          data: base64,
        });
      } else {
        added.push({
          id,
          kind: "text",
          name: file.name,
          mimeType: file.type || "text/plain",
          data: base64,
        });
      }
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 6));
    }
  }, []);

  const handleCameraCapture = useCallback((base64Jpeg: string, filename: string) => {
    const id = `cam-${Date.now()}`;
    setAttachments((prev) =>
      [
        ...prev,
        {
          id,
          kind: "image" as const,
          name: filename,
          mimeType: "image/jpeg",
          data: base64Jpeg,
          previewUrl: `data:image/jpeg;base64,${base64Jpeg}`,
        },
      ].slice(0, 6)
    );
  }, []);

  const sendMessage = useCallback(
    async (
      overrideText?: string,
      extraAttachments?: AttachmentItem[]
    ) => {
      const raw = (overrideText ?? inputValue).trim();
      const pendingAttachments = extraAttachments
        ? extraAttachments
        : overrideText
          ? []
          : attachments;

      if ((!raw && pendingAttachments.length === 0) || isStreaming) return;

      setErrorText(null);
      setMenuOpen(false);
      if (!overrideText && !extraAttachments) {
        setInputValue("");
        setAttachments([]);
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: raw,
        attachments:
          pendingAttachments.length > 0 ? pendingAttachments : undefined,
      };
      const assistantId = `a-${Date.now() + 1}`;
      const nextHistory = [...messages, userMsg];

      onMessagesChange(() => [
        ...nextHistory,
        { id: assistantId, role: "assistant", text: "" },
      ]);
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (authToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }

        const res = await fetch(apiUrl("/api/chat"), {
          method: "POST",
          headers,
          body: JSON.stringify({
            mode: chatMode,
            thinkHarder,
            useSearch,
            attachments: pendingAttachments.map((a) => ({
              kind: a.kind,
              name: a.name,
              mimeType: a.mimeType,
              data: a.data,
            })),
            messages: nextHistory.map((m) => ({
              role: m.role,
              text: m.text,
            })),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errPayload = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errPayload.error || `Request failed (${res.status})`);
        }

        if (!res.body) {
          throw new Error("Streaming response is unavailable.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;

            try {
              const parsed = JSON.parse(payload) as {
                text?: string;
                sources?: SourceLink[];
                user?: PublicUser;
                error?: string;
              };
              if (parsed.user) {
                onSubscriptionUpdated?.(parsed.user);
              }
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (parsed.text) {
                onMessagesChange((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, text: m.text + parsed.text }
                      : m
                  )
                );
              }
              if (parsed.sources && parsed.sources.length > 0) {
                onMessagesChange((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, sources: parsed.sources }
                      : m
                  )
                );
              }
            } catch (parseErr) {
              if (
                parseErr instanceof Error &&
                parseErr.message !== "Unexpected end of JSON input"
              ) {
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const msg =
            err instanceof Error ? err.message : "Could not reach Yogisha.";
          setErrorText(msg);
          onMessagesChange((prev) =>
            prev.filter((m) => m.id !== assistantId || m.text.length > 0)
          );
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [
      attachments,
      authToken,
      chatMode,
      inputValue,
      isStreaming,
      messages,
      onMessagesChange,
      onSubscriptionUpdated,
      thinkHarder,
      useSearch,
    ]
  );

  const startAudioClipFallback = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsDictating(false);
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 200) return;
        const base64 = await blobToBase64(blob);
        const audioAtt: AttachmentItem = {
          id: `aud-${Date.now()}`,
          kind: "audio",
          name: "Voice message",
          mimeType: blob.type || "audio/webm",
          data: base64,
        };
        void sendMessage("मेरा वॉइस सवाल सुनकर तुरंत जवाब दो।", [audioAtt]);
      };

      mediaRecorderRef.current = recorder;
      setIsDictating(true);
      recorder.start();
    } catch {
      setIsDictating(false);
      onStartVoice();
    }
  }, [onStartVoice, sendMessage]);

  const toggleDictation = useCallback(() => {
    if (isDictating) {
      recognitionRef.current?.stop();
      if (mediaRecorderRef.current?.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      setIsDictating(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (event: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      void startAudioClipFallback();
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "hi-IN";
    rec.interimResults = true;
    rec.continuous = false;

    const baseText = inputValue.trim();
    rec.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript ?? "";
      }
      const combined = baseText ? `${baseText} ${transcript}` : transcript;
      setInputValue(combined);
    };
    rec.onerror = () => {
      setIsDictating(false);
      void startAudioClipFallback();
    };
    rec.onend = () => {
      setIsDictating(false);
      textareaRef.current?.focus();
    };

    recognitionRef.current = rec;
    setIsDictating(true);
    rec.start();
  }, [inputValue, isDictating, startAudioClipFallback]);

  const hasDraft = inputValue.trim().length > 0 || attachments.length > 0;

  return (
    <div className="relative z-10 flex-1 flex flex-col w-full max-w-3xl mx-auto min-h-0 px-4 sm:px-6 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.py,.html,.css,application/pdf,text/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />

      <CameraCaptureModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
        onFallbackPicker={() => photoInputRef.current?.click()}
      />

      {/* Scrollable Conversation Area / Screenshot-1 Clean Empty Canvas */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto py-4 space-y-5 min-h-0 select-text flex flex-col"
      >
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col justify-between min-h-0">
            {/* Airy centered identity */}
            <div className="flex-1 flex flex-col items-center justify-center text-center px-2 py-4">
              <BrandLogo size="lg" />
              <h2 className="mt-4 font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight text-balance">
                {chatMode === "write" ? "क्या लिखना है आज?" : "कुछ भी पूछो, तुरंत जवाब लो"}
              </h2>
              <p className="mt-1.5 text-sm text-[#8E94A8] max-w-md leading-relaxed">
                लिखें, बोलें, या फ़ोटो, वीडियो और फ़ाइल जोड़ें — मैं तुरंत मदद करूँगी।
              </p>
            </div>

            {/* Screenshot 1 bottom quick-action list right above input bar */}
            <div className="pb-2 space-y-1">
              <button
                type="button"
                onClick={() =>
                  void sendMessage(
                    "आज कोई नई और मज़ेदार टेक्नोलॉजी या विज्ञान की बात आसान हिंदी में समझाओ।"
                  )
                }
                className="w-full min-h-[44px] px-2 py-2 rounded-xl flex items-center gap-3.5 text-left text-sm font-medium text-[#D8DCE9] hover:text-white hover:bg-white/6 transition-colors"
              >
                <GraduationCap className="w-[18px] h-[18px] text-[#9499AB] shrink-0" />
                <span>Learn something</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChatModeChange("write");
                  textareaRef.current?.focus();
                }}
                className="w-full min-h-[44px] px-2 py-2 rounded-xl flex items-center gap-3.5 text-left text-sm font-medium text-[#D8DCE9] hover:text-white hover:bg-white/6 transition-colors"
              >
                <PenLine className="w-[18px] h-[18px] text-[#9499AB] shrink-0" />
                <span>Write or edit</span>
              </button>

              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="w-full min-h-[44px] px-2 py-2 rounded-xl flex items-center gap-3.5 text-left text-sm font-medium text-[#D8DCE9] hover:text-white hover:bg-white/6 transition-colors"
              >
                <Video className="w-[18px] h-[18px] text-[#9499AB] shrink-0" />
                <span>Analyze a video</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChatModeChange("chat");
                  textareaRef.current?.focus();
                }}
                className="w-full min-h-[44px] px-2 py-2 rounded-xl flex items-center gap-3.5 text-left text-sm font-medium text-[#D8DCE9] hover:text-white hover:bg-white/6 transition-colors"
              >
                <MessageSquareText className="w-[18px] h-[18px] text-[#9499AB] shrink-0" />
                <span>Ask anything</span>
              </button>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                {isUser && msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap justify-end gap-2 max-w-[85%]">
                    {msg.attachments.map((att) =>
                      att.kind === "image" && att.previewUrl ? (
                        <img
                          key={att.id}
                          src={att.previewUrl}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          className="w-24 h-24 object-cover rounded-2xl border border-white/12"
                        />
                      ) : att.kind === "video" && att.previewUrl ? (
                        <video
                          key={att.id}
                          src={att.previewUrl}
                          controls
                          className="w-44 max-h-32 rounded-2xl border border-white/12 bg-black"
                        />
                      ) : (
                        <div
                          key={att.id}
                          className="flex items-center gap-2 rounded-xl bg-[#131724] border border-white/12 px-3 py-2 text-xs text-[#D5D9E8]"
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[160px]">{att.name}</span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {(msg.text || !isUser) && (
                  <div
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? "bg-white/12 text-white border border-white/10"
                        : "bg-[#0E1119] text-[#EEF0F6] border border-white/8"
                    }`}
                  >
                    {msg.text || (
                      <span className="text-[#8E94A8] animate-pulse">
                        {thinkHarder ? "गहराई से सोच रही हूँ..." : "जवाब आ रहा है..."}
                      </span>
                    )}
                  </div>
                )}

                {!isUser && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 max-w-[85%] text-xs text-[#9499AB]">
                    {msg.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline decoration-white/25 hover:text-white transition-colors truncate max-w-[220px]"
                      >
                        {src.title || new URL(src.url).hostname.replace(/^www\./, "")}
                      </a>
                    ))}
                  </div>
                )}

                {!isUser && msg.text.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.text)}
                    className="mt-1.5 min-h-[36px] px-2.5 rounded-lg text-xs text-[#8E94A8] hover:text-white flex items-center gap-1.5 transition-colors"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check
                          className="w-3.5 h-3.5"
                          style={{ color: theme.secondary }}
                        />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy text</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {errorText && (
        <div className="mb-2.5 rounded-xl bg-[#1C1216] border border-[#FF4D5A]/30 px-3.5 py-2.5 text-xs text-[#FFD2D6]">
          {errorText}
        </div>
      )}

      {/* Pending Attachments & Active Tool States */}
      {(attachments.length > 0 || useSearch || thinkHarder || chatMode === "write" || isDictating) && (
        <div className="mb-2 flex flex-wrap items-center gap-2.5 shrink-0 px-1">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative flex items-center gap-2 rounded-xl bg-[#131724] border border-white/12 p-1.5 pr-2.5 text-xs text-white"
            >
              {att.kind === "image" && att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover"
                />
              ) : att.kind === "video" ? (
                <Film className="w-4 h-4 ml-1 text-[#9AA0B4]" />
              ) : (
                <FileText className="w-4 h-4 ml-1 text-[#9AA0B4]" />
              )}
              <span className="max-w-[120px] truncate">{att.name}</span>
              <button
                type="button"
                onClick={() =>
                  setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                }
                aria-label={`Remove ${att.name}`}
                className="p-1 rounded-lg text-[#8E94A8] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {(useSearch || thinkHarder || chatMode === "write" || isDictating) && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA0B4]">
              {isDictating && (
                <span style={{ color: theme.secondary }}>बोलिए, सुन रही हूँ...</span>
              )}
              {chatMode === "write" && (
                <button
                  type="button"
                  onClick={() => onChatModeChange("chat")}
                  className="hover:text-white transition-colors"
                >
                  Write mode · Tap to switch
                </button>
              )}
              {useSearch && (
                <button
                  type="button"
                  onClick={() => setUseSearch(false)}
                  className="hover:text-white transition-colors"
                >
                  Plugins on ×
                </button>
              )}
              {thinkHarder && (
                <button
                  type="button"
                  onClick={() => setThinkHarder(false)}
                  className="hover:text-white transition-colors"
                >
                  Think harder ×
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Bottom Composer + Floating Screenshot-Style "+" Options Card */}
      <div ref={menuContainerRef} className="relative shrink-0">
        {menuOpen && (
          <div
            className="absolute left-0 bottom-[calc(100%+12px)] z-40 w-[256px] rounded-3xl bg-[#131622]/96 backdrop-blur-2xl border border-white/12 p-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.68)]"
            role="menu"
            aria-label="Attachment and intelligence options"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setCameraOpen(true);
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center gap-3.5 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-white/8 flex items-center justify-center shrink-0 text-[#E2E6F2]">
                <Camera className="w-[18px] h-[18px]" />
              </span>
              <span>Camera</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                photoInputRef.current?.click();
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center gap-3.5 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-white/8 flex items-center justify-center shrink-0 text-[#E2E6F2]">
                <ImageIcon className="w-[18px] h-[18px]" />
              </span>
              <span>Photos</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                videoInputRef.current?.click();
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center gap-3.5 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-white/8 flex items-center justify-center shrink-0 text-[#E2E6F2]">
                <Video className="w-[18px] h-[18px]" />
              </span>
              <span>Video</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center gap-3.5 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="w-10 h-10 rounded-full bg-white/8 flex items-center justify-center shrink-0 text-[#E2E6F2]">
                <Paperclip className="w-[18px] h-[18px]" />
              </span>
              <span>Files</span>
            </button>

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={useSearch}
              onClick={() => {
                setUseSearch((prev) => !prev);
                setMenuOpen(false);
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    backgroundColor: useSearch
                      ? theme.surfaceTint
                      : "rgba(255,255,255,0.08)",
                    color: useSearch ? theme.secondary : "#E2E6F2",
                  }}
                >
                  <Plug className="w-[18px] h-[18px]" />
                </span>
                <span>Plugins</span>
              </span>
              {useSearch && (
                <span className="text-xs font-medium" style={{ color: theme.secondary }}>
                  On
                </span>
              )}
            </button>

            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={thinkHarder}
              onClick={() => {
                setThinkHarder((prev) => !prev);
                setMenuOpen(false);
              }}
              className="w-full min-h-[46px] px-2.5 py-1.5 rounded-2xl flex items-center justify-between gap-3 text-left text-sm font-medium text-[#F4F5F8] hover:bg-white/8 transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors"
                  style={{
                    backgroundColor: thinkHarder
                      ? theme.surfaceTint
                      : "rgba(255,255,255,0.08)",
                    color: thinkHarder ? theme.secondary : "#E2E6F2",
                  }}
                >
                  <Gauge className="w-[18px] h-[18px]" />
                </span>
                <span>Think harder</span>
              </span>
              {thinkHarder && (
                <span className="text-xs font-medium" style={{ color: theme.secondary }}>
                  On
                </span>
              )}
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage();
          }}
          className="flex items-end gap-2 rounded-[28px] bg-[#0F121B] border border-white/12 p-1.5 focus-within:border-white/25 transition-colors"
        >
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Open options menu"
            aria-expanded={menuOpen}
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-white transition-transform shrink-0"
          >
            <Plus
              className={`w-5 h-5 transition-transform duration-200 ${
                menuOpen ? "rotate-45" : ""
              }`}
            />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage();
              }
            }}
            placeholder={
              chatMode === "write"
                ? "क्या लिखवाना है? (पोस्ट, स्क्रिप्ट, ईमेल...)"
                : "Ask Yogisha..."
            }
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#6E7488] px-2 py-3 resize-none focus:outline-none max-h-[132px]"
          />

          <button
            type="button"
            onClick={toggleDictation}
            aria-label={isDictating ? "Stop voice dictation" : "Dictate with mic"}
            className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-all shrink-0 ${
              isDictating
                ? "text-white ring-2"
                : "text-[#B8BECE] hover:text-white hover:bg-white/8"
            }`}
            style={
              isDictating
                ? {
                    backgroundColor: theme.surfaceTint,
                    color: theme.secondary,
                    borderColor: theme.primary,
                  }
                : undefined
            }
          >
            {isDictating ? (
              <MicOff className="w-[18px] h-[18px]" />
            ) : (
              <Mic className="w-[18px] h-[18px]" />
            )}
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              aria-label="Stop generating"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center bg-white/15 text-white hover:bg-white/22 transition-colors shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : hasDraft ? (
            <button
              type="submit"
              aria-label="Send message"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-transform active:scale-[0.95] shrink-0"
              style={{
                backgroundColor: theme.primary,
                color: "#06070B",
              }}
            >
              <ArrowUp className="w-5 h-5 stroke-[2.25]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartVoice}
              aria-label="Start live Hindi voice mode"
              className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center transition-transform active:scale-[0.95] shrink-0"
              style={{
                backgroundColor: theme.primary,
                color: "#06070B",
              }}
            >
              <AudioWaveform className="w-5 h-5 stroke-[2.2]" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
