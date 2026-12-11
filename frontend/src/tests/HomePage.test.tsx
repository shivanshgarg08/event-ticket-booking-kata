import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Navbar } from "../components/Navbar";
import * as authContextModule from "../context/AuthContext";
import * as apiModule from "../lib/api";
import { HomePage } from "../pages/HomePage";
import type { Event } from "../types/api";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    getEventCities: vi.fn().mockResolvedValue([]),
    eventsApi: {
      ...actual.eventsApi,
      list: vi.fn(),
      getCities: vi.fn().mockResolvedValue([]),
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

function LocationDisplay() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderHomePage(initialEntry = "/") {
  vi.spyOn(authContextModule, "useAuth").mockReturnValue({
    user: null,
    token: null,
    isLoading: false,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Navbar />
      <HomePage />
      <LocationDisplay />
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

  it("renders a single search input, 5-city selector, quick chips, sort dropdown, and collapsible filter drawer", async () => {
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);

    renderHomePage();
    await screen.findByText("Midnight Synthwave Live");

    // Only one visible searchbox in Navbar (no duplicate search box on HomePage)
    const searchBoxes = screen.getAllByRole("searchbox");
    expect(searchBoxes).toHaveLength(1);

    // 5-city selector includes Pune and Hyderabad
    const citySelect = screen.getByLabelText("Select city");
    expect(
      screen.getByRole("option", { name: /pune/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /hyderabad/i })
    ).toBeInTheDocument();

    fireEvent.change(citySelect, { target: { value: "Pune" } });

    // Category pill
    fireEvent.click(screen.getByRole("button", { name: "Music" }));

    // Quick chip: Under ₹500
    fireEvent.click(screen.getByRole("button", { name: "Under ₹500" }));

    // Sort dropdown
    fireEvent.change(screen.getByLabelText("Sort by"), {
      target: { value: "price_asc" },
    });

    // Open collapsible Filters drawer and set From/To Date and Min Price
    fireEvent.click(screen.getByRole("button", { name: /filters/i }));
    fireEvent.change(screen.getByLabelText("From Date"), {
      target: { value: "2026-11-01" },
    });
    fireEvent.change(screen.getByLabelText("To Date"), {
      target: { value: "2026-11-30" },
    });
    fireEvent.change(screen.getByLabelText("Min Price (₹)"), {
      target: { value: "20" },
    });

    // Submit search via Navbar form
    fireEvent.change(searchBoxes[0], { target: { value: "Synth" } });
    fireEvent.submit(searchBoxes[0].closest("form")!);

    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({
        search: "Synth",
        category: "Music",
        city: "Pune",
        date_from: "2026-11-01T00:00:00Z",
        date_to: "2026-11-30T23:59:59Z",
        min_price: "20",
        max_price: "500",
        sort_by: "price_asc",
      });
    });

    // URL search params persisted
    const qs = screen.getByTestId("location-search").textContent ?? "";
    expect(qs).toContain("q=Synth");
    expect(qs).toContain("city=Pune");
    expect(qs).toContain("sort_by=price_asc");

    fireEvent.click(screen.getByRole("button", { name: /reset all/i }));

    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({});
    });
  });

  it("shows empty-state UI with Clear filters CTA when filters match 0 events", async () => {
    vi.mocked(apiModule.eventsApi.list)
      .mockResolvedValueOnce(SAMPLE_EVENTS)
      .mockResolvedValueOnce([]);

    renderHomePage();
    await screen.findByText("Midnight Synthwave Live");

    const searchInput = screen.getByRole("searchbox");
    fireEvent.change(searchInput, {
      target: { value: "NonExistentShow" },
    });
    fireEvent.submit(searchInput.closest("form")!);

    expect(
      await screen.findByText("No events match your filters")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear filters" })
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

    // Filter by Hyderabad in Navbar city selector
    fireEvent.change(screen.getByLabelText("Select city"), {
      target: { value: "Hyderabad" },
    });
    await waitFor(() => {
      expect(apiModule.eventsApi.list).toHaveBeenLastCalledWith({
        media_type: "movie",
        city: "Hyderabad",
      });
    });
  });
});
