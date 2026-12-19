const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      this.port.postMessage(input[0]);
    }
    return true;
  }
}
registerProcessor("pcm-capture-processor", PcmCaptureProcessor);
`;

function downsampleBuffer(
  buffer: Float32Array,
  inputRate: number,
  targetRate: number
): Float32Array {
  if (inputRate === targetRate) {
    return buffer;
  }
  const ratio = inputRate / targetRate;
  const outputLength = Math.floor(buffer.length / ratio);
  const result = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), buffer.length);
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += buffer[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : 0;
  }
  return result;
}

function floatTo16BitPcmBase64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export interface AudioStreamerOptions {
  onAudioChunk: (base64Pcm16: string) => void;
  onPlaybackStart?: () => void;
  onPlaybackDrain?: () => void;
}

export class AudioStreamer {
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;

  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGainNode: GainNode | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private muted = false;
  private started = false;
  private workletUrl: string | null = null;

  private inputBins = new Uint8Array(64);
  private outputBins = new Uint8Array(64);

  private readonly options: AudioStreamerOptions;

  constructor(options: AudioStreamerOptions) {
    this.options = options;
  }

  public async start(): Promise<void> {
    if (this.started) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    // 16kHz context for mic capture; 24kHz context for Gemini Live output
    this.inputCtx = new AudioCtx({ sampleRate: 16000 });
    this.outputCtx = new AudioCtx({ sampleRate: 24000 });

    if (this.inputCtx.state === "suspended") {
      await this.inputCtx.resume();
    }
    if (this.outputCtx.state === "suspended") {
      await this.outputCtx.resume();
    }

    this.outputGainNode = this.outputCtx.createGain();
    this.outputGainNode.gain.value = 1;
    this.outputAnalyser = this.outputCtx.createAnalyser();
    this.outputAnalyser.fftSize = 128;
    this.outputAnalyser.smoothingTimeConstant = 0.78;
    this.outputGainNode.connect(this.outputAnalyser);
    this.outputAnalyser.connect(this.outputCtx.destination);
    this.outputBins = new Uint8Array(this.outputAnalyser.frequencyBinCount);

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.sourceNode = this.inputCtx.createMediaStreamSource(this.mediaStream);
    this.inputAnalyser = this.inputCtx.createAnalyser();
    this.inputAnalyser.fftSize = 128;
    this.inputAnalyser.smoothingTimeConstant = 0.75;
    this.inputBins = new Uint8Array(this.inputAnalyser.frequencyBinCount);
    this.sourceNode.connect(this.inputAnalyser);

    this.silentGainNode = this.inputCtx.createGain();
    this.silentGainNode.gain.value = 0;

    const handlePcmFrame = (rawFloat: Float32Array) => {
      if (this.muted || !this.inputCtx) return;
      const pcm16k = downsampleBuffer(
        rawFloat,
        this.inputCtx.sampleRate,
        16000
      );
      if (pcm16k.length > 0) {
        const base64 = floatTo16BitPcmBase64(pcm16k);
        this.options.onAudioChunk(base64);
      }
    };

    let workletAttached = false;
    if (this.inputCtx.audioWorklet) {
      try {
        const blob = new Blob([WORKLET_CODE], {
          type: "application/javascript",
        });
        this.workletUrl = URL.createObjectURL(blob);
        await this.inputCtx.audioWorklet.addModule(this.workletUrl);
        this.workletNode = new AudioWorkletNode(
          this.inputCtx,
          "pcm-capture-processor"
        );
        this.workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
          handlePcmFrame(event.data);
        };
        this.sourceNode.connect(this.workletNode);
        this.workletNode.connect(this.silentGainNode);
        this.silentGainNode.connect(this.inputCtx.destination);
        workletAttached = true;
      } catch {
        workletAttached = false;
      }
    }

    if (!workletAttached) {
      this.scriptNode = this.inputCtx.createScriptProcessor(2048, 1, 1);
      this.scriptNode.onaudioprocess = (event) => {
        const channel = event.inputBuffer.getChannelData(0);
        handlePcmFrame(new Float32Array(channel));
      };
      this.sourceNode.connect(this.scriptNode);
      this.scriptNode.connect(this.silentGainNode);
      this.silentGainNode.connect(this.inputCtx.destination);
    }

    this.started = true;
  }

  public enqueueOutputAudio(base64Pcm24k: string): void {
    if (!this.outputCtx || !this.outputGainNode) return;
    if (this.outputCtx.state === "suspended") {
      void this.outputCtx.resume();
    }

    const samples = base64ToFloat32Pcm(base64Pcm24k);
    if (samples.length === 0) return;

    const buffer = this.outputCtx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(new Float32Array(samples), 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.outputGainNode);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(now + 0.01, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    const wasEmpty = this.activeSources.size === 0;
    this.activeSources.add(source);

    if (wasEmpty) {
      this.options.onPlaybackStart?.();
    }

    source.onended = () => {
      this.activeSources.delete(source);
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      if (this.activeSources.size === 0) {
        this.nextStartTime = 0;
        this.options.onPlaybackDrain?.();
      }
    };

    source.start(startAt);
  }

  public clearPlaybackQueue(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped sources
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
  }

  public isPlayingOutput(): boolean {
    return this.activeSources.size > 0;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVisualizationLevels(): {
    inputLevel: number;
    outputLevel: number;
    spectrum: Uint8Array;
  } {
    let inputLevel = 0;
    let outputLevel = 0;

    if (this.inputAnalyser && !this.muted) {
      this.inputAnalyser.getByteFrequencyData(this.inputBins);
      let sum = 0;
      for (let i = 0; i < this.inputBins.length; i++) {
        sum += this.inputBins[i];
      }
      inputLevel = sum / (this.inputBins.length * 255);
    }

    if (this.outputAnalyser && this.activeSources.size > 0) {
      this.outputAnalyser.getByteFrequencyData(this.outputBins);
      let sum = 0;
      for (let i = 0; i < this.outputBins.length; i++) {
        sum += this.outputBins[i];
      }
      outputLevel = sum / (this.outputBins.length * 255);
    }

    const activeSpectrum =
      this.activeSources.size > 0 ? this.outputBins : this.inputBins;

    return {
      inputLevel,
      outputLevel,
      spectrum: activeSpectrum,
    };
  }

  public playChime(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = this.outputCtx ?? new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.46);
    });
  }

  public dispose(): void {
    this.started = false;
    this.clearPlaybackQueue();

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.scriptNode) {
      this.scriptNode.onaudioprocess = null;
      this.scriptNode.disconnect();
      this.scriptNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.silentGainNode) {
      this.silentGainNode.disconnect();
      this.silentGainNode = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close();
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close();
      this.outputCtx = null;
    }
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.outputGainNode = null;
  }
}
