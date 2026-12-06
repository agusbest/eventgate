import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { homePathFor } from "../auth/paths";
import { Alert } from "../components/ui";

// Demo logins are created by `python manage.py seed_demo`.
// Shown in `npm run dev`, or on a deployment that sets VITE_SHOW_DEMO_LOGINS=true.
const IS_DEV = import.meta.env.DEV;
const SHOW_DEMO = IS_DEV || import.meta.env.VITE_SHOW_DEMO_LOGINS === "true";
const DEMO_PASSWORD = "Demo-Pass-123";

// The organizer can export every registrant's personal data, so its password is never public on a deployment.
const DEMO_ACCOUNTS = [
  { username: "demo_attendee", role: "Attendee", hint: "Browse events, book a ticket, show the QR code", localOnly: false },
  { username: "demo_staff", role: "Staff", hint: "Scan tickets at the gate", localOnly: false },
  { username: "demo_organizer", role: "Organizer", hint: "Live report and CSV export", localOnly: true },
];

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from ?? homePathFor(user.role)} replace />;

  async function submit(u: string, p: string) {
    setBusy(true);
    setError(null);
    try {
      await login(u.trim(), p);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit(username, password);
  }

  const demoAccounts = DEMO_ACCOUNTS.filter((a) => IS_DEV || !a.localOnly);

  return (
    <main className="container narrow">
      <h1>EventGate</h1>
      <p className="muted">Log in to continue.</p>
      <form className="card form" onSubmit={onSubmit}>
        {error && <Alert kind="error">{error}</Alert>}
        <label htmlFor="username">Username</label>
        <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p>
        New here? <Link to="/signup">Create an attendee account</Link>
      </p>

      {SHOW_DEMO && (
        <section className="card" aria-labelledby="demo-title">
          <h2 id="demo-title">Demo accounts</h2>
          <p className="muted">
            Password for these accounts: <code>{DEMO_PASSWORD}</code>
          </p>
          <ul className="list tight">
            {demoAccounts.map((a) => (
              <li key={a.username} className="row">
                <div>
                  <strong>{a.role}</strong> · <code>{a.username}</code>
                  <div className="muted">{a.hint}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={busy}
                  onClick={() => {
                    setUsername(a.username);
                    setPassword(DEMO_PASSWORD);
                    void submit(a.username, DEMO_PASSWORD);
                  }}
                >
                  Log in
                </button>
              </li>
            ))}
          </ul>
          {!IS_DEV && (
            <p className="muted">
              This is a demo environment: please don't enter real personal data. The organizer account is not public
              because it can export attendee data; credentials are available on request.
            </p>
          )}
        </section>
      )}
    </main>
  );
}
