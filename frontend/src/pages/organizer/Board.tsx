import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useEvent, useEventReport } from "../../api/hooks";
import { Alert, ErrorState, Loading } from "../../components/ui";
import { formatTime } from "../../lib/format";
import { useOnline } from "../../lib/useOnline";

/** Keeps a wall display or tablet awake while the board is on screen (where the browser allows it). */
function useWakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void sentinel.release();
          sentinel = null;
        }
      } catch {
        /* not allowed (battery saver, background tab...) */
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire(); // the lock is dropped when the tab is hidden
    };

    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, []);
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}

/**
 * Read-only live board for tablets and large displays: big numbers readable from a distance. It keeps showing
 * the last known data when the network drops and picks up by itself when the connection is back (polling +
 * refetch on reconnect), so nobody has to touch the screen.
 */
export default function Board() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const event = useEvent(id, valid);
  const report = useEventReport(id, valid);
  const online = useOnline();
  useWakeLock();

  if (!valid) return <Alert kind="error">Unknown event.</Alert>;

  const data = report.data;
  if (!data) {
    if (report.fetchStatus === "paused") {
      return <Alert kind="warn">Offline. The board will load by itself as soon as the connection returns.</Alert>;
    }
    if (report.isError) return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;
    return <Loading label="Loading live board…" />;
  }

  const rows = data.ticket_types;
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + pick(r), 0);
  const reconnecting = !online || report.isError || report.fetchStatus === "paused";
  const updated = formatTime(report.dataUpdatedAt);

  return (
    <main className="board-page board">
      <header className="board-head">
        <div>
          <h1>{event.data?.name ?? `Event ${id}`}</h1>
          {reconnecting ? (
            <p className="board-status board-status-warn" role="status">
              Reconnecting… showing data from {updated}
            </p>
          ) : (
            <p className="board-status">Live · updated {updated}</p>
          )}
        </div>
        <div className="board-actions">
          <Link className="btn btn-small" to={`/admin/events/${id}`}>
            Back
          </Link>
          <button type="button" className="btn btn-small" onClick={toggleFullscreen}>
            Full screen
          </button>
        </div>
      </header>

      <div className="board-totals">
        <div className="board-stat">
          <span className="board-value">
            {sum((r) => r.registered)}
            <span className="board-of"> / {sum((r) => r.quota)}</span>
          </span>
          <span className="board-label">Registered</span>
        </div>
        <div className="board-stat">
          <span className="board-value">{sum((r) => r.checked_in)}</span>
          <span className="board-label">Checked in</span>
        </div>
      </div>

      <ul className="board-rows">
        {rows.map((r) => {
          const pct = r.quota > 0 ? Math.min(100, Math.round((r.registered / r.quota) * 100)) : 0;
          return (
            <li key={r.id} className="board-row">
              <strong>{r.name}</strong>
              <div className="bar" role="img" aria-label={`${r.name}: ${r.registered} of ${r.quota} registered`}>
                <div className="bar-fill" style={{ width: `${pct}%` }} />
              </div>
              <span>
                {r.registered}/{r.quota} · {r.checked_in} in
              </span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
