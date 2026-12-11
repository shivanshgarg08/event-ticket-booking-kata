import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { HeroCarousel } from "../components/HeroCarousel";
import { VideoPreviewModal } from "../components/VideoPreviewModal";
import { ApiError, eventsApi } from "../lib/api";
import { formatINR } from "../lib/currency";
import {
  formatEventDate,
  formatEventTime,
  getCategoryGradient,
} from "../lib/format";
import type { Event, EventFilters, MediaType } from "../types/api";

const CATEGORIES = [
  "All",
  "Movies",
  "Music",
  "Comedy",
  "Tech",
  "Arts",
  "Sports",
  "Festival",
] as const;

const CITY_OPTIONS = [
  { label: "All Cities", value: "" },
  { label: "Delhi NCR", value: "Delhi NCR" },
  { label: "Mumbai", value: "Mumbai" },
  { label: "Bengaluru", value: "Bengaluru" },
] as const;

type ViewMode = "grid" | "list";

interface FilterState {
  search: string;
  category: string;
  mediaType: MediaType | "";
  city: string;
  dateFrom: string;
  dateTo: string;
  minPrice: string;
  maxPrice: string;
}

function EventGridSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
      aria-label="Loading events"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 animate-pulse"
        >
          <div className="h-36 bg-surface-2" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-3/4 rounded bg-surface-2" />
            <div className="h-4 w-1/2 rounded bg-surface-2" />
            <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-4">
              <div className="h-5 w-16 rounded bg-surface-2" />
              <div className="h-6 w-20 rounded-full bg-surface-2" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function getSeatBadge(seatsAvailable: number): {
  label: string;
  className: string;
} {
  if (seatsAvailable === 0) {
    return {
      label: "Sold Out",
      className:
        "border-status-danger/30 bg-status-danger/15 text-status-danger",
    };
  }
  if (seatsAvailable <= 10) {
    return {
      label: "Low Seats",
      className:
        "border-status-warning/30 bg-status-warning/15 text-status-warning",
    };
  }
  return {
    label: "Available",
    className:
      "border-status-success/30 bg-status-success/15 text-status-success",
  };
}

function formatRADateHeader(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(date)
    .toUpperCase();
}

function groupEventsChronologically(
  events: Event[]
): Array<{ dateKey: string; header: string; items: Event[] }> {
  const sorted = [...events].sort(
    (a, b) => new Date(a.date_time).getTime() - new Date(b.date_time).getTime()
  );
  const groups = new Map<string, { header: string; items: Event[] }>();

  for (const ev of sorted) {
    const parsed = new Date(ev.date_time);
    const dateKey = Number.isNaN(parsed.getTime())
      ? ev.date_time
      : parsed.toISOString().slice(0, 10);
    const existing = groups.get(dateKey);
    if (existing) {
      existing.items.push(ev);
    } else {
      groups.set(dateKey, {
        header: formatRADateHeader(ev.date_time),
        items: [ev],
      });
    }
  }

  return Array.from(groups.entries()).map(([dateKey, value]) => ({
    dateKey,
    header: value.header,
    items: value.items,
  }));
}

