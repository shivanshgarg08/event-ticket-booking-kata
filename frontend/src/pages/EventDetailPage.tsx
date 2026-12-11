import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { VideoPreviewModal } from "../components/VideoPreviewModal";
import { useAuth } from "../context/AuthContext";
import { ApiError, eventsApi } from "../lib/api";
import { formatINR } from "../lib/currency";
import {
  formatDateTime,
  formatEventDate,
  formatEventTime,
  getCategoryGradient,
} from "../lib/format";
import type { Booking, Event } from "../types/api";

function DetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 animate-pulse">
      <div className="space-y-6 lg:col-span-7">
        <div className="h-56 rounded-2xl bg-surface-2" />
        <div className="h-40 rounded-2xl bg-surface-2" />
      </div>
      <div className="lg:col-span-5">
        <div className="h-72 rounded-2xl bg-surface-2" />
      </div>
    </div>
  );
}

/** BookMyShow-inspired Event Detail & sticky Ticket Booking page. */
export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { user } = useAuth();

  const [event, setEvent] = useState<Event | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tickets, setTickets] = useState<number>(1);
  const [isBooking, setIsBooking] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(
    null
  );
  const [heroImgError, setHeroImgError] = useState<boolean>(false);
  const [isTrailerOpen, setIsTrailerOpen] = useState<boolean>(false);
  const [relatedEvents, setRelatedEvents] = useState<Event[]>([]);

  const loadEvent = useCallback(async (eventId: string) => {
    setIsLoading(true);
    setLoadError(null);
    setRelatedEvents([]);
    try {
      const data = await eventsApi.get(eventId);
      setEvent(data);
      setHeroImgError(false);
      setTickets((prev) => {
        const maxSelectable = Math.min(10, data.seats_available);
        if (maxSelectable <= 0) return 1;
        return Math.min(Math.max(1, prev), maxSelectable);
      });
      void eventsApi
        .getRelated(eventId)
        .then((related) => {
          if (Array.isArray(related)) {
            setRelatedEvents(related.slice(0, 4));
          }
        })
        .catch(() => {
          // Related events are supplementary; ignore fetch errors.
        });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to load event details. Please try again.";
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!id) {
      setLoadError("Event ID is missing.");
      setIsLoading(false);
      return;
    }
    void loadEvent(id);
  }, [id, loadEvent]);

  const refreshAvailability = useCallback(async (eventId: string) => {
    try {
      const fresh = await eventsApi.get(eventId);
      setEvent(fresh);
      setTickets((prev) => {
        const maxSelectable = Math.min(10, fresh.seats_available);
        if (maxSelectable <= 0) return 1;
        return Math.min(Math.max(1, prev), maxSelectable);
      });
    } catch {
      // Keep existing event state if background refresh fails.
    }
  }, []);

  const handleBook = async () => {
    if (!event || !user || event.seats_available === 0) return;

    setIsBooking(true);
    setBookingError(null);
    setConfirmedBooking(null);

    try {
      const booking = await eventsApi.book(event.id, tickets);
      setConfirmedBooking(booking);
      setEvent((prev) => {
        if (!prev) return prev;
        const remaining = Math.max(0, prev.seats_available - booking.tickets);
        const maxSelectable = Math.min(10, remaining);
        setTickets(maxSelectable > 0 ? 1 : 1);
        return {
          ...prev,
          seats_available: remaining,
        };
      });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 400)) {
        setBookingError(
          err.status === 409
            ? `Seat conflict: ${err.message}. Availability has been refreshed.`
            : err.message
        );
        await refreshAvailability(event.id);
      } else if (err instanceof ApiError) {
        setBookingError(err.message);
      } else {
        setBookingError("Could not complete booking. Please try again.");
      }
    } finally {
      setIsBooking(false);
    }
  };

  if (isLoading) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <DetailSkeleton />
      </section>
    );
  }

  if (loadError || !event) {
    return (
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <div
          role="alert"
          className="rounded-2xl border border-status-danger/30 bg-status-danger/10 p-8"
        >
          <h1 className="text-xl font-bold text-status-danger">
            Event Unavailable
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            {loadError ?? "Event not found."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {id && (
              <button
                type="button"
                onClick={() => void loadEvent(id)}
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
              >
                Retry
              </button>
            )}
            <Link
              to="/"
              className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary hover:bg-surface-3"
            >
              Back to Discover
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const isExternal = event.booking_mode === "external";
  const maxSeats = Math.min(10, event.seats_available);
  const isSoldOut = event.seats_available === 0;
  const totalAmount = tickets * Number(event.ticket_price);
  const gradient = getCategoryGradient(event.category);
  const showHeroImage = Boolean(event.thumbnail_url) && !heroImgError;
  const organizerLabel = event.organizer_name?.trim() || "StagePass Originals";
  const mapsQuery = encodeURIComponent(
    `${event.venue}${event.city ? ` ${event.city}` : ""}`.trim()
  );
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink-primary"
        >
          <span aria-hidden="true">←</span>
          Back to Discover
        </Link>
      </div>

      {/* Full-width Dark Editorial Hero Banner */}
      <div
        className={`relative mb-8 overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br ${gradient}`}
      >
        {showHeroImage && (
          <img
            src={event.thumbnail_url ?? undefined}
            alt={event.name}
            onError={() => setHeroImgError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/60 to-black/35"
        />

        <div className="relative z-10 flex min-h-[240px] flex-col justify-between p-6 sm:min-h-[300px] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-white/15 bg-black/50 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-ink-primary backdrop-blur-sm">
                {event.category}
              </span>
              {event.media_type === "movie" && (
                <span className="rounded-full border border-accent/40 bg-accent/20 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-primary backdrop-blur-sm">
                  Movie
                </span>
              )}
            </div>
            <span className="rounded-md bg-black/45 px-2.5 py-1 font-mono text-xs text-ink-secondary backdrop-blur-sm">
              {event.event_code}
            </span>
          </div>

          <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-4xl">
                {event.name}
              </h1>

              <div className="mt-4 flex flex-wrap gap-3 text-sm text-ink-primary/90">
                <div className="rounded-xl border border-white/15 bg-black/45 px-3.5 py-2 backdrop-blur-sm">
                  <span className="block text-[10px] uppercase tracking-wider text-ink-muted">
                    Date &amp; Time
                  </span>
                  <span className="font-medium">
                    {formatEventDate(event.date_time)}
                    {formatEventTime(event.date_time)
                      ? ` · ${formatEventTime(event.date_time)}`
                      : ""}
                  </span>
                </div>
                <div className="rounded-xl border border-white/15 bg-black/45 px-3.5 py-2 backdrop-blur-sm">
                  <span className="block text-[10px] uppercase tracking-wider text-ink-muted">
                    Venue
                  </span>
                  <span className="font-medium">
                    {event.city ? `${event.venue} · ${event.city}` : event.venue}
                  </span>
                </div>
              </div>
            </div>

            {event.video_url && (
              <button
                type="button"
                onClick={() => setIsTrailerOpen(true)}
                className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-white/20 bg-accent px-5 py-3 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-accent-hover sm:self-end"
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
                Watch Trailer / Preview
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Event Metadata */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-6">
            <h2 className="text-base font-semibold text-ink-primary">
              About This {event.media_type === "movie" ? "Screening" : "Event"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              {event.media_type === "movie"
                ? `Catch ${event.name} at ${event.venue}${event.city ? ` in ${event.city}` : ""} on ${formatEventDate(event.date_time)}${formatEventTime(event.date_time) ? ` at ${formatEventTime(event.date_time)}` : ""}.`
                : `Experience ${event.name} live at ${event.venue}${event.city ? `, ${event.city}` : ""} on ${formatEventDate(event.date_time)}${formatEventTime(event.date_time) ? ` at ${formatEventTime(event.date_time)}` : ""}, presented by ${organizerLabel}.`}
            </p>

            <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border-subtle bg-surface-2 p-4">
                <dt className="text-xs uppercase tracking-wider text-ink-muted">
                  Ticket Price
                </dt>
                <dd className="mt-1 text-lg font-bold text-ink-primary tabular-nums-data">
                  {formatINR(event.ticket_price)}
                </dd>
              </div>
              {!isExternal && (
                <div className="rounded-xl border border-border-subtle bg-surface-2 p-4">
                  <dt className="text-xs uppercase tracking-wider text-ink-muted">
                    Seats Available
                  </dt>
                  <dd
                    data-testid="seats-available"
                    className="mt-1 text-lg font-bold text-ink-primary tabular-nums-data"
                  >
                    {event.seats_available}
                  </dd>
                </div>
              )}
              <div className="rounded-xl border border-border-subtle bg-surface-2 p-4">
                <dt className="text-xs uppercase tracking-wider text-ink-muted">
                  Organizer
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink-primary">
                  {organizerLabel}
                </dd>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-2 p-4">
                <dt className="text-xs uppercase tracking-wider text-ink-muted">
                  Event Code
                </dt>
                <dd className="mt-1 font-mono text-sm text-ink-primary">
                  {event.event_code}
                </dd>
              </div>
              <div className="rounded-xl border border-border-subtle bg-surface-2 p-4">
                <dt className="text-xs uppercase tracking-wider text-ink-muted">
                  Listed On
                </dt>
                <dd className="mt-1 text-sm text-ink-secondary">
                  {formatDateTime(event.created_at)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Venue & Location Block */}
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-ink-primary">
                  Venue &amp; Location
                </h2>
                <p className="mt-1 text-sm font-medium text-ink-primary">
                  {event.venue}
                </p>
                {event.city && (
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {event.city}, India
                  </p>
                )}
              </div>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border-strong bg-surface-2 px-4 py-2.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-3 no-underline"
              >
                <svg
                  className="h-4 w-4 text-accent"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                View on Google Maps
              </a>
            </div>
          </div>
        </div>

        {/* Right Column: Conditional Sticky Booking Panel */}
        <div className="lg:col-span-5">
          {isExternal ? (
            <div className="rounded-2xl border border-sky-400/25 bg-surface-1 p-6 lg:sticky lg:top-24">
              <div className="flex items-center justify-between border-b border-border-subtle pb-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-ink-muted">
                    Tickets starting from
                  </p>
                  <p className="mt-0.5 text-2xl font-bold text-ink-primary tabular-nums-data">
                    {formatINR(event.ticket_price)}
                  </p>
                </div>
                <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300">
                  External Event Discovery
                </span>
              </div>

              <div className="mt-5 space-y-4">
                <p className="text-sm leading-relaxed text-ink-secondary">
                  This listing is hosted by an external ticketing partner. You
                  will complete your seat selection and checkout directly on the
                  provider&apos;s website.
                </p>

                {event.last_synced_at && (
                  <div className="rounded-xl border border-border-subtle bg-surface-2 px-3.5 py-2.5 text-xs text-ink-secondary">
                    <span className="font-medium text-ink-primary">
                      Last synced:
                    </span>{" "}
                    {formatDateTime(event.last_synced_at)}
                  </div>
                )}

                {event.external_ticket_url ? (
                  <a
                    href={event.external_ticket_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover no-underline"
                  >
                    Get Tickets on Provider
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                ) : (
                  <p className="rounded-xl border border-border-subtle bg-surface-2 px-4 py-3 text-center text-xs text-ink-muted">
                    External ticket link is currently unavailable.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-border-subtle bg-surface-1 p-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted">
                  Price per ticket
                </p>
                <p className="mt-0.5 text-2xl font-bold text-ink-primary tabular-nums-data">
                  {formatINR(event.ticket_price)}
                </p>
              </div>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  isSoldOut
                    ? "border-status-danger/30 bg-status-danger/15 text-status-danger"
                    : event.seats_available <= 10
                      ? "border-status-warning/30 bg-status-warning/15 text-status-warning"
                      : "border-status-success/30 bg-status-success/15 text-status-success"
                }`}
              >
                {isSoldOut
                  ? "Sold Out"
                  : `${event.seats_available} seats left`}
              </span>
            </div>

            {bookingError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-status-danger/30 bg-status-danger/10 p-3.5 text-sm text-status-danger"
              >
                {bookingError}
              </div>
            )}

            {confirmedBooking && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-status-success/30 bg-status-success/10 p-4"
              >
                <p className="text-sm font-semibold text-status-success">
                  Booking Confirmed!
                </p>
                <p className="mt-1 text-xs text-ink-secondary tabular-nums-data">
                  {confirmedBooking.tickets}{" "}
                  {confirmedBooking.tickets === 1 ? "ticket" : "tickets"} ·
                  Total {formatINR(confirmedBooking.total_price)}
                </p>
                <Link
                  to="/bookings"
                  className="mt-3 inline-flex items-center rounded-lg bg-status-success px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  View My Bookings
                </Link>
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink-primary">
                  Select Seats
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease seats"
                    disabled={isSoldOut || tickets <= 1 || isBooking}
                    onClick={() => setTickets((prev) => Math.max(1, prev - 1))}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-surface-2 text-base font-semibold text-ink-primary transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    −
                  </button>
                  <span
                    data-testid="seat-count"
                    className="w-8 text-center text-base font-bold text-ink-primary tabular-nums-data"
                  >
                    {isSoldOut ? 0 : tickets}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase seats"
                    disabled={isSoldOut || tickets >= maxSeats || isBooking}
                    onClick={() =>
                      setTickets((prev) => Math.min(maxSeats, prev + 1))
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-border-strong bg-surface-2 text-base font-semibold text-ink-primary transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>

              {!isSoldOut && (
                <p className="text-xs text-ink-muted">
                  Maximum {maxSeats} {maxSeats === 1 ? "ticket" : "tickets"} per
                  booking.
                </p>
              )}

              <div className="flex items-center justify-between border-t border-border-subtle pt-4">
                <span className="text-sm font-medium text-ink-secondary">
                  Total Amount
                </span>
                <span
                  data-testid="booking-total"
                  className="text-xl font-bold text-ink-primary tabular-nums-data"
                >
                  {isSoldOut ? "₹0" : formatINR(totalAmount)}
                </span>
              </div>

              {!user ? (
                <div className="rounded-xl border border-border-subtle bg-surface-2 p-4 text-center">
                  <p className="text-xs text-ink-secondary">
                    Sign in to reserve your seats for this event.
                  </p>
                  <Link
                    to="/login"
                    state={{ from: location }}
                    className="mt-3 block w-full rounded-xl bg-accent px-4 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
                  >
                    Log in to Book Tickets
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSoldOut || isBooking}
                  onClick={() => void handleBook()}
                  className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSoldOut
                    ? "Sold Out"
                    : isBooking
                      ? "Confirming Booking..."
                      : `Book ${tickets} ${tickets === 1 ? "Ticket" : "Tickets"}`}
                </button>
              )}
            </div>
          </div>
          )}
        </div>
      </div>

      {relatedEvents.length > 0 && (
        <section
          aria-labelledby="related-events-heading"
          className="mt-12 border-t border-border-subtle pt-8"
        >
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                More Like This
              </p>
              <h2
                id="related-events-heading"
                className="mt-1 text-xl font-bold tracking-tight text-ink-primary"
              >
                Related Events
              </h2>
            </div>
            <Link
              to="/"
              className="text-xs font-semibold text-ink-secondary hover:text-ink-primary"
            >
              Browse all →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {relatedEvents.map((related) => (
              <EventCard
                key={related.id}
                event={related}
                variant={
                  event.media_type === "movie" ||
                  event.category.toLowerCase() === "movies"
                    ? "movie"
                    : "event"
                }
              />
            ))}
          </div>
        </section>
      )}

      <VideoPreviewModal
        isOpen={isTrailerOpen}
        videoUrl={event.video_url}
        title={event.name}
        onClose={() => setIsTrailerOpen(false)}
      />
    </section>
  );
}
