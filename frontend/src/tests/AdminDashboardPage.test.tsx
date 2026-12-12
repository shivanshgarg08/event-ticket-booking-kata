import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as apiModule from "../lib/api";
import { AdminDashboardPage } from "../pages/AdminDashboardPage";
import type { Event } from "../types/api";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    eventsApi: {
      ...actual.eventsApi,
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      addSeats: vi.fn(),
      delete: vi.fn(),
      getEventBookings: vi.fn(),
    },
    adminSyncApi: {
      ...actual.adminSyncApi,
      syncLiveMovies: vi.fn(),
      syncLiveEvents: vi.fn(),
      syncIndiaEvents: vi.fn(),
    },
  };
});

const SAMPLE_EVENTS: Event[] = [
  {
    id: "ev-1",
    event_code: "MUS-101",
    name: "Midnight Synthwave Live",
    venue: "Warehouse 9",
    category: "Music",
    date_time: "2026-11-20T20:00:00Z",
    ticket_price: "50.00",
    seats_available: 120,
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
  },
  {
    id: "ev-2",
    event_code: "COM-202",
    name: "Late Night Comedy Jam",
    venue: "Laugh Factory",
    category: "Comedy",
    date_time: "2026-11-22T21:30:00Z",
    ticket_price: "35.00",
    seats_available: 0,
    created_at: "2026-10-02T10:00:00Z",
    updated_at: "2026-10-02T10:00:00Z",
  },
  {
    id: "ev-3",
    event_code: "TEC-303",
    name: "Frontend Architecture Summit",
    venue: "Pier 27",
    category: "Tech",
    date_time: "2026-12-01T09:00:00Z",
    ticket_price: "100.00",
    seats_available: 8,
    created_at: "2026-10-03T10:00:00Z",
    updated_at: "2026-10-03T10:00:00Z",
  },
];

function renderAdminDashboard() {
  return render(
    <MemoryRouter>
      <AdminDashboardPage />
    </MemoryRouter>
  );
}

