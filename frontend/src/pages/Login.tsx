import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { homePathFor } from "../auth/paths";
import { Alert } from "../components/ui";

// Demo logins are created by `python manage.py seed_demo`.
// Shown only in `npm run dev` or when VITE_SHOW_DEMO_LOGINS=true. Never enable this on a public deployment.
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_LOGINS === "true";
const DEMO_PASSWORD = "Demo-Pass-123";
const DEMO_ACCOUNTS = [
  { username: "demo_attendee", role: "Attendee", hint: "Browse events, book a ticket, show the QR code" },
  { username: "demo_staff", role: "Staff", hint: "Scan tickets at the gate" },
  { username: "demo_organizer", role: "Organizer", hint: "Live report and CSV export" },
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
          <h2 id="demo-title">Demo accounts (testing only)</h2>
          <p className="muted">
            Created by <code>python manage.py seed_demo</code>. Password for all: <code>{DEMO_PASSWORD}</code>
          </p>
          <ul className="list tight">
            {DEMO_ACCOUNTS.map((a) => (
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
        </section>
      )}
    </main>
  );
}
