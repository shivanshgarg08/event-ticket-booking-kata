export type UserRole = "user" | "admin";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole | string;
  created_at: string;
}

export interface RegisterRequest {
  email: string;
  full_name: string;
  password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export type MediaType = "event" | "movie";
export type BookingMode = "internal" | "external";
export type EventSortBy =
  | "date_asc"
  | "date_desc"
  | "price_asc"
  | "price_desc"
  | "newest";

export interface CityCountResponse {
  city: string;
  count: number;
}

export interface Event {
  id: string;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: string;
  seats_available: number;
  thumbnail_url?: string | null;
  video_url?: string | null;
  media_type?: MediaType;
  city?: string;
  is_featured?: boolean;
  external_source?: string;
  booking_mode?: BookingMode;
  external_ticket_url?: string | null;
  organizer_name?: string | null;
  last_synced_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventFilters {
  search?: string;
  category?: string;
  date_from?: string;
  date_to?: string;
  min_price?: number | string;
  max_price?: number | string;
  city?: string;
  media_type?: MediaType;
  featured?: boolean;
  booking_mode?: BookingMode;
  sort_by?: EventSortBy;
  limit?: number;
  offset?: number;
}

export interface EventCreateRequest {
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number | string;
  seats_available: number;
  thumbnail_url?: string | null;
  video_url?: string | null;
  media_type?: MediaType;
  city?: string;
  is_featured?: boolean;
  booking_mode?: BookingMode;
  external_ticket_url?: string | null;
  organizer_name?: string | null;
}

export type EventUpdateRequest = Partial<EventCreateRequest>;

export type BookingStatus = "confirmed" | "cancelled";

export interface Booking {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  total_price: string;
  status: BookingStatus | string;
  booked_at: string;
  event_title?: string;
  event_venue?: string;
  event_date?: string;
  event_thumbnail_url?: string | null;
}

export interface AdminEventBooking extends Booking {
  user_email: string;
  user_full_name: string;
  num_seats?: number;
}

export interface SyncSummaryResponse {
  source: string;
  created: number;
  updated: number;
  skipped: number;
  total_processed: number;
}

export interface ApiValidationErrorItem {
  loc?: Array<string | number>;
  msg: string;
  type?: string;
}

export interface ApiErrorResponse {
  detail: string | ApiValidationErrorItem[];
}
