import { useCallback, useEffect, useState, type FocusEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { formatINR } from "../lib/currency";
import {
  formatEventDate,
  formatEventTime,
  getCategoryGradient,
} from "../lib/format";
import type { Event } from "../types/api";

const AUTO_ADVANCE_MS = 2000;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface HeroCarouselProps {
  events: Event[];
  onWatchTrailer?: (event: Event) => void;
}

/** District-style Featured Hero Carousel for spotlighting featured events and movies. */
export function HeroCarousel({ events, onWatchTrailer }: HeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    prefersReducedMotion()
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (activeIndex >= events.length && events.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, events.length]);

  const hasMultiple = events.length > 1;
  const isPaused = isHovered || isFocused || reducedMotion;

  const handlePrev = useCallback(() => {
    setActiveIndex((prev) => (prev === 0 ? events.length - 1 : prev - 1));
  }, [events.length]);

  const handleNext = useCallback(() => {
    setActiveIndex((prev) => (prev === events.length - 1 ? 0 : prev + 1));
  }, [events.length]);

  useEffect(() => {
    if (!hasMultiple || isPaused) {
      return;
    }
    const timer = setTimeout(() => {
      setActiveIndex((prev) => (prev === events.length - 1 ? 0 : prev + 1));
    }, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [activeIndex, events.length, hasMultiple, isPaused]);

  useEffect(() => {
    if (!hasMultiple || typeof Image === "undefined") {
      return;
    }
    const nextIdx = activeIndex === events.length - 1 ? 0 : activeIndex + 1;
    const nextEvent = events[nextIdx];
    const nextPosterUrl = nextEvent?.thumbnail_url;
    if (!nextPosterUrl || imgErrors[nextEvent.id]) {
      return;
    }
    const img = new Image();
    img.src = nextPosterUrl;
    if (typeof img.decode === "function") {
      img.decode().catch(() => {});
    }
  }, [activeIndex, events, hasMultiple, imgErrors]);

  if (events.length === 0) {
    return null;
  }

  const current = events[activeIndex] ?? events[0];
  const gradient = getCategoryGradient(current.category);
  const showPoster =
    Boolean(current.thumbnail_url) && !imgErrors[current.id];
  const isExternal = current.booking_mode === "external";

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!hasMultiple) return;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    }
  };

  const handleBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsFocused(false);
    }
  };

  const dateLabel = formatEventDate(current.date_time);
  const timeLabel = formatEventTime(current.date_time);
  const synopsis = `${
    current.media_type === "movie" ? "Now playing" : "Live"
  } at ${current.venue}${current.city ? `, ${current.city}` : ""} on ${dateLabel}${
    timeLabel ? ` at ${timeLabel}` : ""
  }.${
    isExternal
      ? " External partner listing."
      : current.seats_available > 0
        ? ` ${current.seats_available} seats currently available.`
        : " Currently sold out."
  }`;

  return (
    <div
      className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-3xl border border-border-subtle bg-surface-1 focus-visible:outline-none lg:max-h-[420px]"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured events"
      tabIndex={hasMultiple ? 0 : undefined}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    >
      {/* Blurred Backdrop Glow */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-60`}
      />
      {showPoster && (
        <img
          src={current.thumbnail_url ?? undefined}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-canvas/95 via-canvas/80 to-canvas/55"
      />

      {/* Slide Content */}
      <div
        key={current.id}
        style={
          reducedMotion
            ? undefined
            : { animationDuration: "150ms", animationTimingFunction: "ease-out" }
        }
        className={`relative z-10 grid flex-1 grid-cols-1 items-center gap-5 p-5 sm:p-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-5 ${
          reducedMotion ? "" : "animate-carousel-fade duration-150 ease-out"
        }`}
      >
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-accent/40 bg-accent/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent">
              Featured
            </span>
            <span className="rounded-full border border-white/15 bg-surface-2/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-ink-primary">
              {current.category}
            </span>
            {current.city && (
              <span className="rounded-full border border-border-strong bg-surface-2/80 px-3 py-1 text-[11px] font-medium text-ink-secondary">
                {current.city}
              </span>
            )}
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-4xl">
            {current.name}
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
            {synopsis}
          </p>

          <div className="flex flex-wrap items-baseline gap-2 pt-1">
            <span className="text-xs uppercase tracking-wider text-ink-muted">
              Tickets from
            </span>
            <span className="text-2xl font-bold text-ink-primary tabular-nums-data">
              {formatINR(current.ticket_price)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to={`/events/${current.id}`}
              className="inline-flex items-center justify-center rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover no-underline"
            >
              Book Now
            </Link>

            {current.video_url && onWatchTrailer && (
              <button
                type="button"
                onClick={() => onWatchTrailer(current)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-surface-2/90 px-4 py-2.5 text-sm font-semibold text-ink-primary transition-colors hover:bg-surface-3"
              >
                <svg
                  className="h-4 w-4 text-accent"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
                Watch Trailer
              </button>
            )}
          </div>
        </div>

        {/* Crisp Right-Side Poster */}
        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          <Link
            to={`/events/${current.id}`}
            className={`group relative block w-[220px] overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br ${gradient} shadow-2xl lg:w-[250px] ${
              current.media_type === "movie"
                ? "aspect-[2/3] max-h-[310px]"
                : "aspect-[16/10]"
            }`}
          >
            {showPoster ? (
              <img
                src={current.thumbnail_url ?? undefined}
                alt={current.name}
                onError={() =>
                  setImgErrors((prev) => ({ ...prev, [current.id]: true }))
                }
                className="h-full w-full object-cover transition-transform duration-150 ease-out group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
                  {current.category}
                </span>
                <span className="mt-2 text-lg font-bold text-ink-primary">
                  {current.name}
                </span>
              </div>
            )}
          </Link>
        </div>
      </div>

      {/* Controls: Arrows & Pagination Dots */}
      {hasMultiple && (
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 bg-black/25 px-6 py-3 backdrop-blur-sm">
          <div className="flex items-center gap-2" role="tablist" aria-label="Featured slides">
            {events.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Go to slide ${idx + 1}: ${item.name}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`relative h-2 overflow-hidden rounded-full transition-all duration-150 ease-out ${
                    isActive
                      ? "w-8 bg-white/25"
                      : "w-2 bg-white/30 hover:bg-white/60"
                  }`}
                >
                  {isActive && (
                    <span
                      key={`${item.id}-${activeIndex}`}
                      aria-hidden="true"
                      style={
                        reducedMotion
                          ? { width: "100%" }
                          : {
                              animationDuration: `${AUTO_ADVANCE_MS}ms`,
                              animationPlayState: isPaused ? "paused" : "running",
                            }
                      }
                      className={`absolute inset-y-0 left-0 rounded-full bg-accent ${
                        reducedMotion ? "" : "animate-carousel-progress"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-surface-2/80 text-ink-primary transition-colors hover:bg-surface-3"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-surface-2/80 text-ink-primary transition-colors hover:bg-surface-3"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
