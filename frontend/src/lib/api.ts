import type {
  AdminEventBooking,
  ApiValidationErrorItem,
  Booking,
  BookingStatus,
  CityCountResponse,
  Event,
  EventCreateRequest,
  EventFilters,
  EventUpdateRequest,
  LoginRequest,
  RegisterRequest,
  SyncSummaryResponse,
  TokenResponse,
  User,
} from "../types/api";

const DEFAULT_API_BASE_URL = "http://localhost:8000";

export const TOKEN_STORAGE_KEY = "etb_access_token";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

/** Read the persisted JWT access token from localStorage. */
export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Persist the JWT access token in localStorage. */
export function setStoredToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota / restricted environment errors.
  }
}

/** Remove the persisted JWT access token from localStorage. */
export function clearStoredToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/** Structured error thrown when an API request returns a non-2xx response. */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: ApiValidationErrorItem[] | unknown;

  constructor(
    status: number,
    message: string,
    details?: ApiValidationErrorItem[] | unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions
  extends Omit<RequestInit, "body" | "headers"> {
  /** Override token attached as Bearer header; pass null to omit auth header. */
  token?: string | null;
  body?: unknown;
  headers?: Record<string, string>;
}

function parseErrorMessage(
  status: number,
  payload: unknown
): { message: string; details?: unknown } {
  if (payload && typeof payload === "object" && "detail" in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim().length > 0) {
      return { message: detail };
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((item) => (item && typeof item.msg === "string" ? item.msg : null))
        .filter((msg): msg is string => Boolean(msg));
      return {
        message:
          messages.length > 0
            ? messages.join(", ")
            : `Request failed (${status})`,
        details: detail,
      };
    }
    return { message: `Request failed (${status})`, details: detail };
  }
  return { message: `Request failed with status ${status}` };
}

/** Centralized fetch wrapper with automatic Bearer JWT attachment and error parsing. */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { token, body, headers = {}, ...rest } = options;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  const requestHeaders: Record<string, string> = {
    Accept: "application/json",
    ...headers,
  };

  const authToken = token === undefined ? getStoredToken() : token;
  if (authToken) {
    requestHeaders.Authorization = `Bearer ${authToken}`;
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
    serializedBody = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    headers: requestHeaders,
    body: serializedBody,
  });

  if (!response.ok) {
    let payload: unknown = null;
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      payload = await response.json().catch(() => null);
    }
    const { message, details } = parseErrorMessage(response.status, payload);
    throw new ApiError(response.status, message, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export const apiClient = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, "method" | "body">) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">
  ) => apiRequest<T>(path, { ...options, method: "DELETE" }),
};

export const authApi = {
  register: (payload: RegisterRequest) =>
    apiClient.post<User>("/api/auth/register", payload, { token: null }),
  login: (payload: LoginRequest) =>
    apiClient.post<TokenResponse>("/api/auth/login", payload, { token: null }),
  me: (token?: string) =>
    apiClient.get<User>("/api/auth/me", token ? { token } : undefined),
};

