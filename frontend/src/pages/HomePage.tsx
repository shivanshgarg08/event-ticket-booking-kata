import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { ApiError, eventsApi } from "../lib/api";
import type { Event, EventFilters } from "../types/api";

const CATEGORIES = [
  "All",
  "Music",
  "Comedy",
  "Tech",
  "Arts",
  "Sports",
  "Festival",
] as const;

interface FilterState {
  search: string;
  category: string;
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

/** District + Resident Advisor-inspired Event Discovery page. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";

  const [filters, setFilters] = useState<FilterState>(() => ({
    search: urlSearch,
    category: "",
    dateFrom: "",
    dateTo: "",
    minPrice: "",
    maxPrice: "",
  }));

  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFilters((prev) =>
      prev.search === urlSearch ? prev : { ...prev, search: urlSearch }
    );
  }, [urlSearch]);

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

  const handleResetFilters = () => {
    setFilters({
      search: "",
      category: "",
      dateFrom: "",
      dateTo: "",
      minPrice: "",
      maxPrice: "",
    });
    if (searchParams.has("search")) {
      setSearchParams({});
    }
  };

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.category ||
      filters.dateFrom ||
      filters.dateTo ||
      filters.minPrice !== "" ||
      filters.maxPrice !== ""
  );

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Compact Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-br from-surface-2 via-surface-1 to-canvas p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          Curated Live Experiences
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary sm:text-4xl">
          Event Ticket Booking System
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-secondary sm:text-base">
          Discover underground concerts, stand-up specials, tech summits, and
          weekend festivals with real-time seat availability.
        </p>
      </div>

      {/* Category Pills */}
      <div
        className="mt-6 flex items-center gap-2 overflow-x-auto pb-2"
        role="group"
        aria-label="Filter by category"
      >
        {CATEGORIES.map((cat) => {
          const value = cat === "All" ? "" : cat;
          const isSelected = filters.category === value;
          return (
            <button
              key={cat}
              type="button"
              onClick={() =>
                setFilters((prev) => ({ ...prev, category: value }))
              }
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

      {/* Multi-Filter Bar */}
      <div className="mt-4 rounded-2xl border border-border-subtle bg-surface-1 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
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
              Min Price ($)
            </label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              step="0.01"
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
              Max Price ($)
            </label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              step="0.01"
              value={filters.maxPrice}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
              }
              placeholder="500"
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
              Try adjusting your search query, category, date range, or price
              bounds.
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
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
