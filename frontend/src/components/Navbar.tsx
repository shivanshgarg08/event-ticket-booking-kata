import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getEventCities } from "../lib/api";

const CITY_OPTIONS = [
  { label: "All Cities", value: "" },
  { label: "Delhi NCR", value: "Delhi NCR" },
  { label: "Mumbai", value: "Mumbai" },
  { label: "Bengaluru", value: "Bengaluru" },
  { label: "Pune", value: "Pune" },
  { label: "Hyderabad", value: "Hyderabad" },
] as const;

const SEARCH_DEBOUNCE_MS = 300;

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return [
    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-surface-3 text-ink-primary"
      : "text-ink-secondary hover:bg-surface-2 hover:text-ink-primary",
  ].join(" ");
}

/** Responsive District + BookMyShow-inspired navigation bar. */
export function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get("q") ?? searchParams.get("search") ?? "";
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cityCounts, setCityCounts] = useState<Record<string, number>>({});
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedCity = searchParams.get("city") ?? "";

  useEffect(() => {
    let cancelled = false;
    void getEventCities()
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        const map: Record<string, number> = {};
        for (const row of rows) {
          if (row && typeof row.city === "string") {
            map[row.city] = row.count;
          }
        }
        setCityCounts(map);
      })
      .catch(() => {
        // City counts are optional; fall back to static city labels.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSearchQuery(urlSearch);
  }, [urlSearch]);

  const applySearchToUrl = useCallback(
    (rawValue: string) => {
      const trimmed = rawValue.trim();
      const nextParams = new URLSearchParams(
        location.pathname === "/" ? searchParams : undefined
      );
      if (trimmed) {
        nextParams.set("q", trimmed);
      } else {
        nextParams.delete("q");
      }
      nextParams.delete("search");
      if (selectedCity && location.pathname !== "/") {
        nextParams.set("city", selectedCity);
      }
      if (location.pathname === "/") {
        setSearchParams(nextParams, { replace: true });
      } else {
        const qs = nextParams.toString();
        navigate(qs ? `/?${qs}` : "/");
      }
    },
    [location.pathname, navigate, searchParams, selectedCity, setSearchParams]
  );

  useEffect(() => {
    const trimmedLocal = searchQuery.trim();
    const trimmedUrl = urlSearch.trim();
    if (trimmedLocal === trimmedUrl) {
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      applySearchToUrl(searchQuery);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [searchQuery, urlSearch, applySearchToUrl]);

  const formatCityLabel = (option: (typeof CITY_OPTIONS)[number]) => {
    if (!option.value) return option.label;
    const count = cityCounts[option.value];
    return typeof count === "number" ? `${option.label} (${count})` : option.label;
  };

  const handleCityChange = (city: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (city) {
      nextParams.set("city", city);
    } else {
      nextParams.delete("city");
    }
    setMobileMenuOpen(false);
    if (location.pathname === "/") {
      setSearchParams(nextParams);
    } else {
      const qs = nextParams.toString();
      navigate(qs ? `/?${qs}` : "/");
    }
  };

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setMobileMenuOpen(false);
    applySearchToUrl(searchQuery);
  };

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    navigate("/");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface-1/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ink-primary no-underline"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-xs font-extrabold tracking-tight text-white shadow-sm">
              SP
            </span>
            <span className="text-base font-bold tracking-wider uppercase">
              StagePass
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
            <NavLink to="/" end className={navLinkClass}>
              Discover
            </NavLink>
            {user && (
              <NavLink to="/bookings" className={navLinkClass}>
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-2 rounded-full border border-border-subtle bg-surface-2 px-3 py-1.5">
          <svg
            className="h-3.5 w-3.5 shrink-0 text-accent"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <select
            aria-label="Select city"
            value={selectedCity}
            onChange={(e) => handleCityChange(e.target.value)}
            className="bg-transparent text-xs font-medium text-ink-primary focus:outline-none cursor-pointer"
          >
            {CITY_OPTIONS.map((option) => (
              <option
                key={option.label}
                value={option.value}
                className="bg-surface-2 text-ink-primary"
              >
                {formatCityLabel(option)}
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="hidden sm:flex flex-1 max-w-sm items-center"
          role="search"
        >
          <div className="relative w-full">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search concerts, comedy, venues..."
              aria-label="Search events"
              className="w-full rounded-xl border border-border-subtle bg-surface-2 py-2 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </div>
        </form>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-full border border-border-subtle bg-surface-2 px-3 py-1.5">
                <span className="text-xs font-medium text-ink-primary">
                  {user.full_name}
                </span>
                {isAdmin && (
                  <span className="rounded-full bg-accent-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-xl border border-border-strong bg-surface-2 px-3.5 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-3"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface-2 hover:text-ink-primary"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Register
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
          className="inline-flex items-center justify-center rounded-lg border border-border-subtle bg-surface-2 p-2 text-ink-secondary hover:text-ink-primary md:hidden"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            {mobileMenuOpen ? (
              <path d="M18 6 6 18M6 6l12 12" />
            ) : (
              <path d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-border-subtle bg-surface-1 px-4 py-4 md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-3" role="search">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              aria-label="Search events mobile"
              className="w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none"
            />
          </form>

          <div className="mb-3">
            <label htmlFor="mobile-city-select" className="sr-only">
              Select city
            </label>
            <select
              id="mobile-city-select"
              aria-label="Select city mobile"
              value={selectedCity}
              onChange={(e) => handleCityChange(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm text-ink-primary focus:border-accent focus:outline-none"
            >
              {CITY_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {formatCityLabel(option)}
                </option>
              ))}
            </select>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            <NavLink
              to="/"
              end
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass}
            >
              Discover
            </NavLink>
            {user && (
              <NavLink
                to="/bookings"
                onClick={() => setMobileMenuOpen(false)}
                className={navLinkClass}
              >
                My Bookings
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className={navLinkClass}
              >
                Admin
              </NavLink>
            )}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-border-subtle pt-4">
            {user ? (
              <>
                <div className="flex items-center justify-between px-2 text-sm">
                  <span className="font-medium text-ink-primary">
                    {user.full_name}
                  </span>
                  {isAdmin && (
                    <span className="rounded-full bg-accent-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-accent">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary hover:bg-surface-3"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-center text-sm font-medium text-ink-primary"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl bg-accent px-4 py-2 text-center text-sm font-semibold text-white"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
