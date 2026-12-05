import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, api, errorMessage } from "../../api/client";
import type { CheckInResult } from "../../api/types";
import { QrScanner } from "../../components/QrScanner";
import { Alert } from "../../components/ui";
import { formatTime } from "../../lib/format";
import { enqueueScan, loadQueue, removeScan } from "../../lib/scanQueue";
import { useOnline } from "../../lib/useOnline";

type Outcome =
  | { kind: "ok"; data: CheckInResult; at: number; synced?: boolean }
  | { kind: "repeat"; data: CheckInResult; at: number; synced?: boolean }
  | { kind: "queued"; at: number }
  | { kind: "error"; message: string; at: number; synced?: boolean };

const fromResult = (data: CheckInResult, synced?: boolean): Outcome => ({
  kind: data.already_checked_in ? "repeat" : "ok",
  data,
  at: Date.now(),
  synced,
});

const DEBOUNCE_MS = 4000; // the camera reports the same code many times per second

function ResultCard({ outcome }: { outcome: Outcome | undefined }) {
  // aria-live wrapper stays mounted so screen readers announce every new result
  return (
    <div className="result-wrap" aria-live="assertive">
      {!outcome && <p className="muted">Ready. Scan a ticket to check someone in.</p>}
      {outcome?.kind === "ok" && (
        <div className="result result-ok">
          <p className="result-title">✓ Checked in</p>
          <p className="result-name">{outcome.data.attendee_name}</p>
          <p>
            {outcome.data.ticket} · {outcome.data.attendee_email}
          </p>
        </div>
      )}
      {outcome?.kind === "repeat" && (
        <div className="result result-warn">
          <p className="result-title">Already checked in</p>
          <p className="result-name">{outcome.data.attendee_name}</p>
          <p>First scan at {formatTime(outcome.data.checked_in_at)}</p>
        </div>
      )}
      {outcome?.kind === "queued" && (
        <div className="result result-warn">
          <p className="result-title">Saved offline</p>
          <p>This scan will sync automatically when the connection is back.</p>
        </div>
      )}
      {outcome?.kind === "error" && (
        <div className="result result-error">
          <p className="result-title">✗ Not accepted</p>
          <p>{outcome.message}</p>
        </div>
      )}
    </div>
  );
}

function summarize(o: Outcome): string {
  const time = formatTime(o.at);
  switch (o.kind) {
    case "ok":
      return `${time} · ${o.data.attendee_name} checked in${o.synced ? " (synced)" : ""}`;
    case "repeat":
      return `${time} · ${o.data.attendee_name} already checked in${o.synced ? " (synced)" : ""}`;
    case "queued":
      return `${time} · saved offline`;
    case "error":
      return `${time} · rejected: ${o.message}${o.synced ? " (synced)" : ""}`;
  }
}

export default function Scan() {
  const online = useOnline();
  const [history, setHistory] = useState<Outcome[]>([]);
  const [pending, setPending] = useState<number>(() => loadQueue().length);
  const [manual, setManual] = useState("");
  const last = useRef({ token: "", at: 0 });
  const flushing = useRef(false);

  const record = useCallback((o: Outcome) => {
    setHistory((h) => [o, ...h].slice(0, 20));
    if ("vibrate" in navigator) navigator.vibrate(o.kind === "error" ? [120, 60, 120] : 60);
  }, []);

  const queueScan = useCallback(
    (token: string) => {
      enqueueScan(token);
      setPending(loadQueue().length);
      record({ kind: "queued", at: Date.now() });
    },
    [record],
  );

  const handleToken = useCallback(
    async (raw: string) => {
      const token = raw.trim();
      if (!token) return;
      const now = Date.now();
      if (last.current.token === token && now - last.current.at < DEBOUNCE_MS) return;
      last.current = { token, at: now };

      if (!navigator.onLine) {
        queueScan(token);
        return;
      }
      try {
        record(fromResult(await api.checkIn(token)));
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) queueScan(token);
        else record({ kind: "error", message: errorMessage(e), at: Date.now() });
      }
    },
    [queueScan, record],
  );

  /** Replay queued scans in order. Stops at the first network failure and keeps the rest. */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (const item of loadQueue()) {
        try {
          record(fromResult(await api.checkIn(item.token), true));
          removeScan(item.token);
        } catch (e) {
          if (e instanceof ApiError && e.status === 0) break; // still offline
          removeScan(item.token); // the server rejected it: drop it, but tell the staff member
          record({ kind: "error", message: errorMessage(e), at: Date.now(), synced: true });
        }
      }
    } finally {
      flushing.current = false;
      setPending(loadQueue().length);
    }
  }, [record]);

  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  function onManualSubmit(e: FormEvent) {
    e.preventDefault();
    void handleToken(manual);
    setManual("");
  }

  return (
    <section>
      <h1>Scan tickets</h1>
      {!online && <Alert kind="warn">Offline: scans are saved on this device and sync automatically.</Alert>}

      <ResultCard outcome={history[0]} />
      <QrScanner onScan={(text) => void handleToken(text)} />

      <form className="manual" onSubmit={onManualSubmit}>
        <label htmlFor="manual-token">Or enter the ticket code</label>
        <div className="row">
          <input
            id="manual-token"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <button className="btn btn-primary" type="submit">
            Check in
          </button>
        </div>
      </form>

      {pending > 0 && (
        <Alert kind="warn">
          <p>
            {pending} scan{pending === 1 ? "" : "s"} waiting to sync.
          </p>
          <button type="button" className="btn btn-small" disabled={!online} onClick={() => void flush()}>
            Sync now
          </button>
        </Alert>
      )}

      {history.length > 1 && (
        <>
          <h2>Recent scans</h2>
          <ul className="history">
            {history.map((o, i) => (
              <li key={`${o.at}-${i}`} className={`history-${o.kind}`}>
                {summarize(o)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
