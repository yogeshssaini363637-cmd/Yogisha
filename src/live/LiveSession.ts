import { AudioStreamer } from "../audio/AudioStreamer";
import { liveWsUrl } from "../config/api";
import { PublicUser } from "../types/account";
import {
  ServerSocketMessage,
  SessionState,
  ToolCallItem,
  ToolResponseItem,
} from "../types/voice";

export interface LiveSessionCallbacks {
  onStateChange: (state: SessionState) => void;
  onToolCalls: (calls: ToolCallItem[]) => Promise<ToolResponseItem[]>;
  onSubscriptionUpdated?: (user: PublicUser) => void;
  onError: (message: string) => void;
}

export class LiveSession {
  private ws: WebSocket | null = null;
  private audioStreamer: AudioStreamer | null = null;
  private state: SessionState = "disconnected";
  private turnCompleted = false;
  private intentionalClose = false;

  private readonly callbacks: LiveSessionCallbacks;

  constructor(callbacks: LiveSessionCallbacks) {
    this.callbacks = callbacks;
  }

  public getState(): SessionState {
    return this.state;
  }

  public isMuted(): boolean {
    return this.audioStreamer?.isMuted() ?? false;
  }

  public setMuted(muted: boolean): void {
    this.audioStreamer?.setMuted(muted);
  }

  public getVisualizationLevels(): {
    inputLevel: number;
    outputLevel: number;
    spectrum: Uint8Array;
  } {
    if (!this.audioStreamer) {
      return {
        inputLevel: 0,
        outputLevel: 0,
        spectrum: new Uint8Array(64),
      };
    }
    return this.audioStreamer.getVisualizationLevels();
  }

  public playTimerChime(): void {
    this.audioStreamer?.playChime();
  }

  private setState(next: SessionState): void {
    if (this.state !== next) {
      this.state = next;
      this.callbacks.onStateChange(next);
    }
  }

  public async connect(authToken?: string | null): Promise<void> {
    if (this.state !== "disconnected") return;

    this.intentionalClose = false;
    this.turnCompleted = false;
    this.setState("connecting");

    const audio = new AudioStreamer({
      onAudioChunk: (base64Pcm16) => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: "audio", data: base64Pcm16 }));
        }
      },
      onPlaybackStart: () => {
        if (this.state !== "disconnected") {
          this.turnCompleted = false;
          this.setState("speaking");
        }
      },
      onPlaybackDrain: () => {
        if (this.state === "speaking" && this.turnCompleted) {
          this.setState("listening");
        }
      },
    });

    this.audioStreamer = audio;

    try {
      await audio.start();
    } catch (err) {
      this.cleanup();
      const message =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone access was denied. Allow mic access to talk with Yogisha."
          : "Could not access microphone. Check your audio input device.";
      this.callbacks.onError(message);
      return;
    }

    const wsUrl = liveWsUrl();
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "init", token: authToken ?? null }));
      }
    };

    ws.onmessage = async (event) => {
      let msg: ServerSocketMessage;
      try {
        msg = JSON.parse(event.data) as ServerSocketMessage;
      } catch {
        return;
      }

      if (msg.type === "ready") {
        if (this.state === "connecting") {
          this.setState("listening");
        }
        return;
      }

      if (msg.type === "audio") {
        this.turnCompleted = false;
        this.audioStreamer?.enqueueOutputAudio(msg.data);
        return;
      }

      if (msg.type === "interrupted") {
        this.turnCompleted = false;
        this.audioStreamer?.clearPlaybackQueue();
        if (this.state !== "disconnected") {
          this.setState("listening");
        }
        return;
      }

      if (msg.type === "turn_complete") {
        this.turnCompleted = true;
        if (!this.audioStreamer?.isPlayingOutput() && this.state === "speaking") {
          this.setState("listening");
        }
        return;
      }

      if (msg.type === "tool_call") {
        try {
          const responses = await this.callbacks.onToolCalls(msg.calls);
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(
              JSON.stringify({
                type: "tool_response",
                responses,
              })
            );
          }
        } catch (err) {
          console.error("Tool execution failed:", err);
        }
        return;
      }

      if (msg.type === "subscription_updated") {
        this.callbacks.onSubscriptionUpdated?.(msg.user);
        return;
      }

      if (msg.type === "error") {
        this.callbacks.onError(msg.message);
        this.disconnect();
        return;
      }

      if (msg.type === "closed") {
        if (!this.intentionalClose && msg.reason) {
          this.callbacks.onError(msg.reason);
        }
        this.disconnect();
      }
    };

    ws.onerror = () => {
      if (!this.intentionalClose) {
        this.callbacks.onError("Connection to voice server failed.");
      }
      this.disconnect();
    };

    ws.onclose = () => {
      if (!this.intentionalClose && this.state !== "disconnected") {
        this.cleanup();
      }
    };
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.cleanup();
  }

  private cleanup(): void {
    if (this.ws) {
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      if (
        this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING
      ) {
        this.ws.close(1000, "Client disconnected");
      }
      this.ws = null;
    }

    if (this.audioStreamer) {
      this.audioStreamer.dispose();
      this.audioStreamer = null;
    }

    this.turnCompleted = false;
    this.setState("disconnected");
  }
}
