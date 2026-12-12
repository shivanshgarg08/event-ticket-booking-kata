import { useCallback, useEffect, useMemo, useState } from "react";
import { EventFormModal } from "../components/EventFormModal";
import { adminSyncApi, ApiError, eventsApi } from "../lib/api";
import { formatINR } from "../lib/currency";
import { formatEventDate, formatEventTime } from "../lib/format";
import type {
  AdminEventBooking,
  Event,
  EventCreateRequest,
  SyncSummaryResponse,
} from "../types/api";

const INDIA_CITIES = [
  "Delhi NCR",
  "Mumbai",
  "Bengaluru",
  "Pune",
  "Hyderabad",
] as const;

interface KpiSummary {
  totalEvents: number;
  totalAvailableSeats: number;
  soldOutEvents: number;
  inventoryValue: number;
}

function computeKpis(events: Event[]): KpiSummary {
  let totalAvailableSeats = 0;
  let soldOutEvents = 0;
  let inventoryValue = 0;

  for (const ev of events) {
    totalAvailableSeats += ev.seats_available;
    if (ev.seats_available === 0) {
      soldOutEvents += 1;
    }
    const price = Number(ev.ticket_price);
    if (Number.isFinite(price)) {
      inventoryValue += price * ev.seats_available;
    }
  }

  return {
    totalEvents: events.length,
    totalAvailableSeats,
    soldOutEvents,
    inventoryValue,
  };
}

function getStockVisuals(seatsAvailable: number, maxSeats: number) {
  if (seatsAvailable === 0) {
    return {
      percent: 0,
      barClass: "bg-status-danger",
      label: "Sold Out",
      badgeClass: "bg-status-danger/15 text-status-danger border-status-danger/30",
    };
  }

  const ratio = maxSeats > 0 ? Math.min(100, Math.round((seatsAvailable / maxSeats) * 100)) : 100;
  if (seatsAvailable <= 10) {
    return {
      percent: Math.max(8, ratio),
      barClass: "bg-status-warning",
      label: "Low Stock",
      badgeClass: "bg-status-warning/15 text-status-warning border-status-warning/30",
    };
  }

  return {
    percent: Math.max(12, ratio),
    barClass: "bg-status-success",
    label: "Available",
    badgeClass: "bg-status-success/15 text-status-success border-status-success/30",
  };
}

