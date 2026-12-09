import { Suspense, lazy } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { RequireRole } from "./auth/RequireRole";
import { homePathFor } from "./auth/paths";
import AppLayout from "./components/AppLayout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

// Screens are split into their own chunks: a phone only downloads the code of the role that is using it.
const Events = lazy(() => import("./pages/attendee/Events"));
const Tickets = lazy(() => import("./pages/attendee/Tickets"));
const Scan = lazy(() => import("./pages/staff/Scan"));
const Dashboard = lazy(() => import("./pages/organizer/Dashboard"));
const EventReport = lazy(() => import("./pages/organizer/EventReport"));
const Board = lazy(() => import("./pages/organizer/Board"));

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  return <Navigate to={user ? homePathFor(user.role) : "/login"} replace />;
}

function NotFound() {
  return (
    <section>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Go home</Link>
      </p>
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />

      {/* full-screen live board: no app chrome, meant for tablets and large displays */}
      <Route
        path="/admin/events/:id/board"
        element={
          <RequireRole roles={["organizer"]}>
            <ErrorBoundary>
              <Suspense fallback={<Loading />}>
                <Board />
              </Suspense>
            </ErrorBoundary>
          </RequireRole>
        }
      />

      <Route element={<AppLayout />}>
        <Route path="/" element={<HomeRedirect />} />

        {/* attendee */}
        <Route path="/events" element={<RequireRole roles={["attendee"]}><Events /></RequireRole>} />
        <Route path="/tickets" element={<RequireRole roles={["attendee"]}><Tickets /></RequireRole>} />

        {/* staff (organizers may scan too) */}
        <Route path="/scan" element={<RequireRole roles={["staff", "organizer"]}><Scan /></RequireRole>} />

        {/* organizer */}
        <Route path="/admin" element={<RequireRole roles={["organizer"]}><Dashboard /></RequireRole>} />
        <Route path="/admin/events/:id" element={<RequireRole roles={["organizer"]}><EventReport /></RequireRole>} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
