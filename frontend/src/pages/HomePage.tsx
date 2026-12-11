import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import type {
  BookingMode,
  Event,
  EventFilters,
  EventSortBy,
} from "../types/api";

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

const SORT_OPTIONS: Array<{ label: string; value: EventSortBy }> = [
  { label: "Date: Soonest", value: "date_asc" },
  { label: "Price: Low to High", value: "price_asc" },
  { label: "Price: High to Low", value: "price_desc" },
  { label: "Newest", value: "newest" },
];

type ViewMode = "grid" | "list";

function formatLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTodayRange(): { fromDate: string; toDate: string } {
  const today = formatLocalISODate(new Date());
  return { fromDate: today, toDate: today };
}

function getThisWeekendRange(): { fromDate: string; toDate: string } {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun, 6 = Sat
  const start = new Date(now);
  const end = new Date(now);

  if (day === 0) {
    // Sunday: today only
  } else if (day === 6) {
    // Saturday: Sat -> Sun
    end.setDate(now.getDate() + 1);
  } else {
    // Mon-Fri: upcoming Sat -> Sun
    const daysUntilSat = 6 - day;
    start.setDate(now.getDate() + daysUntilSat);
    end.setDate(now.getDate() + daysUntilSat + 1);
  }

  return {
    fromDate: formatLocalISODate(start),
    toDate: formatLocalISODate(end),
  };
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

interface SortDropdownProps {
  value: EventSortBy;
  onChange: (value: EventSortBy) => void;
}

function SortDropdown({ value, onChange }: SortDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handleMouseEnter = () => {
    clearCloseTimer();
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, [clearCloseTimer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const activeLabel =
    SORT_OPTIONS.find((opt) => opt.value === value)?.label ?? "Date: Soonest";

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className="relative"
    >
      <button
        type="button"
        id="sort-by-select"
        aria-label="Sort by"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          clearCloseTimer();
          setIsOpen((prev) => !prev);
        }}
        className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-all duration-200 hover:border-white/20 hover:bg-surface-3 active:scale-[0.97] focus:outline-none"
      >
        <span>{activeLabel}</span>
        <svg
          className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
            isOpen ? "rotate-180 text-ink-primary" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div
        role="listbox"
        aria-label="Sort by options"
        aria-hidden={!isOpen}
        className={`absolute right-0 z-50 mt-2 min-w-[200px] origin-top-right rounded-2xl border border-white/10 bg-zinc-950/95 p-1.5 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-out ${
          isOpen
            ? "visible translate-y-0 scale-100 opacity-100 pointer-events-auto"
            : "invisible -translate-y-1 scale-95 opacity-0 pointer-events-none"
        }`}
      >
        {SORT_OPTIONS.map((opt) => {
          const isSelected = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-white/10 focus:outline-none focus-visible:bg-white/10 ${
                isSelected ? "bg-white/10 text-white" : "text-zinc-300"
              }`}
            >
              <span>{opt.label}</span>
              {isSelected && (
                <svg
                  className="h-3.5 w-3.5 shrink-0 text-rose-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** District + Resident Advisor-inspired Event Discovery page. */
export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? searchParams.get("search") ?? "";
  const city = searchParams.get("city") ?? "";
  const category = searchParams.get("category") ?? "";
  const sortBy = (searchParams.get("sort_by") as EventSortBy | null) ?? "date_asc";
  const fromDate = searchParams.get("from_date") ?? "";
  const toDate = searchParams.get("to_date") ?? "";
  const minPrice = searchParams.get("min_price") ?? "";
  const maxPrice = searchParams.get("max_price") ?? "";
  const bookingMode = (searchParams.get("booking_mode") as BookingMode | null) ?? "";
  const viewMode: ViewMode = searchParams.get("view") === "list" ? "list" : "grid";

  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const filtersContainerRef = useRef<HTMLDivElement | null>(null);

  const [events, setEvents] = useState<Event[]>([]);
  const [featuredEvents, setFeaturedEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [trailerEvent, setTrailerEvent] = useState<Event | null>(null);

  const updateParams = useCallback(
    (updates: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams);
      next.delete("search");
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === "") {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }
      setSearchParams(next);
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    if (!isFiltersOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFiltersOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        filtersContainerRef.current &&
        !filtersContainerRef.current.contains(e.target as Node)
      ) {
        setIsFiltersOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isFiltersOpen]);

  const fetchEvents = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const apiFilters: EventFilters = {};
    if (q.trim()) {
      apiFilters.search = q.trim();
    }
    if (category === "Movies") {
      apiFilters.media_type = "movie";
    } else if (category) {
      apiFilters.category = category;
    }
    if (city) {
      apiFilters.city = city;
    }
    if (fromDate) {
      apiFilters.date_from = `${fromDate}T00:00:00Z`;
    }
    if (toDate) {
      apiFilters.date_to = `${toDate}T23:59:59Z`;
    }
    if (minPrice !== "") {
      apiFilters.min_price = minPrice;
    }
    if (maxPrice !== "") {
      apiFilters.max_price = maxPrice;
    }
    if (bookingMode) {
      apiFilters.booking_mode = bookingMode;
    }
    if (sortBy && sortBy !== "date_asc") {
      apiFilters.sort_by = sortBy;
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
  }, [
    q,
    category,
    city,
    fromDate,
    toDate,
    minPrice,
    maxPrice,
    bookingMode,
    sortBy,
  ]);

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  const handleCategoryClick = (cat: (typeof CATEGORIES)[number]) => {
    updateParams({ category: cat === "All" ? null : cat });
  };

  const handleResetFilters = () => {
    setIsFiltersOpen(false);
    setSearchParams(viewMode === "list" ? { view: "list" } : {});
  };

  const todayRange = useMemo(() => getTodayRange(), []);
  const weekendRange = useMemo(() => getThisWeekendRange(), []);

  const isTodayActive =
    fromDate === todayRange.fromDate && toDate === todayRange.toDate;
  const isWeekendActive =
    fromDate === weekendRange.fromDate && toDate === weekendRange.toDate;
  const isUnder500Active = maxPrice === "500" && minPrice === "";
  const isUnder1500Active = maxPrice === "1500" && minPrice === "";
  const isDirectBookingActive = bookingMode === "internal";

  const drawerFilterCount = [fromDate, toDate, minPrice, maxPrice].filter(
    Boolean
  ).length;

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> =
      [];
    if (q.trim()) {
      chips.push({
        key: "q",
        label: `Search: "${q.trim()}"`,
        onRemove: () => updateParams({ q: null }),
      });
    }
    if (city) {
      chips.push({
        key: "city",
        label: `City: ${city}`,
        onRemove: () => updateParams({ city: null }),
      });
    }
    if (category) {
      chips.push({
        key: "category",
        label: `Category: ${category}`,
        onRemove: () => updateParams({ category: null }),
      });
    }
    if (fromDate || toDate) {
      const label =
        fromDate && toDate
          ? fromDate === toDate
            ? `Date: ${fromDate}`
            : `Dates: ${fromDate} → ${toDate}`
          : fromDate
            ? `From: ${fromDate}`
            : `Until: ${toDate}`;
      chips.push({
        key: "dates",
        label,
        onRemove: () => updateParams({ from_date: null, to_date: null }),
      });
    }
    if (minPrice || maxPrice) {
      const label =
        minPrice && maxPrice
          ? `Price: ₹${minPrice}–₹${maxPrice}`
          : minPrice
            ? `Min: ₹${minPrice}`
            : `Under ₹${maxPrice}`;
      chips.push({
        key: "price",
        label,
        onRemove: () => updateParams({ min_price: null, max_price: null }),
      });
    }
    if (bookingMode) {
      chips.push({
        key: "booking_mode",
        label:
          bookingMode === "internal" ? "Direct Booking" : "External Listing",
        onRemove: () => updateParams({ booking_mode: null }),
      });
    }
    return chips;
  }, [q, city, category, fromDate, toDate, minPrice, maxPrice, bookingMode, updateParams]);

  const hasActiveFilters = activeChips.length > 0 || sortBy !== "date_asc";

  const raDateGroups = useMemo(
    () => groupEventsChronologically(events),
    [events]
  );

  const { movieEvents, liveEvents, featuredMoviesShelf } = useMemo(() => {
    const movies: Event[] = [];
    const live: Event[] = [];
    for (const ev of events) {
      if (ev.media_type === "movie") {
        movies.push(ev);
      } else {
        live.push(ev);
      }
    }

    const seenTitles = new Set<string>();
    const uniqueMovies: Event[] = [];
    for (const movie of movies) {
      const normalizedTitle = movie.name.trim().toLowerCase();
      if (!seenTitles.has(normalizedTitle)) {
        seenTitles.add(normalizedTitle);
        uniqueMovies.push(movie);
      }
    }

    return {
      movieEvents: movies,
      liveEvents: live,
      featuredMoviesShelf: uniqueMovies.slice(0, 5),
    };
  }, [events]);

  const isAllCategory = !category || category === "All";

  return (
    <section className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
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
            and weekend festivals across Delhi NCR, Mumbai, Bengaluru, Pune &amp;
            Hyderabad.
          </p>
        </div>
      )}

      {/* Category Pills & View Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter by category"
        >
          {CATEGORIES.map((cat) => {
            const isSelected =
              cat === "All" ? category === "" : category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                aria-pressed={isSelected}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition-all duration-200 active:scale-[0.97] ${
                  isSelected
                    ? "border-accent bg-accent text-white shadow-[0_4px_14px_-4px_rgba(244,63,94,0.5)]"
                    : "border-border-subtle bg-surface-1 text-ink-secondary hover:border-white/20 hover:bg-surface-2 hover:text-ink-primary"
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
            onClick={() => updateParams({ view: "grid" })}
            aria-pressed={viewMode === "grid"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
              viewMode === "grid"
                ? "bg-surface-3 text-ink-primary shadow-sm"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            onClick={() => updateParams({ view: "list" })}
            aria-pressed={viewMode === "list"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
              viewMode === "list"
                ? "bg-surface-3 text-ink-primary shadow-sm"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            RA List
          </button>
        </div>
      </div>

      {/* Consumer Discovery Toolbar */}
      <div className="rounded-2xl border border-border-subtle bg-surface-1 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Quick Filter Chips */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Quick filters"
          >
            <button
              type="button"
              aria-pressed={isTodayActive}
              onClick={() =>
                updateParams(
                  isTodayActive
                    ? { from_date: null, to_date: null }
                    : {
                        from_date: todayRange.fromDate,
                        to_date: todayRange.toDate,
                      }
                )
              }
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                isTodayActive
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                  : "border-border-subtle bg-surface-2 text-ink-secondary hover:border-white/20 hover:bg-surface-3 hover:text-ink-primary"
              }`}
            >
              Today
            </button>

            <button
              type="button"
              aria-pressed={isWeekendActive}
              onClick={() =>
                updateParams(
                  isWeekendActive
                    ? { from_date: null, to_date: null }
                    : {
                        from_date: weekendRange.fromDate,
                        to_date: weekendRange.toDate,
                      }
                )
              }
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                isWeekendActive
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                  : "border-border-subtle bg-surface-2 text-ink-secondary hover:border-white/20 hover:bg-surface-3 hover:text-ink-primary"
              }`}
            >
              This Weekend
            </button>

            <button
              type="button"
              aria-pressed={isUnder500Active}
              onClick={() =>
                updateParams(
                  isUnder500Active
                    ? { max_price: null }
                    : { min_price: null, max_price: "500" }
                )
              }
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                isUnder500Active
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                  : "border-border-subtle bg-surface-2 text-ink-secondary hover:border-white/20 hover:bg-surface-3 hover:text-ink-primary"
              }`}
            >
              Under ₹500
            </button>

            <button
              type="button"
              aria-pressed={isUnder1500Active}
              onClick={() =>
                updateParams(
                  isUnder1500Active
                    ? { max_price: null }
                    : { min_price: null, max_price: "1500" }
                )
              }
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                isUnder1500Active
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                  : "border-border-subtle bg-surface-2 text-ink-secondary hover:border-white/20 hover:bg-surface-3 hover:text-ink-primary"
              }`}
            >
              Under ₹1,500
            </button>

            <button
              type="button"
              aria-pressed={isDirectBookingActive}
              onClick={() =>
                updateParams({
                  booking_mode: isDirectBookingActive ? null : "internal",
                })
              }
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.97] ${
                isDirectBookingActive
                  ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                  : "border-border-subtle bg-surface-2 text-ink-secondary hover:border-white/20 hover:bg-surface-3 hover:text-ink-primary"
              }`}
            >
              Direct Booking
            </button>
          </div>

          {/* Sort Dropdown & Collapsible Filters Trigger */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-ink-muted">
                Sort by
              </span>
              <SortDropdown
                value={sortBy}
                onChange={(nextSort) =>
                  updateParams({
                    sort_by: nextSort === "date_asc" ? null : nextSort,
                  })
                }
              />
            </div>

            <div className="relative" ref={filtersContainerRef}>
              <button
                type="button"
                aria-expanded={isFiltersOpen}
                aria-controls="advanced-filters-panel"
                onClick={() => setIsFiltersOpen((prev) => !prev)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-[0.97] ${
                  isFiltersOpen || drawerFilterCount > 0
                    ? "border-accent bg-accent/15 text-accent shadow-[0_0_12px_-3px_rgba(244,63,94,0.35)]"
                    : "border-border-strong bg-surface-2 text-ink-primary hover:border-white/25 hover:bg-surface-3"
                }`}
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
                </svg>
                Filters
                {drawerFilterCount > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                    {drawerFilterCount}
                  </span>
                )}
              </button>

              <div
                id="advanced-filters-panel"
                role="region"
                aria-label="Date and price filters"
                aria-hidden={!isFiltersOpen}
                className={`fixed inset-x-4 bottom-4 z-50 origin-top-right rounded-2xl border border-white/10 bg-zinc-950/95 p-5 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-out sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 ${
                  isFiltersOpen
                    ? "visible translate-y-0 scale-100 opacity-100 pointer-events-auto"
                    : "invisible -translate-y-1 scale-95 opacity-0 pointer-events-none"
                }`}
              >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-primary">
                      Price &amp; Date Filters
                    </h2>
                    <button
                      type="button"
                      onClick={() => setIsFiltersOpen(false)}
                      aria-label="Close filters"
                      className="rounded-lg p-1 text-ink-muted hover:bg-surface-2 hover:text-ink-primary"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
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
                        value={fromDate}
                        onChange={(e) =>
                          updateParams({ from_date: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent focus:outline-none"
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
                        value={toDate}
                        onChange={(e) =>
                          updateParams({ to_date: e.target.value })
                        }
                        className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent focus:outline-none"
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
                        value={minPrice}
                        onChange={(e) =>
                          updateParams({ min_price: e.target.value })
                        }
                        placeholder="0"
                        className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted tabular-nums-data focus:border-accent focus:outline-none"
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
                        value={maxPrice}
                        onChange={(e) =>
                          updateParams({ max_price: e.target.value })
                        }
                        placeholder="5000"
                        className="mt-1 w-full rounded-xl border border-border-subtle bg-surface-2 px-2.5 py-1.5 text-xs text-ink-primary placeholder:text-ink-muted tabular-nums-data focus:border-accent focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        updateParams({
                          from_date: null,
                          to_date: null,
                          min_price: null,
                          max_price: null,
                        })
                      }
                      className="text-xs font-medium text-ink-secondary hover:text-ink-primary"
                    >
                      Clear dates &amp; price
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsFiltersOpen(false)}
                      className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition-all duration-200 hover:bg-accent-hover active:scale-[0.97]"
                    >
                      Done
                    </button>
                  </div>
                </div>
            </div>
          </div>
        </div>

        {/* Active Filter Chips & Result Count */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-ink-muted tabular-nums-data">
              {isLoading
                ? "Searching events..."
                : `${events.length} ${events.length === 1 ? "event" : "events"} found`}
            </p>

            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-ink-primary"
              >
                {chip.label}
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label}`}
                  className="text-ink-muted hover:text-ink-primary"
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg border border-border-strong bg-surface-2 px-3 py-1 text-xs font-medium text-ink-primary transition-all duration-200 hover:border-white/25 hover:bg-surface-3 active:scale-[0.97]"
            >
              Reset all
            </button>
          )}
        </div>
      </div>

      {/* Results Area */}
      <div>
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
              onClick={() => void fetchEvents()}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_4px_16px_-4px_rgba(244,63,94,0.45)] active:scale-[0.97]"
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
                className="mt-5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_4px_16px_-4px_rgba(244,63,94,0.45)] active:scale-[0.97]"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : viewMode === "grid" ? (
          isAllCategory && movieEvents.length > 0 ? (
            <div className="space-y-8">
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold tracking-tight text-ink-primary">
                    Now Showing (Movies)
                  </h2>
                  <button
                    type="button"
                    onClick={() => updateParams({ category: "Movies" })}
                    className="text-xs font-semibold text-accent transition-colors hover:text-accent-hover"
                  >
                    {`View all movies (${movieEvents.length}) →`}
                  </button>
                </div>
                <div
                  className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
                  data-testid="movies-grid"
                >
                  {featuredMoviesShelf.map((event) => (
                    <EventCard key={event.id} event={event} variant="movie" />
                  ))}
                </div>
              </div>

              {liveEvents.length > 0 && (
                <div className="border-t border-white/10 pt-6">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-lg font-bold tracking-tight text-ink-primary">
                      Live Events &amp; Experiences
                    </h2>
                    <span className="text-xs font-medium text-ink-muted tabular-nums-data">
                      {`${liveEvents.length} ${liveEvents.length === 1 ? "event" : "events"}`}
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
                    data-testid="events-grid"
                  >
                    {liveEvents.map((event) => (
                      <EventCard key={event.id} event={event} variant="event" />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : category === "Movies" ? (
            <div
              className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
              data-testid="movies-grid"
            >
              {events.map((event) => (
                <EventCard key={event.id} event={event} variant="movie" />
              ))}
            </div>
          ) : (
            <div
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
              data-testid="events-grid"
            >
              {events.map((event) => (
                <EventCard key={event.id} event={event} variant="event" />
              ))}
            </div>
          )
        ) : (
          <div className="space-y-8" data-testid="ra-list-view">
            {raDateGroups.map((group) => (
              <div key={group.dateKey}>
                <h2 className="border-b border-border-subtle pb-2 font-mono text-xs font-bold tracking-widest text-accent">
                  {group.header}
                </h2>
                <div className="divide-y divide-border-subtle">
                  {group.items.map((ev) => {
                    const isExternal = ev.booking_mode === "external";
                    const seatBadge = getSeatBadge(ev.seats_available);
                    const gradient = getCategoryGradient(ev.category);
                    const timeStr = formatEventTime(ev.date_time);
                    return (
                      <div
                        key={ev.id}
                        className="group relative flex flex-col gap-4 rounded-xl px-3 py-4 transition-all duration-200 hover:bg-white/[0.04] before:absolute before:bottom-3 before:left-0 before:top-3 before:w-0.5 before:rounded-full before:bg-rose-500 before:opacity-0 before:transition-opacity before:duration-200 hover:before:opacity-100 sm:flex-row sm:items-center sm:justify-between"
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
                                loading="lazy"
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
                          {isExternal ? (
                            <span className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                              External Listing
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${seatBadge.className}`}
                            >
                              {seatBadge.label}
                            </span>
                          )}
                          <span className="text-sm font-bold text-ink-primary tabular-nums-data">
                            {formatINR(ev.ticket_price)}
                          </span>
                          <Link
                            to={`/events/${ev.id}`}
                            className="rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_4px_14px_-4px_rgba(244,63,94,0.45)] active:scale-[0.97] no-underline"
                          >
                            {isExternal ? "View" : "Book"}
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
