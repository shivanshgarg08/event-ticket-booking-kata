import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { AuthProvider } from "../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../lib/api";

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderProtected(initialEntry: string, requireAdmin = false) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<div>Home Page</div>} />
          <Route path="/login" element={<div>Login Page</div>} />
          <Route
            path="/protected"
            element={
              <ProtectedRoute requireAdmin={requireAdmin}>
                <div>Secret Content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated users to /login", async () => {
    renderProtected("/protected");

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("redirects non-admin users to / when requireAdmin is true", async () => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, "user-jwt");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse(200, {
        id: "u1",
        email: "user@example.com",
        full_name: "Regular User",
        role: "user",
        created_at: "2026-01-01T00:00:00Z",
      })
    );

    renderProtected("/protected", true);

    await waitFor(() => {
      expect(screen.getByText("Home Page")).toBeInTheDocument();
    });
  });

  it("renders protected content for authorized admin users", async () => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, "admin-jwt");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse(200, {
        id: "a1",
        email: "admin@example.com",
        full_name: "Admin User",
        role: "admin",
        created_at: "2026-01-01T00:00:00Z",
      })
    );

    renderProtected("/protected", true);

    await waitFor(() => {
      expect(screen.getByText("Secret Content")).toBeInTheDocument();
    });
  });
});
