import { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, X } from "lucide-react";

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (base64Jpeg: string, filename: string) => void;
  onFallbackPicker: () => void;
}

export function CameraCaptureModal({
  isOpen,
  onClose,
  onCapture,
  onFallbackPicker,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setError(null);
    setReady(false);

    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setReady(true);
        }
      } catch {
        if (!cancelled) {
          setError("Camera access unavailable here. Pick a photo from device instead.");
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen, facingMode]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !ready) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    const base64 = dataUrl.split(",")[1];
    if (base64) {
      onCapture(base64, `camera-${Date.now()}.jpg`);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Camera capture"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-[#11131C] border border-white/12 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/8">
          <span className="text-sm font-semibold text-white">Camera</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9499AB] hover:text-white hover:bg-white/8 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative aspect-[4/3] bg-black flex items-center justify-center">
          {error ? (
            <div className="p-6 text-center max-w-xs">
              <p className="text-sm text-[#C7CCE0]">{error}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackPicker();
                }}
                className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-white text-[#06070B] text-xs font-semibold hover:bg-white/90 transition-colors"
              >
                Choose Photo
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {!error && (
          <div className="flex items-center justify-between px-6 py-4 bg-[#0B0D14]">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) =>
                  prev === "environment" ? "user" : "environment"
                )
              }
              aria-label="Switch camera"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/8 hover:bg-white/14 flex items-center justify-center text-white transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!ready}
              onClick={handleSnap}
              aria-label="Take photo"
              className="min-h-[60px] min-w-[60px] rounded-full bg-white text-[#06070B] flex items-center justify-center shadow-lg active:scale-95 transition-transform disabled:opacity-40"
            >
              <Camera className="w-6 h-6" />
            </button>

            <div className="w-[44px]" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