describe("AdminDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes and displays KPI summary metrics and event inventory table", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);

    renderAdminDashboard();

    expect(
      await screen.findByText("Midnight Synthwave Live")
    ).toBeInTheDocument();

    // Total Events: 3, Total Seats: 120 + 0 + 8 = 128, Sold Out: 1, Inventory Value: 120*50 + 0*35 + 8*100 = $6,800.00
    expect(screen.getByTestId("kpi-total-events")).toHaveTextContent("3");
    expect(screen.getByTestId("kpi-total-seats")).toHaveTextContent("128");
    expect(screen.getByTestId("kpi-sold-out")).toHaveTextContent("1");
    expect(screen.getByTestId("kpi-inventory-value")).toHaveTextContent(
      "₹6,800"
    );

    expect(screen.getByText("MUS-101")).toBeInTheDocument();
    expect(screen.getByText("Sold Out")).toBeInTheDocument();
    expect(screen.getByText("Low Stock")).toBeInTheDocument();
    expect(screen.getByText("Available")).toBeInTheDocument();
  });

  it("validates and submits the Create Event modal and updates table and KPIs", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    const createdEvent: Event = {
      id: "ev-4",
      event_code: "ART-404",
      name: "Neon Light Exhibition",
      venue: "Gallery North",
      category: "Arts",
      date_time: "2026-12-15T18:00:00.000Z",
      ticket_price: "25.00",
      seats_available: 40,
      created_at: "2026-10-10T10:00:00Z",
      updated_at: "2026-10-10T10:00:00Z",
    };
    vi.mocked(apiModule.eventsApi.create).mockResolvedValueOnce(createdEvent);

    renderAdminDashboard();

    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(screen.getByRole("button", { name: /create event/i }));
    const dialog = screen.getByRole("dialog");

    // Submit empty form to verify client-side validation
    fireEvent.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );
    expect(
      within(dialog).getByText("Event code is required.")
    ).toBeInTheDocument();
    expect(apiModule.eventsApi.create).not.toHaveBeenCalled();

    // Fill valid fields
    fireEvent.change(within(dialog).getByLabelText(/event code/i), {
      target: { value: "ART-404" },
    });
    fireEvent.change(within(dialog).getByLabelText(/category/i), {
      target: { value: "Arts" },
    });
    fireEvent.change(within(dialog).getByLabelText(/event name/i), {
      target: { value: "Neon Light Exhibition" },
    });
    fireEvent.change(within(dialog).getByLabelText(/venue/i), {
      target: { value: "Gallery North" },
    });
    fireEvent.change(within(dialog).getByLabelText(/date & time/i), {
      target: { value: "2026-12-15T18:00" },
    });
    fireEvent.change(within(dialog).getByLabelText(/price \(₹\)/i), {
      target: { value: "25" },
    });
    fireEvent.change(within(dialog).getByLabelText(/seats available/i), {
      target: { value: "40" },
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );

    await waitFor(() => {
      expect(apiModule.eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          event_code: "ART-404",
          name: "Neon Light Exhibition",
          category: "Arts",
          venue: "Gallery North",
          ticket_price: "25.00",
          seats_available: 40,
        })
      );
    });

    expect(
      await screen.findByText("Neon Light Exhibition")
    ).toBeInTheDocument();
    expect(screen.getByTestId("kpi-total-events")).toHaveTextContent("4");
    expect(screen.getByTestId("kpi-total-seats")).toHaveTextContent("168");
  });

  it("prefills Edit Event modal and updates the event row on submit", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    vi.mocked(apiModule.eventsApi.update).mockResolvedValueOnce({
      ...SAMPLE_EVENTS[0],
      name: "Midnight Synthwave Encore",
      ticket_price: "65.00",
    });

    renderAdminDashboard();

    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(
      screen.getByRole("button", { name: "Edit Midnight Synthwave Live" })
    );

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByLabelText(/event code/i)).toHaveValue("MUS-101");
    expect(within(dialog).getByLabelText(/event name/i)).toHaveValue(
      "Midnight Synthwave Live"
    );
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue("Warehouse 9");

    fireEvent.change(within(dialog).getByLabelText(/event name/i), {
      target: { value: "Midnight Synthwave Encore" },
    });
    fireEvent.change(within(dialog).getByLabelText(/price \(₹\)/i), {
      target: { value: "65" },
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: /save changes/i })
    );

    await waitFor(() => {
      expect(apiModule.eventsApi.update).toHaveBeenCalledWith(
        "ev-1",
        expect.objectContaining({
          event_code: "MUS-101",
          name: "Midnight Synthwave Encore",
          ticket_price: "65.00",
        })
      );
    });

    expect(
      await screen.findByText("Midnight Synthwave Encore")
    ).toBeInTheDocument();
    expect(screen.getByText("₹65")).toBeInTheDocument();
  });

  it("confirms and deletes an event, updating table and KPIs immediately", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    vi.mocked(apiModule.eventsApi.delete).mockResolvedValueOnce(undefined);

    renderAdminDashboard();

    await screen.findByText("Late Night Comedy Jam");

    fireEvent.click(
      screen.getByRole("button", { name: "Delete Late Night Comedy Jam" })
    );

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/are you sure you want to delete/i)
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /confirm delete/i })
    );

    await waitFor(() => {
      expect(apiModule.eventsApi.delete).toHaveBeenCalledWith("ev-2");
    });

    expect(
      screen.queryByText("Late Night Comedy Jam")
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("kpi-total-events")).toHaveTextContent("2");
    expect(screen.getByTestId("kpi-sold-out")).toHaveTextContent("0");
  });

  it("displays server error inside modal when event creation fails", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce([]);
    vi.mocked(apiModule.eventsApi.create).mockRejectedValueOnce(
      new apiModule.ApiError(409, "Event code already exists")
    );

    renderAdminDashboard();

    await screen.findByText(/no events in inventory yet/i);

    fireEvent.click(screen.getAllByRole("button", { name: /create event/i })[0]);
    const dialog = screen.getByRole("dialog");

    fireEvent.change(within(dialog).getByLabelText(/event code/i), {
      target: { value: "DUP-100" },
    });
    fireEvent.change(within(dialog).getByLabelText(/category/i), {
      target: { value: "Music" },
    });
    fireEvent.change(within(dialog).getByLabelText(/event name/i), {
      target: { value: "Duplicate Event" },
    });
    fireEvent.change(within(dialog).getByLabelText(/venue/i), {
      target: { value: "Main Hall" },
    });
    fireEvent.change(within(dialog).getByLabelText(/date & time/i), {
      target: { value: "2026-12-20T20:00" },
    });
    fireEvent.change(within(dialog).getByLabelText(/price \(₹\)/i), {
      target: { value: "40" },
    });
    fireEvent.change(within(dialog).getByLabelText(/seats available/i), {
      target: { value: "100" },
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Event code already exists");
  });

  it("opens per-event bookings modal and renders attendee rows or empty state", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    vi.mocked(apiModule.eventsApi.getEventBookings)
      .mockResolvedValueOnce([
        {
          id: "bk-1",
          user_id: "u-1",
          event_id: "ev-1",
          tickets: 2,
          num_seats: 2,
          total_price: "100.00",
          status: "confirmed",
          booked_at: "2026-10-05T12:00:00Z",
          user_full_name: "Alice Johnson",
          user_email: "alice@example.com",
        },
      ])
      .mockResolvedValueOnce([]);

    renderAdminDashboard();

    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(
      screen.getByRole("button", {
        name: "View bookings for Midnight Synthwave Live",
      })
    );

    const modal = await screen.findByRole("dialog");
    expect(apiModule.eventsApi.getEventBookings).toHaveBeenCalledWith("ev-1");
    expect(await within(modal).findByText("Alice Johnson")).toBeInTheDocument();
    expect(within(modal).getByText("alice@example.com")).toBeInTheDocument();
    expect(within(modal).getByText("₹100")).toBeInTheDocument();

    fireEvent.click(
      within(modal).getByRole("button", { name: /close bookings modal/i })
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "View bookings for Late Night Comedy Jam",
      })
    );

    const emptyModal = await screen.findByRole("dialog");
    expect(
      await within(emptyModal).findByText(/no bookings for this event yet/i)
    ).toBeInTheDocument();
  });

  it("submits optional thumbnail_url, video_url, and media_type from EventFormModal", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce([]);
    vi.mocked(apiModule.eventsApi.create).mockResolvedValueOnce({
      ...SAMPLE_EVENTS[0],
      id: "ev-5",
      media_type: "movie",
      thumbnail_url: "https://images.example.com/poster.jpg",
      video_url: "https://youtu.be/dQw4w9WgXcQ",
    });

    renderAdminDashboard();

    await screen.findByText(/no events in inventory yet/i);
    fireEvent.click(screen.getAllByRole("button", { name: /create event/i })[0]);

    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/event code/i), {
      target: { value: "MOV-500" },
    });
    fireEvent.change(within(dialog).getByLabelText(/category/i), {
      target: { value: "Arts" },
    });
    fireEvent.change(within(dialog).getByLabelText(/event name/i), {
      target: { value: "Indie Film Premiere" },
    });
    fireEvent.change(within(dialog).getByLabelText(/venue/i), {
      target: { value: "Alamo Drafthouse" },
    });
    fireEvent.change(within(dialog).getByLabelText(/date & time/i), {
      target: { value: "2026-12-20T20:00" },
    });
    fireEvent.change(within(dialog).getByLabelText(/price \(₹\)/i), {
      target: { value: "18" },
    });
    fireEvent.change(within(dialog).getByLabelText(/seats available/i), {
      target: { value: "80" },
    });
    fireEvent.change(within(dialog).getByLabelText(/media type/i), {
      target: { value: "movie" },
    });
    fireEvent.change(within(dialog).getByLabelText(/thumbnail url/i), {
      target: { value: "https://images.example.com/poster.jpg" },
    });
    fireEvent.change(within(dialog).getByLabelText(/video \/ trailer url/i), {
      target: { value: "https://youtu.be/dQw4w9WgXcQ" },
    });

    expect(
      within(dialog).getByRole("img", { name: "Thumbnail preview" })
    ).toHaveAttribute("src", "https://images.example.com/poster.jpg");

    fireEvent.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );

    await waitFor(() => {
      expect(apiModule.eventsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          media_type: "movie",
          thumbnail_url: "https://images.example.com/poster.jpg",
          video_url: "https://youtu.be/dQw4w9WgXcQ",
        })
      );
    });
  });

  it("syncs live movies and shows summary, and handles 503 error banner", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);
    vi.mocked(apiModule.adminSyncApi.syncLiveMovies).mockResolvedValueOnce({
      source: "tmdb",
      created: 4,
      updated: 2,
      skipped: 0,
      total_processed: 6,
    });
    vi.mocked(apiModule.adminSyncApi.syncLiveEvents).mockRejectedValueOnce(
      new apiModule.ApiError(503, "Ticketmaster API key is not configured")
    );

    renderAdminDashboard();
    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(
      screen.getByRole("button", { name: /sync live movies \(tmdb\)/i })
    );

    const statusBanner = await screen.findByRole("status");
    expect(statusBanner).toHaveTextContent(/4 created/i);
    expect(statusBanner).toHaveTextContent(/2 updated/i);

    fireEvent.click(
      screen.getByRole("button", { name: /sync live events \(ticketmaster\)/i })
    );

    const alertBanner = await screen.findByRole("alert");
    expect(alertBanner).toHaveTextContent(/503/i);
    expect(alertBanner).toHaveTextContent(
      /ticketmaster api key is not configured/i
    );
  });

  it("syncs India events via SerpApi for selected city and handles 503 error", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);
    vi.mocked(apiModule.adminSyncApi.syncIndiaEvents)
      .mockResolvedValueOnce({
        source: "serpapi_india",
        created: 6,
        updated: 1,
        skipped: 0,
        total_processed: 7,
      })
      .mockRejectedValueOnce(
        new apiModule.ApiError(503, "SerpApi key is not configured")
      );

    renderAdminDashboard();
    await screen.findByText("Midnight Synthwave Live");

    fireEvent.change(screen.getByLabelText("India sync city"), {
      target: { value: "Pune" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /sync india events \(serpapi\)/i })
    );

    const statusBanner = await screen.findByRole("status");
    expect(statusBanner).toHaveTextContent(/6 created/i);
    expect(statusBanner).toHaveTextContent(/1 updated/i);
    expect(apiModule.adminSyncApi.syncIndiaEvents).toHaveBeenCalledWith({
      city: "Pune",
      limit: 10,
    });

    fireEvent.click(
      screen.getByRole("button", { name: /sync india events \(serpapi\)/i })
    );

    const alertBanner = await screen.findByRole("alert");
    expect(alertBanner).toHaveTextContent(/503/i);
    expect(alertBanner).toHaveTextContent(/serpapi key is not configured/i);
  });

  it("opens Add Seats modal, calls eventsApi.addSeats, and updates seat inventory", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);
    vi.mocked(apiModule.eventsApi.addSeats).mockResolvedValueOnce({
      ...SAMPLE_EVENTS[0],
      seats_available: 150,
    });

    renderAdminDashboard();
    await screen.findByText("Midnight Synthwave Live");
    expect(screen.getByTestId("kpi-total-seats")).toHaveTextContent("128");

    fireEvent.click(
      screen.getByRole("button", { name: /add seats for midnight synthwave live/i })
    );

    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/seats to add/i), {
      target: { value: "30" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /^add seats$/i }));

    await waitFor(() => {
      expect(apiModule.eventsApi.addSeats).toHaveBeenCalledWith("ev-1", 30);
    });

    await waitFor(() => {
      expect(screen.getByText("150 seats")).toBeInTheDocument();
      expect(screen.getByTestId("kpi-total-seats")).toHaveTextContent("158");
    });
  });
});
