import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as apiModule from "../lib/api";
import { MyBookingsPage } from "../pages/MyBookingsPage";
import type { Booking, Event } from "../types/api";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    bookingsApi: {
      ...actual.bookingsApi,
      list: vi.fn(),
      cancel: vi.fn(),
    },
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
    ticket_price: "50.00",
    seats_available: 18,
    created_at: "2026-10-01T10:00:00Z",
    updated_at: "2026-10-01T10:00:00Z",
  },
];

const SAMPLE_BOOKINGS: Booking[] = [
  {
    id: "bk-1",
    user_id: "u-1",
    event_id: "ev-1",
    tickets: 2,
    total_price: "100.00",
    status: "confirmed",
    booked_at: "2026-10-05T12:00:00Z",
  },
];

function renderMyBookings() {
  return render(
    <MemoryRouter>
      <MyBookingsPage />
    </MemoryRouter>
  );
}

describe("MyBookingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders user bookings and cancels a confirmed booking inline", async () => {
    vi.mocked(apiModule.bookingsApi.list).mockResolvedValueOnce(
      SAMPLE_BOOKINGS
    );
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    vi.mocked(apiModule.bookingsApi.cancel).mockResolvedValueOnce({
      ...SAMPLE_BOOKINGS[0],
      status: "cancelled",
    });

    renderMyBookings();

    expect(
      await screen.findByText("Midnight Synthwave Live")
    ).toBeInTheDocument();
    expect(screen.getByText("confirmed")).toBeInTheDocument();
    expect(screen.getAllByText("₹100").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId("summary-total-bookings")).toHaveTextContent("1");
    expect(screen.getByTestId("summary-active-tickets")).toHaveTextContent("2");
    expect(screen.getByTestId("summary-total-spent")).toHaveTextContent("₹100");

    fireEvent.click(screen.getByRole("button", { name: /cancel booking/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm cancel/i }));

    await waitFor(() => {
      expect(apiModule.bookingsApi.cancel).toHaveBeenCalledWith("bk-1");
      expect(screen.getByText("cancelled")).toBeInTheDocument();
    });

    expect(
      screen.queryByRole("button", { name: /cancel booking/i })
    ).not.toBeInTheDocument();
  });

  it("handles 409 Conflict gracefully when cancelling an already-cancelled booking", async () => {
    vi.mocked(apiModule.bookingsApi.list).mockResolvedValueOnce(
      SAMPLE_BOOKINGS
    );
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce(SAMPLE_EVENTS);
    vi.mocked(apiModule.bookingsApi.cancel).mockRejectedValueOnce(
      new apiModule.ApiError(409, "Booking is already cancelled")
    );

    renderMyBookings();

    await screen.findByText("Midnight Synthwave Live");

    fireEvent.click(screen.getByRole("button", { name: /cancel booking/i }));
    fireEvent.click(screen.getByRole("button", { name: /confirm cancel/i }));

    const alert = await screen.findByRole("alert");
    expect(
      alert
    ).toHaveTextContent(
      /cancellation conflict: booking is already cancelled/i
    );
    expect(screen.getByText("cancelled")).toBeInTheDocument();
  });

  it("displays enriched event metadata, thumbnail, ticket reference, and View Event link", async () => {
    vi.mocked(apiModule.bookingsApi.list).mockResolvedValueOnce([
      {
        id: "bk-99887766",
        user_id: "u-1",
        event_id: "ev-9",
        tickets: 3,
        total_price: "225.00",
        status: "confirmed",
        booked_at: "2026-10-05T12:00:00Z",
        event_title: "Dune Part Three IMAX",
        event_venue: "AMC Lincoln Square",
        event_date: "2026-12-18T19:30:00Z",
        event_thumbnail_url: "https://images.example.com/dune.jpg",
      },
    ]);
    vi.mocked(apiModule.eventsApi.list).mockResolvedValueOnce([]);

    renderMyBookings();

    expect(
      await screen.findByText("Dune Part Three IMAX")
    ).toBeInTheDocument();
    expect(screen.getByText(/AMC Lincoln Square/i)).toBeInTheDocument();
    expect(screen.getByText("SP-BK-9")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Dune Part Three IMAX" })
    ).toHaveAttribute("src", "https://images.example.com/dune.jpg");
    expect(
      screen.getByRole("link", { name: /view event/i })
    ).toHaveAttribute("href", "/events/ev-9");
  });

  it("filters bookings by Confirmed and Cancelled status tabs", async () => {
    vi.mocked(apiModule.bookingsApi.list)
      .mockResolvedValueOnce(SAMPLE_BOOKINGS)
      .mockResolvedValueOnce(SAMPLE_BOOKINGS)
      .mockResolvedValueOnce([]);
    vi.mocked(apiModule.eventsApi.list).mockResolvedValue(SAMPLE_EVENTS);

    renderMyBookings();
    await screen.findByText("Midnight Synthwave Live");
    expect(apiModule.bookingsApi.list).toHaveBeenCalledWith(undefined);

    fireEvent.click(screen.getByRole("tab", { name: "Confirmed" }));
    await waitFor(() => {
      expect(apiModule.bookingsApi.list).toHaveBeenCalledWith("confirmed");
    });

    fireEvent.click(screen.getByRole("tab", { name: "Cancelled" }));
    await waitFor(() => {
      expect(apiModule.bookingsApi.list).toHaveBeenCalledWith("cancelled");
    });
    expect(await screen.findByText("No cancelled bookings")).toBeInTheDocument();
  });
});
