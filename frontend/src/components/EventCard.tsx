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

  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2 no-underline"
    >
      <div
        className={`relative flex h-36 flex-col justify-between bg-gradient-to-br ${gradient} p-5`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-primary backdrop-blur-sm">
            {event.category}
          </span>
          <span className="font-mono text-[11px] text-ink-secondary">
            {event.event_code}
          </span>
        </div>

        <div className="flex items-end justify-between gap-2">
          <p className="text-xs font-medium text-ink-primary/90">
            {formatEventDate(event.date_time)}
            {formatEventTime(event.date_time)
              ? ` · ${formatEventTime(event.date_time)}`
              : ""}
          </p>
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
