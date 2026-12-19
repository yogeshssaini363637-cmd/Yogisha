import { AuraMood, ToolCallItem, ToolResponseItem } from "../types/voice";

export interface BrowserActionHandlers {
  onOpenWebsite: (url: string, label: string) => void;
  onStartTimer: (seconds: number, label: string) => void;
  onChangeMood: (mood: AuraMood) => void;
  onCopiedToClipboard: (label: string, preview: string) => void;
  onOpenSubscriptions: () => void;
  onOpenAuth: () => void;
}

function normalizeSafeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

async function writeClipboardSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function executeBrowserToolCall(
  call: ToolCallItem,
  handlers: BrowserActionHandlers
): Promise<ToolResponseItem> {
  const name = call.name ?? "";
  const args = call.args ?? {};

  if (name === "openWebsite") {
    const rawUrl = typeof args.url === "string" ? args.url : "";
    const safeUrl = normalizeSafeUrl(rawUrl);
    if (!safeUrl) {
      return {
        id: call.id,
        name,
        response: {
          success: false,
          error: "Invalid or unsupported URL.",
        },
      };
    }

    const hostname = new URL(safeUrl).hostname.replace(/^www\./, "");
    const label =
      typeof args.label === "string" && args.label.trim()
        ? args.label.trim()
        : hostname;

    handlers.onOpenWebsite(safeUrl, label);

    return {
      id: call.id,
      name,
      response: {
        success: true,
        url: safeUrl,
        label,
        message: `Website portal ready for ${label}.`,
      },
    };
  }

  if (name === "setTimer") {
    const rawSeconds = Number(args.seconds);
    const seconds = Number.isFinite(rawSeconds)
      ? Math.max(1, Math.min(86400, Math.round(rawSeconds)))
      : 60;
    const label =
      typeof args.label === "string" && args.label.trim()
        ? args.label.trim()
        : "Timer";

    handlers.onStartTimer(seconds, label);

    return {
      id: call.id,
      name,
      response: {
        success: true,
        seconds,
        label,
      },
    };
  }

  if (name === "setAuraMood") {
    const rawMood =
      typeof args.mood === "string" ? args.mood.toLowerCase().trim() : "";
    const validMoods: AuraMood[] = ["crimson", "cobalt", "emerald", "champagne"];
    const mood: AuraMood = validMoods.includes(rawMood as AuraMood)
      ? (rawMood as AuraMood)
      : "cobalt";

    handlers.onChangeMood(mood);

    return {
      id: call.id,
      name,
      response: {
        success: true,
        mood,
      },
    };
  }

  if (name === "copyToClipboard") {
    const text = typeof args.text === "string" ? args.text : "";
    const label =
      typeof args.label === "string" && args.label.trim()
        ? args.label.trim()
        : "Copied snippet";

    if (!text) {
      return {
        id: call.id,
        name,
        response: {
          success: false,
          error: "Nothing provided to copy.",
        },
      };
    }

    const copied = await writeClipboardSafe(text);
    handlers.onCopiedToClipboard(label, text);

    return {
      id: call.id,
      name,
      response: {
        success: copied,
        label,
        length: text.length,
      },
    };
  }

  if (name === "openSubscriptions") {
    handlers.onOpenSubscriptions();
    return {
      id: call.id,
      name,
      response: {
        success: true,
        message: "Opened Subscription & UPI Payment plans screen.",
      },
    };
  }

  if (name === "openAuth") {
    handlers.onOpenAuth();
    return {
      id: call.id,
      name,
      response: {
        success: true,
        message: "Opened Email Login & Account screen.",
      },
    };
  }

  return {
    id: call.id,
    name,
    response: {
      success: false,
      error: `Unknown tool: ${name}`,
    },
  };
}