/** District + Resident Advisor-inspired Event Discovery page. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const urlCity = searchParams.get("city") ?? "";

  const [filters, setFilters] = useState<FilterState>(() => ({
    search: urlSearch,
    category: "",
    mediaType: "",
    city: urlCity,
    dateFrom: "",
    dateTo: "",
    minPrice: "",
    maxPrice: "",
  }));

  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [events, setEvents] = useState<Event[]>([]);
  const [featuredEvents, setFeaturedEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [trailerEvent, setTrailerEvent] = useState<Event | null>(null);

  useEffect(() => {
    setFilters((prev) => {
      if (prev.search === urlSearch && prev.city === urlCity) {
        return prev;
      }
      return { ...prev, search: urlSearch, city: urlCity };
    });
  }, [urlSearch, urlCity]);

  const fetchEvents = useCallback(async (activeFilters: FilterState) => {
    setIsLoading(true);
    setError(null);

    const apiFilters: EventFilters = {};
    if (activeFilters.search.trim()) {
      apiFilters.search = activeFilters.search.trim();
    }
    if (activeFilters.category) {
      apiFilters.category = activeFilters.category;
    }
    if (activeFilters.mediaType) {
      apiFilters.media_type = activeFilters.mediaType;
    }
    if (activeFilters.city) {
      apiFilters.city = activeFilters.city;
    }
    if (activeFilters.dateFrom) {
      apiFilters.date_from = `${activeFilters.dateFrom}T00:00:00Z`;
    }
    if (activeFilters.dateTo) {
      apiFilters.date_to = `${activeFilters.dateTo}T23:59:59Z`;
    }
    if (activeFilters.minPrice !== "") {
      apiFilters.min_price = activeFilters.minPrice;
    }
    if (activeFilters.maxPrice !== "") {
      apiFilters.max_price = activeFilters.maxPrice;
    }

    try {
      const data = await eventsApi.list(apiFilters);
      setEvents(data);
      const featuredFromResponse = data.filter((item) => item.is_featured);
      if (featuredFromResponse.length > 0) {
        setFeaturedEvents(featuredFromResponse);
      }
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : "Unable to load events right now. Please try again.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchEvents(filters);
  }, [fetchEvents, filters]);

  const handleCitySelect = (city: string) => {
    setFilters((prev) => ({ ...prev, city }));
    const nextParams = new URLSearchParams(searchParams);
    if (city) {
      nextParams.set("city", city);
    } else {
      nextParams.delete("city");
    }
    setSearchParams(nextParams);
  };

  const handleCategoryClick = (cat: (typeof CATEGORIES)[number]) => {
    if (cat === "All") {
      setFilters((prev) => ({ ...prev, category: "", mediaType: "" }));
    } else if (cat === "Movies") {
      setFilters((prev) => ({ ...prev, category: "", mediaType: "movie" }));
    } else {
      setFilters((prev) => ({ ...prev, category: cat, mediaType: "" }));
    }
  };

  const handleResetFilters = () => {
    setFilters({
      search: "",
      category: "",
      mediaType: "",
      city: "",
      dateFrom: "",
      dateTo: "",
      minPrice: "",
      maxPrice: "",
    });
    if (searchParams.has("search") || searchParams.has("city")) {
      setSearchParams({});
    }
  };

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.category ||
      filters.mediaType ||
      filters.city ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.minPrice !== "" ||
      filters.maxPrice !== ""
  );

  const raDateGroups = useMemo(
    () => groupEventsChronologically(events),
    [events]
  );

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Featured Hero Carousel or Compact Banner */}
      {featuredEvents.length > 0 ? (
        <HeroCarousel
          events={featuredEvents}
          onWatchTrailer={(ev) => setTrailerEvent(ev)}
        />
      ) : (
        <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br from-surface-2 via-surface-1 to-canvas p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Curated Live Experiences
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary sm:text-4xl">
            Event Ticket Booking System
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-secondary sm:text-base">
            Discover underground concerts, stand-up specials, cinema premieres,
            and weekend festivals across Delhi NCR, Mumbai &amp; Bengaluru.
          </p>
        </div>
      )}

      {/* Category Pills & View Toggle */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter by category"
        >
          {CATEGORIES.map((cat) => {
            const isSelected =
              cat === "All"
                ? filters.category === "" && filters.mediaType === ""
                : cat === "Movies"
                  ? filters.mediaType === "movie"
                  : filters.category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                aria-pressed={isSelected}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition-colors ${
                  isSelected
                    ? "border-accent bg-accent text-white"
                    : "border-border-subtle bg-surface-1 text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div
          className="inline-flex shrink-0 self-start rounded-xl border border-border-subtle bg-surface-1 p-1 sm:self-auto"
          role="group"
          aria-label="View mode"
        >
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-pressed={viewMode === "grid"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === "grid"
                ? "bg-surface-3 text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-pressed={viewMode === "list"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              viewMode === "list"
                ? "bg-surface-3 text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            RA List
          </button>
        </div>
      </div>

      {/* Multi-Filter Bar */}
      <div className="mt-4 rounded-2xl border border-border-subtle bg-surface-1 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="lg:col-span-2">
            <label
              htmlFor="filter-search"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              Search
            </label>
            <input
              id="filter-search"
              type="search"
              value={filters.search}
              onChange={(e) => {
                const value = e.target.value;
                setFilters((prev) => ({ ...prev, search: value }));
              }}
              placeholder="Artist, event name, or venue..."
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-city"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              City
            </label>
            <select
              id="filter-city"
              value={filters.city}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
            >
              {CITY_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-date-from"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              From Date
            </label>
            <input
              id="filter-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-date-to"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              To Date
            </label>
            <input
              id="filter-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, dateTo: e.target.value }))
              }
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-min-price"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              Min Price (₹)
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="1"
              value={filters.minPrice}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, minPrice: e.target.value }))
              }
              placeholder="0"
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted tabular-nums-data focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-max-price"
              className="block text-[11px] font-medium uppercase tracking-wider text-ink-muted"
            >
              Max Price (₹)
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="1"
              value={filters.maxPrice}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
              }
              placeholder="5000"
              className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted tabular-nums-data focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3">
          <p className="text-xs text-ink-muted tabular-nums-data">
            {isLoading
              ? "Searching events..."
              : `${events.length} ${events.length === 1 ? "event" : "events"} found`}
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            disabled={!hasActiveFilters}
            className="rounded-lg border border-border-strong bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Reset filters
          </button>
        </div>
      </div>

      {/* Results Area */}
      <div className="mt-8">
        {isLoading ? (
          <EventGridSkeleton />
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-status-danger/30 bg-status-danger/10 p-6 sm:flex-row sm:items-center"
          >
            <div>
              <h2 className="text-base font-semibold text-status-danger">
                Failed to load events
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => void fetchEvents(filters)}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              Retry
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-surface-1 p-12 text-center">
            <h2 className="text-lg font-semibold text-ink-primary">
              No events match your filters
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Try adjusting your search query, city, category, date range, or
              price bounds.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ) : (
          <div className="space-y-8" data-testid="ra-list-view">
            {raDateGroups.map((group) => (
              <div key={group.dateKey}>
                <h2 className="border-b border-border-subtle pb-2 font-mono text-xs font-bold tracking-widest text-accent">
                  {group.header}
                </h2>
                <div className="divide-y divide-border-subtle">
                  {group.items.map((ev) => {
                    const seatBadge = getSeatBadge(ev.seats_available);
                    const gradient = getCategoryGradient(ev.category);
                    const timeStr = formatEventTime(ev.date_time);
                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <Link
                            to={`/events/${ev.id}`}
                            className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-xl border border-border-subtle bg-gradient-to-br ${gradient}`}
                          >
                            {ev.thumbnail_url ? (
                              <img
                                src={ev.thumbnail_url}
                                alt={ev.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                                {ev.category}
                              </div>
                            )}
                          </Link>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/events/${ev.id}`}
                                className="truncate text-base font-bold text-ink-primary hover:text-accent no-underline"
                              >
                                {ev.name}
                              </Link>
                              <span className="rounded-full border border-border-strong bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                                {ev.category}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-ink-secondary">
                              {ev.city ? `${ev.venue} · ${ev.city}` : ev.venue}
                              {timeStr ? ` · ${timeStr}` : ""}
                              {` · ${formatEventDate(ev.date_time)}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${seatBadge.className}`}
                          >
                            {seatBadge.label}
                          </span>
                          <span className="text-sm font-bold text-ink-primary tabular-nums-data">
                            {formatINR(ev.ticket_price)}
                          </span>
                          <Link
                            to={`/events/${ev.id}`}
                            className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover no-underline"
                          >
                            Book
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <VideoPreviewModal
        isOpen={trailerEvent !== null}
        videoUrl={trailerEvent?.video_url}
        title={trailerEvent?.name ?? ""}
        onClose={() => setTrailerEvent(null)}
      />
    </section>
  );
}
