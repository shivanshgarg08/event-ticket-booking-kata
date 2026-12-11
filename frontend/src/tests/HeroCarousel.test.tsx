import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeroCarousel } from "../components/HeroCarousel";
import type { Event } from "../types/api";

const FEATURED_EVENTS: Event[] = [
  {
    id: "feat-1",
    event_code: "MOV-101",
    name: "Pushpa 2: The Rule",
    venue: "PVR Director's Cut, Ambience Mall",
    city: "Delhi NCR",
    category: "Action",
    date_time: "2026-12-18T19:00:00Z",
    ticket_price: "499.00",
    seats_available: 42,
    media_type: "movie",
    is_featured: true,
    thumbnail_url: "https://images.example.com/pushpa2.jpg",
    video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
  },
  {
    id: "feat-2",
    event_code: "MUS-202",
    name: "Seedhe Maut Live",
    venue: "JLN Stadium",
    city: "Delhi NCR",
    category: "Music",
    date_time: "2026-12-20T20:00:00Z",
    ticket_price: "1499.00",
    seats_available: 150,
    media_type: "event",
    is_featured: true,
    thumbnail_url: null,
    video_url: null,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
  },
];

describe("HeroCarousel", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders featured slide details, navigates with arrows & dots, and triggers Watch Trailer", () => {
    const onWatchTrailer = vi.fn();

    render(
      <MemoryRouter>
        <HeroCarousel
          events={FEATURED_EVENTS}
          onWatchTrailer={onWatchTrailer}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: "Pushpa 2: The Rule" })
    ).toBeInTheDocument();
    expect(screen.getByText("₹499")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book Now" })).toHaveAttribute(
      "href",
      "/events/feat-1"
    );

    fireEvent.click(screen.getByRole("button", { name: /watch trailer/i }));
    expect(onWatchTrailer).toHaveBeenCalledWith(FEATURED_EVENTS[0]);

    // Navigate forward with Next arrow
    fireEvent.click(screen.getByRole("button", { name: /next slide/i }));
    expect(
      screen.getByRole("heading", { name: "Seedhe Maut Live" })
    ).toBeInTheDocument();
    expect(screen.getByText("₹1,499")).toBeInTheDocument();

    // Navigate back using pagination dot
    fireEvent.click(
      screen.getByRole("tab", { name: /go to slide 1/i })
    );
    expect(
      screen.getByRole("heading", { name: "Pushpa 2: The Rule" })
    ).toBeInTheDocument();

    // Navigate with Previous arrow (wraps to last)
    fireEvent.click(screen.getByRole("button", { name: /previous slide/i }));
    expect(
      screen.getByRole("heading", { name: "Seedhe Maut Live" })
    ).toBeInTheDocument();
  });

  it("auto-advances after 6000ms and pauses on mouseEnter", () => {
    vi.useFakeTimers();

    render(
      <MemoryRouter>
        <HeroCarousel events={FEATURED_EVENTS} />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("heading", { name: "Pushpa 2: The Rule" })
    ).toBeInTheDocument();

    // Hover pauses auto-advance
    const carousel = screen.getByRole("region", { name: "Featured events" });
    fireEvent.mouseEnter(carousel);
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(
      screen.getByRole("heading", { name: "Pushpa 2: The Rule" })
    ).toBeInTheDocument();

    // Unhover resumes auto-advance
    fireEvent.mouseLeave(carousel);
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(
      screen.getByRole("heading", { name: "Seedhe Maut Live" })
    ).toBeInTheDocument();
  });

  it("supports Left/Right arrow keyboard navigation", () => {
    render(
      <MemoryRouter>
        <HeroCarousel events={FEATURED_EVENTS} />
      </MemoryRouter>
    );

    const carousel = screen.getByRole("region", { name: "Featured events" });
    fireEvent.keyDown(carousel, { key: "ArrowRight" });
    expect(
      screen.getByRole("heading", { name: "Seedhe Maut Live" })
    ).toBeInTheDocument();

    fireEvent.keyDown(carousel, { key: "ArrowLeft" });
    expect(
      screen.getByRole("heading", { name: "Pushpa 2: The Rule" })
    ).toBeInTheDocument();
  });
});
