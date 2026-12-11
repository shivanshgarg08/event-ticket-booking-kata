import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as authContextModule from "../context/AuthContext";
import * as apiModule from "../lib/api";
import { EventDetailPage } from "../pages/EventDetailPage";
import type { Event, User } from "../types/api";

vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api")>();
  return {
    ...actual,
    eventsApi: {
      ...actual.eventsApi,
      get: vi.fn(),
      getRelated: vi.fn().mockResolvedValue([]),
      book: vi.fn(),
    },
  };
});

const SAMPLE_EVENT: Event = {
  id: "ev-1",
  event_code: "MUS-101",
  name: "Midnight Synthwave Live",
  venue: "Warehouse 9",
  category: "Music",
  date_time: "2026-11-20T20:00:00Z",
  ticket_price: "50.00",
  seats_available: 4,
  created_at: "2026-10-01T10:00:00Z",
  updated_at: "2026-10-01T10:00:00Z",
};

const SAMPLE_USER: User = {
  id: "u-1",
  email: "fan@example.com",
  full_name: "Fan User",
  role: "user",
  created_at: "2026-10-01T00:00:00Z",
};

function renderEventDetail(user: User | null = SAMPLE_USER) {
  vi.spyOn(authContextModule, "useAuth").mockReturnValue({
    user,
    token: user ? "jwt-token" : null,
    isLoading: false,
    isAdmin: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  });

  return render(
    <MemoryRouter initialEntries={["/events/ev-1"]}>
      <Routes>
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/bookings" element={<div>My Bookings Page</div>} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("EventDetailPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("updates seat stepper within bounds and calculates live total", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce(SAMPLE_EVENT);

    renderEventDetail();

    expect(
      await screen.findByRole("heading", { name: "Midnight Synthwave Live" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("seat-count")).toHaveTextContent("1");
    expect(screen.getByTestId("booking-total")).toHaveTextContent("₹50");

    const plusBtn = screen.getByRole("button", { name: /increase seats/i });
    const minusBtn = screen.getByRole("button", { name: /decrease seats/i });

    expect(minusBtn).toBeDisabled();

    fireEvent.click(plusBtn);
    fireEvent.click(plusBtn);
    expect(screen.getByTestId("seat-count")).toHaveTextContent("3");
    expect(screen.getByTestId("booking-total")).toHaveTextContent("₹150");

    fireEvent.click(plusBtn);
    expect(screen.getByTestId("seat-count")).toHaveTextContent("4");
    expect(plusBtn).toBeDisabled();
  });

  it("prompts unauthenticated users to log in", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce(SAMPLE_EVENT);

    renderEventDetail(null);

    await screen.findByRole("heading", { name: "Midnight Synthwave Live" });
    expect(
      screen.getByRole("link", { name: /log in to book tickets/i })
    ).toHaveAttribute("href", "/login");
  });

  it("updates seats_available immediately and shows confirmation on 201", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce(SAMPLE_EVENT);
    vi.mocked(apiModule.eventsApi.book).mockResolvedValueOnce({
      id: "bk-1",
      user_id: "u-1",
      event_id: "ev-1",
      tickets: 2,
      total_price: "100.00",
      status: "confirmed",
      booked_at: "2026-10-05T12:00:00Z",
    });

    renderEventDetail();
    await screen.findByRole("heading", { name: "Midnight Synthwave Live" });

    fireEvent.click(screen.getByRole("button", { name: /increase seats/i }));
    fireEvent.click(screen.getByRole("button", { name: /book 2 tickets/i }));

    expect(await screen.findByText("Booking Confirmed!")).toBeInTheDocument();
    expect(screen.getByTestId("seats-available")).toHaveTextContent("2");
    expect(
      screen.getByRole("link", { name: /view my bookings/i })
    ).toHaveAttribute("href", "/bookings");
  });

  it("shows conflict alert and re-fetches event availability on 409 Conflict", async () => {
    vi.mocked(apiModule.eventsApi.get)
      .mockResolvedValueOnce(SAMPLE_EVENT)
      .mockResolvedValueOnce({ ...SAMPLE_EVENT, seats_available: 1 });
    vi.mocked(apiModule.eventsApi.book).mockRejectedValueOnce(
      new apiModule.ApiError(409, "Only 1 seat remaining")
    );

    renderEventDetail();
    await screen.findByRole("heading", { name: "Midnight Synthwave Live" });

    fireEvent.click(screen.getByRole("button", { name: /increase seats/i }));
    fireEvent.click(screen.getByRole("button", { name: /book 2 tickets/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/seat conflict: only 1 seat remaining/i);

    await waitFor(() => {
      expect(apiModule.eventsApi.get).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("seats-available")).toHaveTextContent("1");
    });
  });

  it("renders hero thumbnail and opens VideoPreviewModal when Watch Trailer / Preview is clicked", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce({
      ...SAMPLE_EVENT,
      thumbnail_url: "https://images.example.com/hero.jpg",
      video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      media_type: "movie",
    });

    renderEventDetail();

    expect(
      await screen.findByRole("heading", { name: "Midnight Synthwave Live" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Midnight Synthwave Live" })
    ).toHaveAttribute("src", "https://images.example.com/hero.jpg");

    const trailerBtn = screen.getByRole("button", {
      name: /watch trailer \/ preview/i,
    });
    fireEvent.click(trailerBtn);

    const dialog = screen.getByRole("dialog");
    const iframe = dialog.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toContain(
      "https://www.youtube.com/embed/dQw4w9WgXcQ"
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders external ticket handoff, Google Maps link, organizer, and related events for external listings", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce({
      ...SAMPLE_EVENT,
      city: "Bengaluru",
      booking_mode: "external",
      external_ticket_url: "https://tickets.partner.example.com/show-1",
      organizer_name: "Sunburn Arena",
      last_synced_at: "2026-12-10T10:00:00Z",
    });
    vi.mocked(apiModule.eventsApi.getRelated).mockResolvedValueOnce([
      {
        ...SAMPLE_EVENT,
        id: "rel-1",
        event_code: "MUS-999",
        name: "Indie Acoustic Night",
        city: "Bengaluru",
      },
    ]);

    renderEventDetail();

    expect(
      await screen.findByRole("heading", { name: "Midnight Synthwave Live" })
    ).toBeInTheDocument();

    // Hides internal seat stepper and seat counts
    expect(screen.queryByTestId("seat-count")).not.toBeInTheDocument();
    expect(screen.queryByTestId("seats-available")).not.toBeInTheDocument();

    // External handoff card & provider link
    expect(screen.getByText("External Event Discovery")).toBeInTheDocument();
    const providerLink = screen.getByRole("link", {
      name: /get tickets on provider/i,
    });
    expect(providerLink).toHaveAttribute(
      "href",
      "https://tickets.partner.example.com/show-1"
    );
    expect(providerLink).toHaveAttribute("target", "_blank");
    expect(providerLink).toHaveAttribute("rel", "noopener noreferrer");

    // Organizer & Google Maps link
    expect(screen.getByText("Sunburn Arena")).toBeInTheDocument();
    const mapsLink = screen.getByRole("link", {
      name: /view on google maps/i,
    });
    expect(mapsLink).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=Warehouse%209%20Bengaluru"
    );

    // Related Events section
    expect(
      await screen.findByRole("heading", { name: "Related Events" })
    ).toBeInTheDocument();
    expect(screen.getByText("Indie Acoustic Night")).toBeInTheDocument();
  });

  it("renders related movie posters with aspect-[2/3] on a movie detail page", async () => {
    vi.mocked(apiModule.eventsApi.get).mockResolvedValueOnce({
      ...SAMPLE_EVENT,
      category: "Movies",
      media_type: "movie",
    });
    vi.mocked(apiModule.eventsApi.getRelated).mockResolvedValueOnce([
      {
        ...SAMPLE_EVENT,
        id: "rel-mov-1",
        event_code: "MOV-999",
        name: "Interstellar IMAX",
        category: "Movies",
        media_type: "movie",
      },
    ]);

    const { container } = renderEventDetail();

    expect(
      await screen.findByRole("heading", { name: "Related Events" })
    ).toBeInTheDocument();
    expect(screen.getByText("Interstellar IMAX")).toBeInTheDocument();
    expect(container.querySelector(".aspect-\\[2\\/3\\]")).toBeInTheDocument();
  });
});
