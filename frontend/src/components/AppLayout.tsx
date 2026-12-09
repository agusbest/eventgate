import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";
import type { Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useOnline } from "../lib/useOnline";
import { ErrorBoundary } from "./ErrorBoundary";
import { Loading } from "./ui";

const NAV: Record<Role, { to: string; label: string }[]> = {
  attendee: [
    { to: "/events", label: "Events" },
    { to: "/tickets", label: "My tickets" },
  ],
  staff: [{ to: "/scan", label: "Scan" }],
  organizer: [
    { to: "/admin", label: "Dashboard" },
    { to: "/scan", label: "Scan" },
  ],
};

export default function AppLayout() {
  const { user, logout } = useAuth();
  const online = useOnline();
  const links = user ? NAV[user.role] : [];

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="app-header">
        <div className="container header-inner">
          <NavLink to="/" className="brand">
            EventGate
          </NavLink>
          <nav aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          {user && (
            <div className="user">
              <span className="muted">{user.first_name || user.username}</span>
              <button type="button" className="btn btn-small" onClick={logout}>
                Log out
              </button>
            </div>
          )}
        </div>
      </header>
      {!online && (
        <div className="offline-banner" role="status">
          You're offline. Saved data is shown and may be out of date.
        </div>
      )}
      <main id="main" tabIndex={-1} className="container">
        <ErrorBoundary>
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </>
  );
}
