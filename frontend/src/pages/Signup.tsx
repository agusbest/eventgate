import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { homePathFor } from "../auth/paths";
import { Alert } from "../components/ui";

export default function Signup() {
  const { user, signup } = useAuth();
  const [form, setForm] = useState({ username: "", email: "", first_name: "", last_name: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homePathFor(user.role)} replace />;

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signup({ ...form, username: form.username.trim(), email: form.email.trim() });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="container narrow">
      <h1>Create account</h1>
      <form className="card form" onSubmit={onSubmit}>
        {error && <Alert kind="error">{error}</Alert>}
        <label htmlFor="first_name">First name</label>
        <input id="first_name" value={form.first_name} onChange={set("first_name")} autoComplete="given-name" required />
        <label htmlFor="last_name">Last name</label>
        <input id="last_name" value={form.last_name} onChange={set("last_name")} autoComplete="family-name" />
        <label htmlFor="email">Email</label>
        <input id="email" type="email" value={form.email} onChange={set("email")} autoComplete="email" required />
        <label htmlFor="username">Username</label>
        <input id="username" value={form.username} onChange={set("username")} autoComplete="username" required />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </main>
  );
}
