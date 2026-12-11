import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App", () => {
  it("renders the Event Ticket Booking System heading", () => {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /event ticket booking system/i })
    ).toBeInTheDocument();
  });
});
