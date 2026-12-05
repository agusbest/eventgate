import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useRegistrations } from "../../api/hooks";
import type { Registration } from "../../api/types";
import { Alert, ErrorState, Loading } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { useOnline } from "../../lib/useOnline";

function TicketCard({ reg }: { reg: Registration }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(reg.qr_token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <li className="card ticket">
      <h2>{reg.event_name}</h2>
      <p className="muted">
        {reg.ticket_name} · booked {formatDateTime(reg.created_at)}
      </p>
      <div className="qr" role="img" aria-label={`QR code for ${reg.event_name}, ${reg.ticket_name} ticket`}>
        <QRCodeSVG value={reg.qr_token} size={220} level="M" marginSize={2} />
      </div>
      <p className="muted">Show this code at the gate.</p>
      <details>
        <summary>Can't scan? Show the code</summary>
        <code className="token">{reg.qr_token}</code>
        <button type="button" className="btn btn-small" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy code"}
        </button>
      </details>
    </li>
  );
}

export default function Tickets() {
  const registrations = useRegistrations();
  const online = useOnline();

  if (registrations.isPending) {
    return registrations.fetchStatus === "paused" ? (
      <Alert kind="warn">You're offline and your tickets haven't been saved on this device yet. Reconnect once to load them.</Alert>
    ) : (
      <Loading label="Loading tickets…" />
    );
  }
  if (registrations.isError) return <ErrorState error={registrations.error} onRetry={() => void registrations.refetch()} />;

  const active = registrations.data.filter((r) => r.status === "registered");

  return (
    <section>
      <h1>My tickets</h1>
      {!online && <Alert kind="info">Offline: your saved tickets still work at the gate.</Alert>}
      {active.length === 0 ? (
        <p className="muted">
          No tickets yet. <Link to="/events">Browse events</Link>
        </p>
      ) : (
        <ul className="list">
          {active.map((r) => (
            <TicketCard key={r.id} reg={r} />
          ))}
        </ul>
      )}
    </section>
  );
}
