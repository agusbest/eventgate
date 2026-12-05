import { Html5Qrcode } from "html5-qrcode";
import { useEffect, useId, useRef, useState } from "react";

/**
 * Camera QR scanner. The camera starts on a button press (a user gesture is what browsers want for the
 * permission prompt, and it saves battery between scans).
 */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  const elementId = "qr-" + useId().replace(/:/g, "");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep the latest callback without restarting the camera when the parent re-renders.
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!running) return;
    const scanner = new Html5Qrcode(elementId);
    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => onScanRef.current(text),
        undefined,
      )
      .catch((e: unknown) => {
        setError(
          window.isSecureContext
            ? `Could not start the camera: ${e instanceof Error ? e.message : String(e)}`
            : "The camera needs HTTPS (or localhost). Use the manual field below.",
        );
        setRunning(false);
      });
    return () => {
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {
          /* scanner was not running */
        });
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
        {running ? "Stop camera" : "Start camera"}
      </button>
    </div>
  );
}
