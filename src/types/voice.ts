import { PublicUser } from "./account";

export type SessionState = "disconnected" | "connecting" | "listening" | "speaking";

export type AuraMood = "crimson" | "cobalt" | "emerald" | "champagne";

export interface ToolCallItem {
  id?: string;
  name?: string;
  args: Record<string, unknown>;
}

export interface ToolResponseItem {
  id?: string;
  name?: string;
  response: Record<string, unknown>;
}

export type ServerSocketMessage =
  | { type: "ready" }
  | { type: "audio"; data: string }
  | { type: "interrupted" }
  | { type: "turn_complete" }
  | { type: "tool_call"; calls: ToolCallItem[] }
  | { type: "subscription_updated"; user: PublicUser }
  | { type: "error"; message: string }
  | { type: "closed"; reason?: string };

export interface WebsitePortalAction {
  id: string;
  url: string;
  label: string;
  createdAt: number;
}

export interface ActiveTimer {
  id: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
  completed: boolean;
}

export interface ActionToast {
  id: string;
  kind: "clipboard" | "mood" | "timer";
  title: string;
  detail: string;
}
