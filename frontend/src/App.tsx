import { Link, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { RequireRole } from "./auth/RequireRole";
import { homePathFor } from "./auth/paths";
import AppLayout from "./components/AppLayout";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Events from "./pages/attendee/Events";
import Tickets from "./pages/attendee/Tickets";
import Dashboard from "./pages/organizer/Dashboard";
import EventReport from "./pages/organizer/EventReport";
import Scan from "./pages/staff/Scan";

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
