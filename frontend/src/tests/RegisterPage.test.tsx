import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { RegisterPage } from "../pages/RegisterPage";

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<div>Discover Home</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("RegisterPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows inline validation errors for missing name, invalid email, and short password", async () => {
    renderRegister();

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "not-an-email" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "short" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText("Full name is required.")
    ).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(
      screen.getByText("Password must be at least 8 characters.")
    ).toBeInTheDocument();
  });

  it("displays 409 conflict error banner when email is already registered", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse(409, { detail: "Email already registered" })
    );

    renderRegister();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Aarav Mehta" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Email already registered");
  });

  it("registers, auto-logs in, and redirects to home on success", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        mockJsonResponse(201, {
          id: "u-new",
          email: "aarav@example.com",
          full_name: "Aarav Mehta",
          role: "user",
          created_at: "2026-01-01T00:00:00Z",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          access_token: "new-jwt",
          token_type: "bearer",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          id: "u-new",
          email: "aarav@example.com",
          full_name: "Aarav Mehta",
          role: "user",
          created_at: "2026-01-01T00:00:00Z",
        })
      );

    renderRegister();

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Aarav Mehta" },
    });
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText("Discover Home")).toBeInTheDocument();
    });
  });
});