/** Fever Business-inspired Admin Dashboard for event CRUD and inventory management. */
export function AdminDashboardPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);

  const [deletingEvent, setDeletingEvent] = useState<Event | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [addSeatsEvent, setAddSeatsEvent] = useState<Event | null>(null);
  const [seatsToAdd, setSeatsToAdd] = useState<string>("10");
  const [isAddingSeats, setIsAddingSeats] = useState(false);
  const [addSeatsError, setAddSeatsError] = useState<string | null>(null);

  const [bookingsEvent, setBookingsEvent] = useState<Event | null>(null);
  const [eventBookings, setEventBookings] = useState<AdminEventBooking[]>([]);
  const [isBookingsLoading, setIsBookingsLoading] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const [syncingSource, setSyncingSource] = useState<
    "movies" | "events" | "india" | null
  >(null);
  const [indiaSyncCity, setIndiaSyncCity] = useState<string>("ALL");
  const [syncSummary, setSyncSummary] = useState<SyncSummaryResponse | null>(
    null
  );
  const [syncError, setSyncError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setIsLoading(true);
    setPageError(null);
    try {
      const data = await eventsApi.list();
      setEvents(data);
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Failed to load event inventory."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const kpis = useMemo(() => computeKpis(events), [events]);

  const maxSeats = useMemo(
    () => events.reduce((max, ev) => Math.max(max, ev.seats_available), 0),
    [events]
  );

  const openCreateModal = () => {
    setEditingEvent(null);
    setIsFormOpen(true);
  };

  const openEditModal = (event: Event) => {
    setEditingEvent(event);
    setIsFormOpen(true);
  };

  const closeFormModal = () => {
    setIsFormOpen(false);
    setEditingEvent(null);
  };

  const openBookingsModal = useCallback(async (ev: Event) => {
    setBookingsEvent(ev);
    setEventBookings([]);
    setBookingsError(null);
    setIsBookingsLoading(true);
    try {
      const data = await eventsApi.getEventBookings(ev.id);
      setEventBookings(data);
    } catch (err) {
      setBookingsError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Failed to load event bookings."
      );
    } finally {
      setIsBookingsLoading(false);
    }
  }, []);

  const closeBookingsModal = useCallback(() => {
    setBookingsEvent(null);
    setEventBookings([]);
    setBookingsError(null);
  }, []);

  useEffect(() => {
    if (!bookingsEvent) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeBookingsModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [bookingsEvent, closeBookingsModal]);

  const handleFormSubmit = async (payload: EventCreateRequest) => {
    if (editingEvent) {
      const updated = await eventsApi.update(editingEvent.id, payload);
      setEvents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
    } else {
      const created = await eventsApi.create(payload);
      setEvents((prev) => [created, ...prev]);
    }
    closeFormModal();
  };

  const openAddSeatsModal = (event: Event) => {
    setAddSeatsEvent(event);
    setSeatsToAdd("10");
    setAddSeatsError(null);
  };

  const closeAddSeatsModal = () => {
    setAddSeatsEvent(null);
    setAddSeatsError(null);
  };

  const handleAddSeatsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addSeatsEvent) return;
    const parsedSeats = Number.parseInt(seatsToAdd, 10);
    if (!Number.isInteger(parsedSeats) || parsedSeats <= 0) {
      setAddSeatsError("Please enter a positive whole number of seats.");
      return;
    }
    setIsAddingSeats(true);
    setAddSeatsError(null);
    try {
      const updated = await eventsApi.addSeats(addSeatsEvent.id, parsedSeats);
      setEvents((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      closeAddSeatsModal();
    } catch (err) {
      setAddSeatsError(
        err instanceof Error ? err.message : "Failed to add seats."
      );
    } finally {
      setIsAddingSeats(false);
    }
  };

  const handleSyncCatalog = async (source: "movies" | "events" | "india") => {
    setSyncingSource(source);
    setSyncSummary(null);
    setSyncError(null);
    try {
      let summary: SyncSummaryResponse;
      if (source === "movies") {
        summary = await adminSyncApi.syncLiveMovies({
          region: "IN",
          city: "Delhi NCR",
          limit: 10,
        });
      } else if (source === "events") {
        summary = await adminSyncApi.syncLiveEvents({
          country_code: "IN",
          city: "Delhi",
          limit: 10,
        });
      } else if (indiaSyncCity === "ALL") {
        const results = await Promise.all(
          INDIA_CITIES.map((city) =>
            adminSyncApi.syncIndiaEvents({ city, limit: 10 })
          )
        );
        summary = results.reduce<SyncSummaryResponse>(
          (acc, item) => ({
            source: item.source || "serpapi_india",
            created: acc.created + item.created,
            updated: acc.updated + item.updated,
            skipped: acc.skipped + item.skipped,
            total_processed: acc.total_processed + item.total_processed,
          }),
          {
            source: "serpapi_india",
            created: 0,
            updated: 0,
            skipped: 0,
            total_processed: 0,
          }
        );
      } else {
        summary = await adminSyncApi.syncIndiaEvents({
          city: indiaSyncCity,
          limit: 10,
        });
      }
      setSyncSummary(summary);
      await loadEvents();
    } catch (err) {
      if (err instanceof ApiError) {
        setSyncError(
          err.status === 503 || err.status === 502
            ? `Catalog sync unavailable (${err.status}): ${err.message}`
            : err.message
        );
      } else if (err instanceof Error) {
        setSyncError(err.message);
      } else {
        setSyncError("Unable to sync external catalog. Please try again.");
      }
    } finally {
      setSyncingSource(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await eventsApi.delete(deletingEvent.id);
      const deletedId = deletingEvent.id;
      setEvents((prev) => prev.filter((item) => item.id !== deletedId));
      setDeletingEvent(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setPageError(err.message);
      } else if (err instanceof Error) {
        setPageError(err.message);
      } else {
        setPageError("Failed to delete event.");
      }
      setDeletingEvent(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">
            Operations Console
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Manage event catalog, pricing, and live seat inventory.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-accent-hover"
        >
          <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Create Event
        </button>
      </div>

      {/* Live Catalog Sync Bar */}
      <div className="mt-6 rounded-2xl border border-border-subtle bg-surface-1 p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">
              Live Catalog Sync
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Pull now-playing Indian cinema &amp; live events directly into your
              INR catalog.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={syncingSource !== null}
              onClick={() => void handleSyncCatalog("movies")}
              className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {syncingSource === "movies" && (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                />
              )}
              {syncingSource === "movies"
                ? "Syncing Movies..."
                : "Sync Live Movies (TMDB)"}
            </button>

            <button
              type="button"
              disabled={syncingSource !== null}
              onClick={() => void handleSyncCatalog("events")}
              className="inline-flex items-center gap-2 rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-xs font-semibold text-ink-primary transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {syncingSource === "events" && (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                />
              )}
              {syncingSource === "events"
                ? "Syncing Events..."
                : "Sync Live Events (Ticketmaster)"}
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="india-sync-city" className="sr-only">
                India sync city
              </label>
              <select
                id="india-sync-city"
                aria-label="India sync city"
                value={indiaSyncCity}
                onChange={(e) => setIndiaSyncCity(e.target.value)}
                disabled={syncingSource !== null}
                className="rounded-xl border border-border-strong bg-surface-2 px-3 py-2 text-xs font-medium text-ink-primary focus:border-accent focus:outline-none disabled:opacity-60"
              >
                <option value="ALL">All 5 Cities</option>
                {INDIA_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={syncingSource !== null}
                onClick={() => void handleSyncCatalog("india")}
                className="inline-flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/15 px-4 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {syncingSource === "india" && (
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                  />
                )}
                {syncingSource === "india"
                  ? "Syncing India Events..."
                  : "Sync India Events (SerpApi)"}
              </button>
            </div>
          </div>
        </div>

        {syncSummary && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-status-success/30 bg-status-success/10 px-4 py-2.5 text-xs text-status-success"
          >
            Synced <strong className="uppercase">{syncSummary.source}</strong>:{" "}
            <span className="font-semibold">{syncSummary.created} created</span>,{" "}
            <span className="font-semibold">{syncSummary.updated} updated</span>,{" "}
            <span>{syncSummary.skipped} skipped</span>.
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-2.5 text-xs text-status-danger"
          >
            {syncError}
          </div>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Total Events
          </p>
          <p
            data-testid="kpi-total-events"
            className="mt-2 text-3xl font-bold text-ink-primary tabular-nums-data"
          >
            {kpis.totalEvents}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Total Available Seats
          </p>
          <p
            data-testid="kpi-total-seats"
            className="mt-2 text-3xl font-bold text-ink-primary tabular-nums-data"
          >
            {kpis.totalAvailableSeats.toLocaleString("en-US")}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Sold-Out Events
          </p>
          <p
            data-testid="kpi-sold-out"
            className={`mt-2 text-3xl font-bold tabular-nums-data ${
              kpis.soldOutEvents > 0 ? "text-status-danger" : "text-ink-primary"
            }`}
          >
            {kpis.soldOutEvents}
          </p>
        </div>

        <div className="rounded-2xl border border-border-subtle bg-surface-1 p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Inventory Value
          </p>
          <p
            data-testid="kpi-inventory-value"
            className="mt-2 text-3xl font-bold text-ink-primary tabular-nums-data"
          >
            {formatINR(kpis.inventoryValue)}
          </p>
        </div>
      </div>

      {pageError && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger"
        >
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="rounded-lg border border-status-danger/40 px-3 py-1 text-xs font-semibold hover:bg-status-danger/20"
          >
            Retry
          </button>
        </div>
      )}

      {/* Inventory Management Table */}
      <div className="mt-6 overflow-hidden rounded-2xl border border-border-subtle bg-surface-1">
        <div className="flex items-center justify-between border-b border-border-subtle px-6 py-4">
          <h2 className="text-base font-semibold text-ink-primary">
            Event Inventory
          </h2>
          <span className="text-xs text-ink-muted tabular-nums-data">
            {events.length} {events.length === 1 ? "event" : "events"}
          </span>
        </div>

        {isLoading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-14 animate-pulse rounded-xl bg-surface-2"
              />
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-ink-primary">
              No events in inventory yet.
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Create your first event to start selling tickets.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Create Event
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-2/60 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <th scope="col" className="px-6 py-3.5">
                    Event
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Venue
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-right">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Seat Availability
                  </th>
                  <th scope="col" className="px-6 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {events.map((ev) => {
                  const stock = getStockVisuals(ev.seats_available, maxSeats);
                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-surface-2/50"
                    >
                      <td className="px-6 py-4">
                        <div className="font-semibold text-ink-primary">
                          {ev.name}
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-ink-muted">
                          {ev.event_code}
                        </div>
                      </td>

                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-full border border-border-strong bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-ink-secondary">
                          {ev.category}
                        </span>
                      </td>

                      <td className="px-4 py-4 text-ink-secondary">
                        {ev.venue}
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-ink-primary">
                          {formatEventDate(ev.date_time)}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {formatEventTime(ev.date_time)}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-right font-medium text-ink-primary tabular-nums-data">
                        {formatINR(ev.ticket_price)}
                      </td>

                      <td className="px-4 py-4 min-w-[180px]">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-ink-primary tabular-nums-data">
                            {ev.seats_available} seats
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${stock.badgeClass}`}
                          >
                            {stock.label}
                          </span>
                        </div>
                        <div
                          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
                          role="progressbar"
                          aria-valuenow={ev.seats_available}
                          aria-valuemin={0}
                          aria-valuemax={Math.max(maxSeats, ev.seats_available, 1)}
                          aria-label={`${ev.name} seat availability`}
                        >
                          <div
                            className={`h-full rounded-full transition-all ${stock.barClass}`}
                            style={{ width: `${stock.percent}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openBookingsModal(ev)}
                            aria-label={`View bookings for ${ev.name}`}
                            className="rounded-lg border border-border-strong bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-3"
                          >
                            View Bookings
                          </button>
                          <button
                            type="button"
                            onClick={() => openAddSeatsModal(ev)}
                            aria-label={`Add seats for ${ev.name}`}
                            className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-accent/20"
                          >
                            Add Seats
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            aria-label={`Edit ${ev.name}`}
                            className="rounded-lg border border-border-strong bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:bg-surface-3"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEvent(ev)}
                            aria-label={`Delete ${ev.name}`}
                            className="rounded-lg border border-status-danger/30 bg-status-danger/10 px-3 py-1.5 text-xs font-medium text-status-danger transition-colors hover:bg-status-danger/20"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Event Modal */}
      <EventFormModal
        isOpen={isFormOpen}
        event={editingEvent}
        onClose={closeFormModal}
        onSubmit={handleFormSubmit}
      />

      {/* Per-Event Bookings Modal */}
      {bookingsEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-bookings-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeBookingsModal();
            }
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border-subtle px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-accent">
                  Attendee Bookings
                </p>
                <h2
                  id="event-bookings-modal-title"
                  className="mt-0.5 text-lg font-semibold text-ink-primary"
                >
                  {bookingsEvent.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeBookingsModal}
                aria-label="Close bookings modal"
                className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {isBookingsLoading ? (
                <div className="space-y-3" aria-label="Loading event bookings">
                  {[1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="h-12 animate-pulse rounded-xl bg-surface-2"
                    />
                  ))}
                </div>
              ) : bookingsError ? (
                <div
                  role="alert"
                  className="flex flex-col items-start justify-between gap-3 rounded-xl border border-status-danger/40 bg-status-danger/10 p-4 text-sm text-status-danger sm:flex-row sm:items-center"
                >
                  <span>{bookingsError}</span>
                  <button
                    type="button"
                    onClick={() => void openBookingsModal(bookingsEvent)}
                    className="rounded-lg border border-status-danger/40 px-3 py-1.5 text-xs font-semibold hover:bg-status-danger/20"
                  >
                    Retry
                  </button>
                </div>
              ) : eventBookings.length === 0 ? (
                <div className="rounded-xl border border-border-subtle bg-surface-2/60 p-10 text-center">
                  <p className="text-sm font-medium text-ink-primary">
                    No bookings for this event yet.
                  </p>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Attendee reservations will appear here once tickets are booked.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-subtle bg-surface-2/70 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        <th scope="col" className="px-4 py-3">
                          Attendee
                        </th>
                        <th scope="col" className="px-4 py-3">
                          Email
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Seats
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Total Paid
                        </th>
                        <th scope="col" className="px-4 py-3 text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {eventBookings.map((bk) => {
                        const isConfirmed = bk.status === "confirmed";
                        return (
                          <tr
                            key={bk.id}
                            className="transition-colors hover:bg-surface-2/40"
                          >
                            <td className="px-4 py-3 font-medium text-ink-primary">
                              {bk.user_full_name}
                            </td>
                            <td className="px-4 py-3 text-ink-secondary">
                              {bk.user_email}
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-ink-primary tabular-nums-data">
                              {bk.num_seats ?? bk.tickets}
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-ink-primary tabular-nums-data">
                              {formatINR(bk.total_price)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                  isConfirmed
                                    ? "border-status-success/30 bg-status-success/15 text-status-success"
                                    : "border-border-strong bg-surface-3 text-ink-secondary"
                                }`}
                              >
                                {bk.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-event-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-1 p-6 shadow-2xl">
            <h2
              id="delete-event-modal-title"
              className="text-lg font-semibold text-ink-primary"
            >
              Delete Event
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-ink-primary">
                {deletingEvent.name}
              </span>{" "}
              (<span className="font-mono text-xs">{deletingEvent.event_code}</span>
              )? This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeletingEvent(null)}
                disabled={isDeleting}
                className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary hover:bg-surface-3 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={isDeleting}
                className="rounded-xl bg-status-danger px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-600 disabled:opacity-60"
              >
                {isDeleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Seats Modal */}
      {addSeatsEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-seats-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isAddingSeats) {
              closeAddSeatsModal();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-1 p-6 shadow-2xl">
            <h2
              id="add-seats-modal-title"
              className="text-lg font-semibold text-ink-primary"
            >
              Add Seats
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Increase available seat inventory for{" "}
              <span className="font-semibold text-ink-primary">
                {addSeatsEvent.name}
              </span>{" "}
              (currently {addSeatsEvent.seats_available} seats).
            </p>
            <form onSubmit={(e) => void handleAddSeatsSubmit(e)} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="add-seats-count"
                  className="block text-xs font-medium uppercase tracking-wider text-ink-secondary"
                >
                  Seats to Add
                </label>
                <input
                  id="add-seats-count"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={seatsToAdd}
                  onChange={(e) => setSeatsToAdd(e.target.value)}
                  disabled={isAddingSeats}
                  className="mt-1.5 w-full rounded-xl border border-border-strong bg-surface-2 px-3.5 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none disabled:opacity-50"
                />
              </div>
              {addSeatsError && (
                <p role="alert" className="text-xs font-medium text-status-danger">
                  {addSeatsError}
                </p>
              )}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeAddSeatsModal}
                  disabled={isAddingSeats}
                  className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary hover:bg-surface-3 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSeats}
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {isAddingSeats ? "Adding..." : "Add Seats"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
