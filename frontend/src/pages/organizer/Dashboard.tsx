import { Link } from "react-router-dom";
import { useEvents } from "../../api/hooks";
import { ErrorState, Loading } from "../../components/ui";
import { formatDateTime } from "../../lib/format";

export default function Dashboard() {
  const events = useEvents();

  if (events.isPending) return <Loading label="Loading events…" />;
  if (events.isError) return <ErrorState error={events.error} onRetry={() => void events.refetch()} />;

  return (
    <section>
      <h1>Events</h1>
      <p className="muted">Create events and ticket types in the Django admin.</p>
      {events.data.length === 0 && <p className="muted">No events yet.</p>}
      <ul className="list">
        {events.data.map((ev) => {
          const total = ev.ticket_types.reduce((n, t) => n + t.quota, 0);
          const sold = ev.ticket_types.reduce((n, t) => n + (t.quota - t.remaining), 0);
          return (
            <li key={ev.id} className="card">
              <div className="row">
                <h2>
                  <Link to={`/admin/events/${ev.id}`}>{ev.name}</Link>
                </h2>
                <span className={ev.is_published ? "badge badge-ok" : "badge"}>{ev.is_published ? "Published" : "Draft"}</span>
              </div>
              <p className="muted">
                {formatDateTime(ev.starts_at)}
                {ev.venue ? ` · ${ev.venue}` : ""}
              </p>
              <p>
                {sold} / {total} tickets sold
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
