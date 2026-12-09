import { useMutation } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api, errorMessage } from "../../api/client";
import { useEvent, useEventReport } from "../../api/hooks";
import { Alert, ErrorState, Loading } from "../../components/ui";
import { downloadBlob, formatTime } from "../../lib/format";

export default function EventReport() {
  const id = Number(useParams().id);
  const valid = Number.isInteger(id) && id > 0;
  const event = useEvent(id, valid);
  const report = useEventReport(id, valid);

  const exportCsv = useMutation({
    mutationFn: async () => downloadBlob(await api.exportCsv(id), `event-${id}-registrations.csv`),
    networkMode: "always",
  });

  if (!valid) return <Alert kind="error">Unknown event.</Alert>;
  if (report.isPending) return <Loading label="Loading report…" />;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => void report.refetch()} />;

  const rows = report.data.ticket_types;
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + pick(r), 0);

  return (
    <section>
      <p>
        <Link to="/admin">← All events</Link>
      </p>
      <h1>{event.data?.name ?? `Event ${id}`}</h1>
      <p>
        <Link className="btn btn-small" to={`/admin/events/${id}/board`}>
          Open live board (tablet / large display)
        </Link>
      </p>
      <p className="muted" aria-live="off">
        Live: refreshes every 5 seconds · updated {formatTime(report.dataUpdatedAt)}
        {report.isFetching ? " · refreshing…" : ""}
      </p>

      <div className="stats">
        <div className="card stat">
          <span className="stat-value">
            {sum((r) => r.registered)} / {sum((r) => r.quota)}
          </span>
          <span className="muted">registered</span>
        </div>
        <div className="card stat">
          <span className="stat-value">{sum((r) => r.checked_in)}</span>
          <span className="muted">checked in</span>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Ticket</th>
              <th scope="col">Registered</th>
              <th scope="col">Checked in</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.name}</th>
                <td>
                  <progress max={r.quota || 1} value={r.registered} aria-label={`${r.name} registered`} />{" "}
                  {r.registered}/{r.quota}
                </td>
                <td>
                  <progress max={r.registered || 1} value={r.checked_in} aria-label={`${r.name} checked in`} />{" "}
                  {r.checked_in}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Export</h2>
      <p className="muted">The CSV contains personal data (names, emails, phone numbers). Every export is recorded in the audit log.</p>
      {exportCsv.isError && <Alert kind="error">{errorMessage(exportCsv.error)}</Alert>}
      <button type="button" className="btn btn-primary" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate()}>
        {exportCsv.isPending ? "Preparing…" : "Download CSV"}
      </button>
    </section>
  );
}
