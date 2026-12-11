import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as apiModule from "../lib/api";
import { HomePage } from "../pages/HomePage";
import type { Event } from "../types/api";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    eventsApi: {
      ...actual.eventsApi,
      list: vi.fn(),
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
    ticket_price: "45.00",
    seats_available: 120,
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
  },
  {
    id: "ev-2",
    event_code: "COM-202",
    name: "Late Night Standup",
    venue: "The Cellar",
    category: "Comedy",
    date_time: "2026-11-22T21:30:00Z",
    ticket_price: "25.00",
    seats_available: 5,
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
  },
  {
    id: "ev-3",
    event_code: "TEC-303",
    name: "Systems Conf",
    venue: "Civic Hall",
    category: "Tech",
    date_time: "2026-12-01T09:00:00Z",
    ticket_price: "199.00",
    seats_available: 0,
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
  },
];

function renderHomePage(initialEntry = "/") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <HomePage />
    </MemoryRouter>
  );
}

describe("HomePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders events with Available, Low Seats, and Sold Out badges", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);

    renderHomePage();

    expect(
      await screen.findByText("Midnight Synthwave Live")
    ).toBeInTheDocument();
    expect(screen.getByText("Late Night Standup")).toBeInTheDocument();
    expect(screen.getByText("Systems Conf")).toBeInTheDocument();

    expect(screen.getByText("Available")).toBeInTheDocument();
    expect(screen.getByText("Low Seats")).toBeInTheDocument();
    expect(screen.getByText("Sold Out")).toBeInTheDocument();
  });

  it("builds filter queries for search, category, date range, and price range", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);

    renderHomePage();
    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(screen.getByRole("button", { name: "Music" }));
    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "Synth" },
    });
    fireEvent.change(screen.getByLabelText("From Date"), {
      target: { value: "2026-11-01" },
    });
    fireEvent.change(screen.getByLabelText("To Date"), {
      target: { value: "2026-11-30" },
    });
    fireEvent.change(screen.getByLabelText("Min Price (₹)"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByLabelText("Max Price (₹)"), {
      target: { value: "100" },
    });

    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({
        search: "Synth",
        category: "Music",
        date_from: "2026-11-01T00:00:00Z",
        date_to: "2026-11-30T23:59:59Z",
        min_price: "20",
        max_price: "100",
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /reset filters/i }));

    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({});
    });
  });

  it("shows empty-state UI when filters match 0 events", async () => {
    vi.mocked(apiModule.eventsApi.list)
      .mockResolvedValueOnce(SAMPLE_EVENTS)
      .mockResolvedValueOnce([]);

    renderHomePage();
    await screen.findByText("Midnight Synthwave Live");

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "NonExistentShow" },
    });

    expect(
      await screen.findByText("No events match your filters")
    ).toBeInTheDocument();
  });

  it("toggles between Grid and RA List views and filters Movies and City", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);

    renderHomePage();
    await screen.findByText("Midnight Synthwave Live");

    // Toggle to RA List view
    fireEvent.click(screen.getByRole("button", { name: "RA List" }));
    expect(screen.getByTestId("ra-list-view")).toBeInTheDocument();
    expect(
      screen.getByText(/^(FRI, 20 NOV 2026|SAT, 21 NOV 2026)$/i)
    ).toBeInTheDocument();

    // Toggle back to Grid view
    fireEvent.click(screen.getByRole("button", { name: "Grid" }));
    expect(screen.queryByTestId("ra-list-view")).not.toBeInTheDocument();

    // Filter by Movies tab
    fireEvent.click(screen.getByRole("button", { name: "Movies" }));
    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({
        media_type: "movie",
      });
    });

    // Filter by City dropdown
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Delhi NCR" },
    });
    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({
        media_type: "movie",
        city: "Delhi NCR",
      });
    });
  });
});
