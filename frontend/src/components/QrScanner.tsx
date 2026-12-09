import { useEffect, useId, useRef, useState } from "react";

type ScannerInstance = import("html5-qrcode").Html5Qrcode;

/**
 * Camera QR scanner. The camera starts on a button press (a user gesture is what browsers want for the
 * permission prompt, and it saves battery between scans). The scanning library is large, so it is only
 * downloaded the first time the camera is started.
 */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  const elementId = "qr-" + useId().replace(/:/g, "");
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep the latest callback without restarting the camera when the parent re-renders.
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!running) return;
    let cancelled = false;
    let started = false;
    let scanner: ScannerInstance | null = null;

    const stopNow = () => {
      const s = scanner;
      if (s) {
        s.stop()
          .then(() => s.clear())
          .catch(() => {
            /* scanner was not running */
          });
      }
    };

    setLoading(true);
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(elementId);
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (text) => onScanRef.current(text),
          undefined,
        );
        started = true;
        if (cancelled) stopNow(); // stopped by the user while the camera was still starting
      } catch (e: unknown) {
        if (cancelled) return;
        setError(
          window.isSecureContext
            ? `Could not start the camera: ${e instanceof Error ? e.message : String(e)}`
            : "The camera needs HTTPS (or localhost). Use the manual field below.",
        );
        setRunning(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (started) stopNow();
    };
  }, [running, elementId]);

  return (
    <div className="scanner">
      <div id={elementId} className="scanner-view" hidden={!running} />
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className={running ? "btn" : "btn btn-primary"}
        onClick={() => {
          setError(null);
          setRunning((r) => !r);
        }}
      >
        {running ? (loading ? "Starting camera…" : "Stop camera") : "Start camera"}
      </button>
    </div>
  );
}
