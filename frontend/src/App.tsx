import { BrowserRouter, Route, Routes, useParams } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";

function DiscoverPlaceholder() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border-subtle bg-surface-1 p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          Discover Live Experiences
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink-primary">
          Event Ticket Booking System
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-ink-secondary">
          Browse curated concerts, comedy specials, and festivals. Event catalog
          and filtering will be wired in the next slice.
        </p>
      </div>
    </section>
  );
}

function EventDetailPlaceholder() {
  const { id } = useParams<{ id: string }>();
  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border-subtle bg-surface-1 p-8">
        <h1 className="text-2xl font-bold text-ink-primary">Event Details</h1>
        <p className="mt-2 text-sm text-ink-secondary tabular-nums-data">
          Event ID: {id}
        </p>
      </div>
    </section>
  );
}

function BookingsPlaceholder() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border-subtle bg-surface-1 p-8">
        <h1 className="text-2xl font-bold text-ink-primary">My Bookings</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Your confirmed and cancelled ticket bookings will appear here.
        </p>
      </div>
    </section>
  );
}

function AdminPlaceholder() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-border-subtle bg-surface-1 p-8">
        <h1 className="text-2xl font-bold text-ink-primary">Admin Dashboard</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Create, update, and manage live events.
        </p>
      </div>
    </section>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-canvas text-ink-primary">
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<DiscoverPlaceholder />} />
              <Route path="/events/:id" element={<EventDetailPlaceholder />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/bookings"
                element={
                  <ProtectedRoute>
                    <BookingsPlaceholder />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requireAdmin>
                    <AdminPlaceholder />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
