import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { TOKEN_STORAGE_KEY } from "../lib/api";

function AuthConsumer() {
  const { user, token, isLoading, isAdmin, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="token">{token ?? "none"}</span>
      <span data-testid="user">{user ? user.email : "anonymous"}</span>
      <span data-testid="admin">{String(isAdmin)}</span>
      <button
        type="button"
        onClick={() => void login("admin@example.com", "password123")}
      >
        DoLogin
      </button>
      <button type="button" onClick={logout}>
        DoLogout
      </button>
    </div>
  );
}

function mockJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("AuthContext", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hydrates user via GET /api/auth/me when token exists in localStorage", async () => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, "valid-jwt");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse(200, {
        id: "user-1",
        email: "user@example.com",
        full_name: "Test User",
        role: "user",
        created_at: "2026-01-01T00:00:00Z",
      })
    );

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("user")).toHaveTextContent("user@example.com");
    expect(screen.getByTestId("token")).toHaveTextContent("valid-jwt");
    expect(screen.getByTestId("admin")).toHaveTextContent("false");
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining("/api/auth/me"),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer valid-jwt",
        }),
      })
    );
  });

  it("clears invalid token when GET /api/auth/me returns 401", async () => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, "expired-jwt");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      mockJsonResponse(401, { detail: "Could not validate credentials" })
    );

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("user")).toHaveTextContent("anonymous");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });

  it("logs in, stores token, sets isAdmin, and logs out cleanly", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          access_token: "admin-jwt",
          token_type: "bearer",
        })
      )
      .mockResolvedValueOnce(
        mockJsonResponse(200, {
          id: "admin-1",
          email: "admin@example.com",
          full_name: "Admin User",
          role: "admin",
          created_at: "2026-01-01T00:00:00Z",
        })
      );

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await act(async () => {
      screen.getByRole("button", { name: "DoLogin" }).click();
    });

    await waitFor(() => {
      expect(screen.getByTestId("user")).toHaveTextContent("admin@example.com");
    });

    expect(screen.getByTestId("admin")).toHaveTextContent("true");
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBe("admin-jwt");

    act(() => {
      screen.getByRole("button", { name: "DoLogout" }).click();
    });

    expect(screen.getByTestId("user")).toHaveTextContent("anonymous");
    expect(screen.getByTestId("token")).toHaveTextContent("none");
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
  });
});
