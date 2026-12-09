import { useEffect, useId, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CheckCircle2, Keyboard, Sparkles, Upload, X } from "lucide-react";
import { wmsApi } from "../../api/client";

interface CameraScannerModalProps {
  isOpen: boolean;
  mode: "SCAN" | "SNAPSHOT";
  title: string;
  hint?: string;
  demoCodes?: Array<{ label: string; code: string }>;
  onScanCode?: (code: string) => void;
  onSnapshotUploaded?: (url: string) => void;
  onClose: () => void;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1100, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // ignore audio block
  }
}

export function CameraScannerModal({
  isOpen,
  mode,
  title,
  hint,
  demoCodes = [],
  onScanCode,
  onSnapshotUploaded,
  onClose,
}: CameraScannerModalProps) {
  const scannerId = useId().replace(/:/g, "");
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [manualCode, setManualCode] = useState("");
  const [camStatus, setCamStatus] = useState<"INIT" | "ACTIVE" | "UNAVAILABLE">("INIT");
  const [camError, setCamError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCamStatus("INIT");
    setCamError(null);
    setLastScanned(null);

    let cancelled = false;

    if (mode === "SCAN") {
      const startScanner = async () => {
        try {
          const qr = new Html5Qrcode(`qr-reader-${scannerId}`);
          scannerRef.current = qr;
          await qr.start(
            { facingMode: "environment" },
            { fps: 10, qrbox: { width: 250, height: 150 } },
            (decodedText) => {
              if (cancelled) return;
              playBeep();
              setLastScanned(decodedText);
              onScanCode?.(decodedText);
            },
            () => {}
          );
          if (!cancelled) setCamStatus("ACTIVE");
        } catch (err) {
          if (!cancelled) {
            setCamStatus("UNAVAILABLE");
            setCamError(
              err instanceof Error
                ? `Không mở được Webcam (${err.message}). Hãy dùng Chế độ Demo / Nhập tay bên dưới.`
                : "Không tìm thấy Webcam. Hãy dùng Chế độ Demo / Nhập tay bên dưới."
            );
          }
        }
      };
      void startScanner();

      return () => {
        cancelled = true;
        const qr = scannerRef.current;
        scannerRef.current = null;
        if (qr) {
          void qr
            .stop()
            .then(() => qr.clear())
            .catch(() => {});
        }
      };
    }

    // SNAPSHOT mode
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCamStatus("ACTIVE");
      } catch (err) {
        if (!cancelled) {
          setCamStatus("UNAVAILABLE");
          setCamError(
            err instanceof Error
              ? `Không mở được Camera (${err.message}). Có thể tải ảnh lên từ máy.`
              : "Không mở được Camera."
          );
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
  }, [isOpen, mode, scannerId]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    playBeep();
    setLastScanned(trimmed);
    onScanCode?.(trimmed);
    setManualCode("");
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setUploading(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Không thể tạo ảnh từ khung hình");
      const res = await wmsApi.uploadEvidenceFile(blob, "camera_snapshot.png");
      onSnapshotUploaded?.(res.url);
      onClose();
    } catch (err) {
      setCamError(err instanceof Error ? err.message : "Upload ảnh thất bại");
    } finally {
      setUploading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await wmsApi.uploadEvidenceFile(file, file.name);
      onSnapshotUploaded?.(res.url);
      onClose();
    } catch (err) {
      setCamError(err instanceof Error ? err.message : "Upload ảnh thất bại");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-sky-100 p-2 text-[#0F4C81]">
              <Camera className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{title}</h3>
              {hint && <p className="text-xs text-slate-500">{hint}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {mode === "SCAN" ? (
            <>
              <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-950">
                <div id={`qr-reader-${scannerId}`} className="min-h-[220px] w-full" />
              </div>

              {camStatus === "UNAVAILABLE" && camError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {camError}
                </div>
              )}

              {lastScanned && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="truncate">Đã quét: {lastScanned}</span>
                </div>
              )}

              {/* Manual & Demo Fallback */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Keyboard className="h-4 w-4 text-[#0F4C81]" />
                  <span>Chế độ Demo / Nhập mã thủ công (SKU, EAN-13, Lô, Pallet, RFID EPC)</span>
                </div>
                <form onSubmit={handleManualSubmit} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="VD: VNM-SC-100-CD hoặc LOT-... hoặc 893..."
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs focus:border-[#0F4C81] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c3c66]"
                  >
                    Xác nhận mã
                  </button>
                </form>

                {demoCodes.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {demoCodes.map((d) => (
                      <button
                        key={d.code}
                        type="button"
                        onClick={() => {
                          playBeep();
                          setLastScanned(d.code);
                          onScanCode?.(d.code);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-50"
                      >
                        <Sparkles className="h-3 w-3 text-sky-600" />
                        {d.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-950">
                <video ref={videoRef} autoPlay playsInline className="h-64 w-full object-cover" />
              </div>

              {camError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {camError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-4 w-4" />
                  Tải ảnh từ máy
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => void handleFileUpload(e)} />
                </label>

                <button
                  type="button"
                  disabled={camStatus !== "ACTIVE" || uploading}
                  onClick={() => void handleCaptureSnapshot()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c3c66] disabled:opacity-50"
                >
                  <Camera className="h-4 w-4" />
                  {uploading ? "Đang lưu..." : "Chụp ảnh bằng chứng"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