function buildEventQueryString(filters?: EventFilters): string {
  if (!filters) return "";
  const params = new URLSearchParams();

  if (filters.search?.trim()) {
    params.set("search", filters.search.trim());
  }
  if (filters.category?.trim()) {
    params.set("category", filters.category.trim());
  }
  if (filters.date_from) {
    params.set("date_from", filters.date_from);
  }
  if (filters.date_to) {
    params.set("date_to", filters.date_to);
  }
  if (filters.min_price !== undefined && filters.min_price !== "") {
    params.set("min_price", String(filters.min_price));
  }
  if (filters.max_price !== undefined && filters.max_price !== "") {
    params.set("max_price", String(filters.max_price));
  }
  if (filters.city?.trim()) {
    params.set("city", filters.city.trim());
  }
  if (filters.media_type) {
    params.set("media_type", filters.media_type);
  }
  if (filters.featured !== undefined) {
    params.set("featured", String(filters.featured));
  }
  if (filters.booking_mode) {
    params.set("booking_mode", filters.booking_mode);
  }
  if (filters.sort_by) {
    params.set("sort_by", filters.sort_by);
  }
  if (filters.limit !== undefined) {
    params.set("limit", String(filters.limit));
  }
  if (filters.offset !== undefined) {
    params.set("offset", String(filters.offset));
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export const eventsApi = {
  list: (filters?: EventFilters) =>
    apiClient.get<Event[]>(`/api/events${buildEventQueryString(filters)}`, {
      token: null,
    }),
  getCities: () =>
    apiClient.get<CityCountResponse[]>("/api/events/cities", { token: null }),
  get: (eventId: string) =>
    apiClient.get<Event>(`/api/events/${eventId}`, { token: null }),
  getRelated: (eventId: string) =>
    apiClient.get<Event[]>(`/api/events/${eventId}/related`, { token: null }),
  create: (payload: EventCreateRequest) =>
    apiClient.post<Event>("/api/events", payload),
  update: (eventId: string, payload: EventUpdateRequest) =>
    apiClient.put<Event>(`/api/events/${eventId}`, payload),
  addSeats: (eventId: string, seats: number) =>
    apiClient.post<Event>(`/api/events/${eventId}/add-seats`, { seats }),
  delete: (eventId: string) =>
    apiClient.delete<void>(`/api/events/${eventId}`),
  book: (eventId: string, tickets: number) =>
    apiClient.post<Booking>(`/api/events/${eventId}/book`, { tickets }),
  getBookings: (eventId: string) =>
    apiClient.get<AdminEventBooking[]>(`/api/events/${eventId}/bookings`),
  getEventBookings: (eventId: string) =>
    apiClient.get<AdminEventBooking[]>(`/api/events/${eventId}/bookings`),
};

export const bookingsApi = {
  list: (status?: BookingStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiClient.get<Booking[]>(`/api/bookings${query}`);
  },
  getById: (bookingId: string) =>
    apiClient.get<Booking>(`/api/bookings/${bookingId}`),
  getBookingById: (bookingId: string) =>
    apiClient.get<Booking>(`/api/bookings/${bookingId}`),
  cancel: (bookingId: string) =>
    apiClient.post<Booking>(`/api/bookings/${bookingId}/cancel`),
};

export interface SyncMoviesParams {
  region?: string;
  city?: string;
  limit?: number;
}

export interface SyncEventsParams {
  city?: string;
  country_code?: string;
  limit?: number;
}

export interface SyncIndiaEventsParams {
  city?: string;
  limit?: number;
}

function buildSyncQuery(
  params?: Record<string, string | number | undefined>
): string {
  if (!params) return "";
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && String(value).trim() !== "") {
      searchParams.set(key, String(value).trim());
    }
  }
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

export const adminSyncApi = {
  syncLiveMovies: (params?: SyncMoviesParams) =>
    apiClient.post<SyncSummaryResponse>(
      `/api/admin/sync/movies${buildSyncQuery(
        params as Record<string, string | number | undefined> | undefined
      )}`
    ),
  syncLiveEvents: (params?: SyncEventsParams) =>
    apiClient.post<SyncSummaryResponse>(
      `/api/admin/sync/events${buildSyncQuery(
        params as Record<string, string | number | undefined> | undefined
      )}`
    ),
  syncIndiaEvents: (params?: SyncIndiaEventsParams) =>
    apiClient.post<SyncSummaryResponse>(
      `/api/admin/sync/india-events${buildSyncQuery(
        params as Record<string, string | number | undefined> | undefined
      )}`
    ),
};

export const getMyBookings = bookingsApi.list;
export const getBookingById = bookingsApi.getBookingById;
export const getEventBookings = eventsApi.getEventBookings;
export const getEventCities = eventsApi.getCities;
export const getRelatedEvents = eventsApi.getRelated;
export const syncLiveMovies = adminSyncApi.syncLiveMovies;
export const syncLiveEvents = adminSyncApi.syncLiveEvents;
export const syncIndiaEvents = adminSyncApi.syncIndiaEvents;
