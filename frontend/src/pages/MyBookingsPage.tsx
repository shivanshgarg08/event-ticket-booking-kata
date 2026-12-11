import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, bookingsApi, eventsApi } from "../lib/api";
import { formatDateTime, formatPrice } from "../lib/format";
import type { Booking, Event } from "../types/api";

function BookingsSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading bookings">
      {Array.from({ length: 3 }).map((_, idx) => (
        <div
          key={idx}
          className="h-28 rounded-2xl border border-border-subtle bg-surface-1 p-6 animate-pulse"
        >
          <div className="h-5 w-1/3 rounded bg-surface-2" />
          <div className="mt-3 h-4 w-1/2 rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

/** Authenticated user's booking history with inline atomic cancellation. */
export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [eventsById, setEventsById] = useState<Record<string, Event>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [bookingList, eventList] = await Promise.all([
        bookingsApi.list(),
        eventsApi.list().catch(() => [] as Event[]),
      ]);
      setBookings(bookingList);
      const map: Record<string, Event> = {};
      for (const ev of eventList) {
        map[ev.id] = ev;
      }
      setEventsById(map);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to load your bookings right now.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBookings();
  }, [fetchBookings]);

  const handleConfirmCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setCancelError(null);
    try {
      const updated = await bookingsApi.cancel(bookingId);
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? updated : item))
      );
      setConfirmingId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setCancelError(
          `Cancellation conflict: ${err.message}. Updating booking status.`
        );
        setBookings((prev) =>
          prev.map((item) =>
            item.id === bookingId ? { ...item, status: "cancelled" } : item
          )
        );
        setConfirmingId(null);
      } else if (err instanceof ApiError) {
        setCancelError(err.message);
      } else {
        setCancelError("Failed to cancel booking. Please try again.");
      }
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage your confirmed tickets and cancellation history.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-3"
        >
          Browse Events
        </Link>
      </div>

      {cancelError && (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-status-danger/30 bg-status-danger/10 p-4 text-sm text-status-danger"
        >
          {cancelError}
        </div>
      )}

      <div className="mt-6">
        {isLoading ? (
          <BookingsSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-status-danger/30 bg-status-danger/10 p-6 sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="text-base font-semibold text-status-danger">
                Could not load bookings
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void fetchBookings()}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Retry
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-12 text-center">
            <h2 className="text-lg font-semibold text-ink-primary">
              No bookings yet
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Explore upcoming concerts, comedy shows, and festivals to book
              your first seats.
            </p>
            <Link
              to="/"
              className="mt-5 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Discover Events
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {bookings.map((booking) => {
              const linkedEvent = eventsById[booking.event_id];
              const isConfirmed = booking.status === "confirmed";
              const isConfirming = confirmingId === booking.id;
              const isCancelling = cancellingId === booking.id;

              return (
                <article
                  key={booking.id}
                  data-testid={`booking-row-${booking.id}`}
                  className="rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          to={`/events/${booking.event_id}`}
                          className="text-lg font-semibold text-ink-primary hover:text-accent transition-colors"
                        >
                          {linkedEvent
                            ? linkedEvent.name
                            : `Event ${booking.event_id.slice(0, 8)}`}
                        </Link>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            isConfirmed
                              ? "border-status-success/30 bg-status-success/15 text-status-success"
                              : "border-border-strong bg-surface-3 text-ink-secondary"
                          }`}
                        >
                          {booking.status}
                        </span>
                      </div>

                      {linkedEvent && (
                        <p className="text-sm text-ink-secondary">
                          {linkedEvent.venue} ·{" "}
                          {formatDateTime(linkedEvent.date_time)}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs text-ink-muted tabular-nums-data">
                        <span>
                          Seats:{" "}
                          <strong className="font-semibold text-ink-primary">
                            {booking.tickets}
                          </strong>
                        </span>
                        <span>
                          Total:{" "}
                          <strong className="font-semibold text-ink-primary">
                            {formatPrice(booking.total_price)}
                          </strong>
                        </span>
                        <span>Booked: {formatDateTime(booking.booked_at)}</span>
                      </div>
                    </div>

                    {isConfirmed && (
                      <div className="flex shrink-0 items-center gap-2">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() =>
                                void handleConfirmCancel(booking.id)
                              }
                              className="rounded-xl bg-status-danger px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                              {isCancelling
                                ? "Cancelling..."
                                : "Confirm Cancel"}
                            </button>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() => setConfirmingId(null)}
                              className="rounded-xl border border-border-strong bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-surface-3 disabled:opacity-50"
                            >
                              Keep Booking
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelError(null);
                              setConfirmingId(booking.id);
                            }}
                            className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3.5 py-2 text-xs font-semibold text-status-danger transition-colors hover:bg-status-danger/20"
                          >
                            Cancel Booking
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
