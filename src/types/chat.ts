export interface AttachmentItem {
  id: string;
  kind: "image" | "video" | "audio" | "document" | "text";
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}

export interface SourceLink {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  attachments?: AttachmentItem[];
  sources?: SourceLink[];
}

export interface ChatThread {
  id: string;
  title: string;
  mode: "chat" | "write";
  pinned: boolean;
  updatedAt: number;
  messages: ChatMessage[];
}
