import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  formatEventDate,
  formatEventTime,
  formatPrice,
  getCategoryGradient,
} from "../lib/format";
import type { Event } from "../types/api";

interface EventCardProps {
  event: Event;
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
export function EventCard({ event }: EventCardProps) {
  const gradient = getCategoryGradient(event.category);
  const status = getSeatStatus(event.seats_available);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [event.thumbnail_url]);

  const showThumbnail = Boolean(event.thumbnail_url) && !imgError;

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2 no-underline"
    >
      <div
        className={`relative aspect-video w-full overflow-hidden bg-gradient-to-br ${gradient}`}
      >
        {showThumbnail && (
          <img
            src={event.thumbnail_url ?? undefined}
            alt={event.name}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/25"
        />

        <div className="relative z-10 flex h-full flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full border border-white/15 bg-black/50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-primary backdrop-blur-sm">
              {event.category}
            </span>
            <div className="flex items-center gap-1.5">
              {event.video_url && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-ink-primary backdrop-blur-sm">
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
              <span className="rounded-md bg-black/45 px-2 py-0.5 font-mono text-[11px] text-ink-secondary backdrop-blur-sm">
                {event.event_code}
              </span>
            </div>
          </div>

          <div className="flex items-end justify-between gap-2">
            <p className="text-xs font-medium text-ink-primary/95">
              {formatEventDate(event.date_time)}
              {formatEventTime(event.date_time)
                ? ` · ${formatEventTime(event.date_time)}`
                : ""}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <h2 className="line-clamp-2 text-lg font-semibold tracking-tight text-ink-primary group-hover:text-accent transition-colors">
            {event.name}
          </h2>
          <p className="mt-1.5 line-clamp-1 text-sm text-ink-secondary">
            {event.venue}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-border-subtle pt-4">
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-ink-muted">
              From
            </span>
            <span className="text-base font-bold text-ink-primary tabular-nums-data">
              {formatPrice(event.ticket_price)}
            </span>
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${status.badgeClass}`}
          >
            {status.label}
          </span>
        </div>
      </div>
    </Link>
  );
}
