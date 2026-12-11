import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { EventCard } from "../components/EventCard";
import type { Event } from "../types/api";

const BASE_EVENT: Event = {
  id: "ev-1",
  event_code: "MUS-101",
  name: "Midnight Synthwave Live",
  venue: "Warehouse 9",
  category: "Music",
  date_time: "2026-11-20T20:00:00Z",
  ticket_price: "50.00",
  seats_available: 18,
  thumbnail_url: "https://images.example.com/synthwave.jpg",
  video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  media_type: "event",
  created_at: "2026-10-01T10:00:00Z",
  updated_at: "2026-10-01T10:00:00Z",
};

function renderEventCard(event: Event) {
  return render(
    <MemoryRouter>
      <EventCard event={event} />
    </MemoryRouter>
  );
}

describe("EventCard", () => {
  it("renders poster thumbnail and trailer badge when media URLs are present", () => {
    renderEventCard(BASE_EVENT);

    const img = screen.getByRole("img", { name: "Midnight Synthwave Live" });
    expect(img).toHaveAttribute(
      "src",
      "https://images.example.com/synthwave.jpg"
    );
    expect(screen.getByText("Trailer")).toBeInTheDocument();
  });

  it("falls back to category gradient when thumbnail_url is null or fails to load", () => {
    const { rerender } = renderEventCard({
      ...BASE_EVENT,
      thumbnail_url: null,
      video_url: null,
    });

    expect(
      screen.queryByRole("img", { name: "Midnight Synthwave Live" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Trailer")).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EventCard event={BASE_EVENT} />
      </MemoryRouter>
    );

    const img = screen.getByRole("img", { name: "Midnight Synthwave Live" });
    fireEvent.error(img);

    expect(
      screen.queryByRole("img", { name: "Midnight Synthwave Live" })
    ).not.toBeInTheDocument();
  });

  it("applies aspect-[2/3] for movie variant and aspect-[16/10] for event variant", () => {
    const { container, rerender } = render(
      <MemoryRouter>
        <EventCard event={BASE_EVENT} variant="movie" />
      </MemoryRouter>
    );
    expect(container.querySelector(".aspect-\\[2\\/3\\]")).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EventCard event={BASE_EVENT} variant="event" />
      </MemoryRouter>
    );
    expect(container.querySelector(".aspect-\\[16\\/10\\]")).toBeInTheDocument();
  });

  it("overrides movie media_type and category when variant='event' is passed", () => {
    const movieEvent: Event = {
      ...BASE_EVENT,
      id: "mov-override",
      category: "Movies",
      media_type: "movie",
    };

    const { container } = render(
      <MemoryRouter>
        <EventCard event={movieEvent} variant="event" />
      </MemoryRouter>
    );

    expect(container.querySelector(".aspect-\\[16\\/10\\]")).toBeInTheDocument();
    expect(container.querySelector(".aspect-\\[2\\/3\\]")).not.toBeInTheDocument();
  });
});
