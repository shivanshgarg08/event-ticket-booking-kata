import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatINR } from "../lib/currency";
import {
  formatEventDate,
  formatEventTime,
  getCategoryGradient,
} from "../lib/format";
import type { Event } from "../types/api";

interface EventCardProps {
  event: Event;
  variant?: "movie" | "event";
}

function getSeatStatus(seatsAvailable: number): {
  label: string;
  badgeClass: string;
} {
  if (seatsAvailable === 0) {
    return {
      label: "Sold Out",
      badgeClass:
        "border-status-danger/30 bg-status-danger/15 text-status-danger",
    };
  }
  if (seatsAvailable <= 10) {
    return {
      label: "Low Seats",
      badgeClass:
        "border-status-warning/30 bg-status-warning/15 text-status-warning",
    };
  }
  return {
    label: "Available",
    badgeClass:
      "border-status-success/30 bg-status-success/15 text-status-success",
  };
}

/** Poster-style dark event card for the discovery grid. */
export function EventCard({ event, variant }: EventCardProps) {
  const gradient = getCategoryGradient(event.category);
  const status = getSeatStatus(event.seats_available);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [event.thumbnail_url]);

  const showThumbnail = Boolean(event.thumbnail_url) && !imgError;
  const isMovieLayout =
    variant !== undefined
      ? variant === "movie"
      : event.media_type === "movie" ||
        event.category.toLowerCase() === "movies";
  const isMovieMedia = event.media_type === "movie";
  const isExternal = event.booking_mode === "external";

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-rose-500/40 hover:bg-surface-2 hover:shadow-[0_14px_36px_-12px_rgba(244,63,94,0.22)] active:scale-[0.99] no-underline"
    >
      <div
        className={`relative w-full overflow-hidden bg-gradient-to-br ${gradient} ${
          isMovieLayout ? "aspect-[2/3]" : "aspect-[16/10]"
        }`}
      >
        {showThumbnail && (
          <img
            src={event.thumbnail_url ?? undefined}
            alt={event.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25 transition-opacity duration-300 group-hover:opacity-95"
        />

        <div className="relative z-10 flex h-full flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className="rounded-full border border-white/15 bg-black/50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-primary backdrop-blur-sm">
                {event.category}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-sm ${
                  isMovieMedia
                    ? "border-accent/40 bg-accent/20 text-ink-primary"
                    : "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {isMovieMedia ? "Movie" : "Live"}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider backdrop-blur-sm ${
                  isExternal
                    ? "border-sky-400/35 bg-sky-500/20 text-sky-200"
                    : "border-white/20 bg-black/50 text-ink-secondary"
                }`}
              >
                {isExternal ? "External Listing" : "Direct Booking"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {event.video_url && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-ink-primary backdrop-blur-sm">
                  <svg
                    className="h-3 w-3 text-accent"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  Trailer
                </span>
              )}
            </div>
          </div>

          <div className="flex items-end justify-between gap-2">
            <p className="text-[11px] font-medium text-ink-primary/95">
              {formatEventDate(event.date_time)}
              {formatEventTime(event.date_time)
                ? ` · ${formatEventTime(event.date_time)}`
                : ""}
            </p>
            <span
              className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wide backdrop-blur-md translate-y-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 ${
                isExternal
                  ? "border-sky-400/40 bg-sky-500/25 text-sky-100"
                  : "border-white/25 bg-white/15 text-white shadow-sm"
              }`}
            >
              {isExternal ? "Partner Site ↗" : "Book Now →"}
            </span>
          </div>
        </div>
      </div>

      <div
        className={`flex flex-1 flex-col justify-between ${
          isMovieLayout ? "p-3" : "p-3.5"
        }`}
      >
        <div>
          <h2 className="line-clamp-1 text-[15px] font-semibold leading-snug tracking-tight text-ink-primary group-hover:text-accent transition-colors">
            {event.name}
          </h2>
          <p className="mt-1 line-clamp-1 text-xs text-zinc-400">
            {event.city ? `${event.venue} · ${event.city}` : event.venue}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-white/5 pt-2.5">
          <span className="text-sm font-semibold text-ink-primary tabular-nums-data">
            {formatINR(event.ticket_price)}
          </span>

          {isExternal ? (
            <span className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
              Partner Site
            </span>
          ) : (
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${status.badgeClass}`}
            >
              {status.label}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
