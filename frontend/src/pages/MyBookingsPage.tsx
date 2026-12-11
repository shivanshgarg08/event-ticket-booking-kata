import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, bookingsApi, eventsApi } from "../lib/api";
import { formatINR } from "../lib/currency";
import { formatDateTime, getCategoryGradient } from "../lib/format";
import type { Booking, BookingStatus, Event } from "../types/api";

type StatusTab = "all" | BookingStatus;

const STATUS_TABS: Array<{ key: StatusTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "confirmed", label: "Confirmed" },
  { key: "cancelled", label: "Cancelled" },
];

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

/** Authenticated user's booking history with status tabs and inline atomic cancellation. */
export function MyBookingsPage() {
  const [activeTab, setActiveTab] = useState<StatusTab>("all");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [eventsById, setEventsById] = useState<Record<string, Event>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<Record<string, boolean>>({});

  const fetchBookings = useCallback(async (tab: StatusTab) => {
    setIsLoading(true);
    setError(null);
    const statusFilter: BookingStatus | undefined =
      tab === "all" ? undefined : tab;
    try {
      const [bookingList, eventList] = await Promise.all([
        bookingsApi.list(statusFilter),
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
    void fetchBookings(activeTab);
  }, [fetchBookings, activeTab]);

  const summary = useMemo(() => {
    let activeTickets = 0;
    let totalSpent = 0;
    for (const bk of bookings) {
      if (bk.status === "confirmed") {
        activeTickets += bk.tickets;
        const price = Number(bk.total_price);
        if (Number.isFinite(price)) {
          totalSpent += price;
        }
      }
    }
    return {
      totalBookings: bookings.length,
      activeTickets,
      totalSpent,
    };
  }, [bookings]);

  const handleConfirmCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setCancelError(null);
    try {
      const updated = await bookingsApi.cancel(bookingId);
      setBookings((prev) =>
        activeTab === "confirmed"
          ? prev.filter((item) => item.id !== bookingId)
          : prev.map((item) => (item.id === bookingId ? updated : item))
      );
      setConfirmingId(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setCancelError(
          `Cancellation conflict: ${err.message}. Updating booking status.`
        );
        setBookings((prev) =>
          activeTab === "confirmed"
            ? prev.filter((item) => item.id !== bookingId)
            : prev.map((item) =>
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
            Manage your digital ticket passes, active reservations, and
            cancellations.
          </p>
        </div>
        <Link
          to="/"
          className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-3"
        >
          Browse Events
        </Link>
      </div>

      {/* Booking History Summary Strip */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Total Bookings
          </p>
          <p
            data-testid="summary-total-bookings"
            className="mt-1.5 text-2xl font-bold text-ink-primary tabular-nums-data"
          >
            {summary.totalBookings}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Active Tickets
          </p>
          <p
            data-testid="summary-active-tickets"
            className="mt-1.5 text-2xl font-bold text-ink-primary tabular-nums-data"
          >
            {summary.activeTickets}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
            Total Spent
          </p>
          <p
            data-testid="summary-total-spent"
            className="mt-1.5 text-2xl font-bold text-ink-primary tabular-nums-data"
          >
            {formatINR(summary.totalSpent)}
          </p>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div
        className="mt-6 flex items-center gap-2 border-b border-border-subtle pb-3"
        role="tablist"
        aria-label="Filter bookings by status"
      >
        {STATUS_TABS.map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.key)}
              className={`rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition-colors ${
                isSelected
                  ? "border-accent bg-accent text-white"
                  : "border-border-subtle bg-surface-1 text-ink-secondary hover:border-border-strong hover:text-ink-primary"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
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
              onClick={() => void fetchBookings(activeTab)}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Retry
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-12 text-center">
            <h2 className="text-lg font-semibold text-ink-primary">
              {activeTab === "all"
                ? "No bookings yet"
                : `No ${activeTab} bookings`}
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Explore upcoming concerts, comedy shows, and cinema premieres to
              book your seats.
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
              const eventTitle =
                booking.event_title ??
                linkedEvent?.name ??
                `Event ${booking.event_id.slice(0, 8)}`;
              const eventVenue = booking.event_venue ?? linkedEvent?.venue;
              const eventCity = linkedEvent?.city;
              const venueLabel = [eventVenue, eventCity]
                .filter(Boolean)
                .join(", ");
              const eventDate = booking.event_date ?? linkedEvent?.date_time;
              const thumbnailUrl =
                booking.event_thumbnail_url ??
                linkedEvent?.thumbnail_url ??
                null;
              const showThumb =
                Boolean(thumbnailUrl) && !failedThumbnails[booking.id];
              const fallbackGradient = getCategoryGradient(
                linkedEvent?.category ?? "music"
              );

              const shortRef = `SP-${booking.id.slice(0, 4).toUpperCase()}`;
              const isConfirmed = booking.status === "confirmed";
              const isConfirming = confirmingId === booking.id;
              const isCancelling = cancellingId === booking.id;

              return (
                <article
                  key={booking.id}
                  data-testid={`booking-row-${booking.id}`}
                  className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <Link
                        to={`/events/${booking.event_id}`}
                        className={`relative block aspect-video w-full shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-gradient-to-br ${fallbackGradient} sm:w-40`}
                      >
                        {showThumb ? (
                          <img
                            src={thumbnailUrl ?? undefined}
                            alt={eventTitle}
                            onError={() =>
                              setFailedThumbnails((prev) => ({
                                ...prev,
                                [booking.id]: true,
                              }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="flex h-full w-full items-center justify-center p-3 text-center"
                          >
                            <span className="text-[11px] font-semibold uppercase tracking-widest text-ink-primary/70">
                              StagePass
                            </span>
                          </div>
                        )}
                      </Link>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Link
                            to={`/events/${booking.event_id}`}
                            className="text-lg font-semibold text-ink-primary transition-colors hover:text-accent"
                          >
                            {eventTitle}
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

                        {(venueLabel || eventDate) && (
                          <p className="text-sm text-ink-secondary">
                            {[
                              venueLabel || null,
                              eventDate ? formatDateTime(eventDate) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs text-ink-muted tabular-nums-data">
                          <span>
                            Ticket ID:{" "}
                            <strong className="font-mono font-semibold text-ink-secondary">
                              {shortRef}
                            </strong>
                          </span>
                          <span>
                            Seats:{" "}
                            <strong className="font-semibold text-ink-primary">
                              {booking.tickets}
                            </strong>
                          </span>
                          <span>
                            Total Paid:{" "}
                            <strong className="font-semibold text-ink-primary">
                              {formatINR(booking.total_price)}
                            </strong>
                          </span>
                          <span>Booked: {formatDateTime(booking.booked_at)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Link
                        to={`/events/${booking.event_id}`}
                        className="rounded-xl border border-border-strong bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-3"
                      >
                        View Event
                      </Link>

                      {isConfirmed && (
                        <>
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
                        </>
                      )}
                    </div>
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
