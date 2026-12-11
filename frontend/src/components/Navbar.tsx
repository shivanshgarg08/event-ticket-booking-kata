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
    "rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200 active:scale-[0.97]",
    isActive
      ? "bg-surface-3 text-ink-primary"
      : "text-ink-secondary hover:bg-surface-2 hover:text-ink-primary",
  ].join(" ");
}

interface CityPickerProps {
  selectedCity: string;
  cityCounts: Record<string, number>;
  onSelectCity: (city: string) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}

function CityPicker({
  selectedCity,
  cityCounts,
  onSelectCity,
  ariaLabel,
  fullWidth = false,
}: CityPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const handleMouseEnter = () => {
    clearCloseTimer();
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      clearCloseTimer();
    };
  }, [clearCloseTimer]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const activeLabel =
    CITY_OPTIONS.find((opt) => opt.value === selectedCity)?.label ??
    "All Cities";

  return (
    <div
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative ${fullWidth ? "w-full" : ""}`}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          clearCloseTimer();
          setIsOpen((prev) => !prev);
        }}
        className={
          fullWidth
            ? "flex w-full items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-sm font-medium text-ink-primary transition-all duration-200 hover:border-white/20 hover:bg-surface-3 active:scale-[0.99] focus:outline-none"
            : "flex items-center gap-2 rounded-full border border-border-subtle bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-all duration-200 hover:border-white/20 hover:bg-surface-3 active:scale-[0.97] focus:outline-none"
        }
      >
        <span className="flex items-center gap-2 min-w-0">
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
          <span className="truncate">{activeLabel}</span>
        </span>
        <svg
          className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-200 ${
            isOpen ? "rotate-180 text-ink-primary" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      <div
        role="listbox"
        aria-label={`${ariaLabel} options`}
        aria-hidden={!isOpen}
        className={`absolute z-50 mt-2 origin-top rounded-2xl border border-white/10 bg-zinc-950/95 p-1.5 shadow-2xl backdrop-blur-xl transition-all duration-200 ease-out ${
          fullWidth ? "left-0 right-0" : "left-0 min-w-[220px]"
        } ${
          isOpen
            ? "visible translate-y-0 scale-100 opacity-100 pointer-events-auto"
            : "invisible -translate-y-1 scale-95 opacity-0 pointer-events-none"
        }`}
      >
        {CITY_OPTIONS.map((option) => {
          const isSelected = selectedCity === option.value;
          const count = option.value ? cityCounts[option.value] : undefined;
          return (
            <button
              key={option.label}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => {
                onSelectCity(option.value);
                setIsOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-white/10 focus:outline-none focus-visible:bg-white/10 ${
                isSelected ? "bg-white/10 text-white" : "text-zinc-300"
              }`}
            >
              <span className="truncate">{option.label}</span>
              <span className="flex shrink-0 items-center gap-2">
                {typeof count === "number" && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold tabular-nums-data text-zinc-300">
                    {count}
                  </span>
                )}
                {isSelected && (
                  <svg
                    className="h-3.5 w-3.5 text-rose-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    aria-hidden="true"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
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

        <div className="hidden md:flex items-center">
          <CityPicker
            selectedCity={selectedCity}
            cityCounts={cityCounts}
            onSelectCity={handleCityChange}
            ariaLabel="Select city"
          />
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
                className="rounded-xl border border-border-strong bg-surface-2 px-3.5 py-2 text-sm font-medium text-ink-primary transition-all duration-200 hover:border-white/25 hover:bg-surface-3 active:scale-[0.97]"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl px-3.5 py-2 text-sm font-medium text-ink-secondary transition-all duration-200 hover:bg-surface-2 hover:text-ink-primary active:scale-[0.97]"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition-all duration-200 hover:bg-accent-hover hover:shadow-[0_4px_16px_-4px_rgba(244,63,94,0.45)] active:scale-[0.97]"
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
            <CityPicker
              selectedCity={selectedCity}
              cityCounts={cityCounts}
              onSelectCity={handleCityChange}
              ariaLabel="Select city mobile"
              fullWidth
            />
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
