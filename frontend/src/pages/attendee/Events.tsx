import { Link } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { useEvents, useRegister, useRegistrations } from "../../api/hooks";
import { Alert, ErrorState, Loading } from "../../components/ui";
import { formatDateTime, formatPrice } from "../../lib/format";
import { useOnline } from "../../lib/useOnline";

export default function Events() {
  const events = useEvents();
  const registrations = useRegistrations();
  const register = useRegister();
  const online = useOnline();

  if (events.isPending) return <Loading label="Loading events…" />;
  if (events.isError) return <ErrorState error={events.error} onRetry={() => void events.refetch()} />;

  const registeredEvents = new Set(
    (registrations.data ?? []).filter((r) => r.status === "registered").map((r) => r.event),
  );

  return (
    <section>
      <h1>Events</h1>
      {register.isError && <Alert kind="error">{errorMessage(register.error)}</Alert>}
      {register.isSuccess && (
        <Alert kind="success">
          Ticket booked. <Link to="/tickets">Show my ticket</Link>
        </Alert>
      )}
      {events.data.length === 0 && <p className="muted">No events are open for registration yet.</p>}

      <ul className="list">
        {events.data.map((ev) => {
          const isRegistered = registeredEvents.has(ev.id);
          return (
            <li key={ev.id} className="card">
              <h2>{ev.name}</h2>
              <p className="muted">
                {formatDateTime(ev.starts_at)}
                {ev.venue ? ` · ${ev.venue}` : ""}
              </p>
              {isRegistered && (
                <p>
                  <span className="badge badge-ok">You're registered</span>
                </p>
              )}
              <ul className="list tight">
                {ev.ticket_types.map((t) => {
                  const buying = register.isPending && register.variables === t.id;
                  return (
                    <li key={t.id} className="row">
                      <div>
                        <strong>{t.name}</strong>
                        <div className="muted">
                          {formatPrice(t.price_idr)} · {t.remaining > 0 ? `${t.remaining} left` : "Sold out"}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={t.remaining === 0 || isRegistered || register.isPending || !online}
                        onClick={() => register.mutate(t.id)}
                      >
                        {buying ? "Booking…" : t.remaining === 0 ? "Sold out" : isRegistered ? "Registered" : "Get ticket"}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
