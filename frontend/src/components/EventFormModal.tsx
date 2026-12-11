import { useEffect, useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import type {
  BookingMode,
  Event,
  EventCreateRequest,
  MediaType,
} from "../types/api";

export interface EventFormModalProps {
  isOpen: boolean;
  /** Event being edited, or null when creating a new event. */
  event: Event | null;
  onClose: () => void;
  onSubmit: (payload: EventCreateRequest) => Promise<void>;
}

interface FormValues {
  event_code: string;
  name: string;
  category: string;
  venue: string;
  city: string;
  date_time: string;
  ticket_price: string;
  seats_available: string;
  media_type: MediaType;
  is_featured: boolean;
  booking_mode: BookingMode;
  external_ticket_url: string;
  organizer_name: string;
  thumbnail_url: string;
  video_url: string;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function toDateTimeLocalValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function getInitialValues(event: Event | null): FormValues {
  if (!event) {
    return {
      event_code: "",
      name: "",
      category: "",
      venue: "",
      city: "Delhi NCR",
      date_time: "",
      ticket_price: "",
      seats_available: "",
      media_type: "event",
      is_featured: false,
      booking_mode: "internal",
      external_ticket_url: "",
      organizer_name: "",
      thumbnail_url: "",
      video_url: "",
    };
  }
  return {
    event_code: event.event_code,
    name: event.name,
    category: event.category,
    venue: event.venue,
    city: event.city ?? "Delhi NCR",
    date_time: toDateTimeLocalValue(event.date_time),
    ticket_price: String(event.ticket_price),
    seats_available: String(event.seats_available),
    media_type: event.media_type ?? "event",
    is_featured: Boolean(event.is_featured),
    booking_mode: event.booking_mode ?? "internal",
    external_ticket_url: event.external_ticket_url ?? "",
    organizer_name: event.organizer_name ?? "",
    thumbnail_url: event.thumbnail_url ?? "",
    video_url: event.video_url ?? "",
  };
}

function validateForm(values: FormValues): FieldErrors {
  const errors: FieldErrors = {};

  const code = values.event_code.trim();
  if (!code) {
    errors.event_code = "Event code is required.";
  } else if (code.length > 100) {
    errors.event_code = "Event code must be 100 characters or fewer.";
  }

  const name = values.name.trim();
  if (!name) {
    errors.name = "Event name is required.";
  } else if (name.length > 255) {
    errors.name = "Event name must be 255 characters or fewer.";
  }

  const category = values.category.trim();
  if (!category) {
    errors.category = "Category is required.";
  } else if (category.length > 100) {
    errors.category = "Category must be 100 characters or fewer.";
  }

  const venue = values.venue.trim();
  if (!venue) {
    errors.venue = "Venue is required.";
  } else if (venue.length > 255) {
    errors.venue = "Venue must be 255 characters or fewer.";
  }

  const city = values.city.trim();
  if (!city) {
    errors.city = "City is required.";
  } else if (city.length > 100) {
    errors.city = "City must be 100 characters or fewer.";
  }

  if (!values.date_time.trim()) {
    errors.date_time = "Date and time are required.";
  } else {
    const parsedDate = new Date(values.date_time);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.date_time = "Please enter a valid date and time.";
    }
  }

  const rawPrice = values.ticket_price.trim();
  const parsedPrice = Number(rawPrice);
  if (rawPrice === "" || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
    errors.ticket_price = "Ticket price must be 0 or greater.";
  }

  const rawSeats = values.seats_available.trim();
  const parsedSeats = Number(rawSeats);
  if (
    rawSeats === "" ||
    !Number.isFinite(parsedSeats) ||
    !Number.isInteger(parsedSeats) ||
    parsedSeats < 0
  ) {
    errors.seats_available = "Seats available must be a whole number (0 or more).";
  }

  const trimmedThumb = values.thumbnail_url.trim();
  if (trimmedThumb && !isValidHttpUrl(trimmedThumb)) {
    errors.thumbnail_url = "Thumbnail URL must be a valid http:// or https:// URL.";
  }

  const trimmedVideo = values.video_url.trim();
  if (trimmedVideo && !isValidHttpUrl(trimmedVideo)) {
    errors.video_url = "Video URL must be a valid http:// or https:// URL.";
  }

  const trimmedExternalUrl = values.external_ticket_url.trim();
  if (trimmedExternalUrl && !isValidHttpUrl(trimmedExternalUrl)) {
    errors.external_ticket_url =
      "External Ticket URL must be a valid http:// or https:// URL.";
  }

  if (values.organizer_name.trim().length > 160) {
    errors.organizer_name = "Organizer name must be 160 characters or fewer.";
  }

  return errors;
}

/** Reusable modal for creating or editing an event in the Admin Dashboard. */
export function EventFormModal({
  isOpen,
  event,
  onClose,
  onSubmit,
}: EventFormModalProps) {
  const isEditing = event !== null;
  const [values, setValues] = useState<FormValues>(() => getInitialValues(event));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewError, setPreviewError] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setValues(getInitialValues(event));
      setFieldErrors({});
      setServerError(null);
      setIsSubmitting(false);
      setPreviewError(false);
    }
  }, [isOpen, event]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const updateField = <K extends keyof FormValues>(
    field: K,
    value: FormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (field === "thumbnail_url") {
      setPreviewError(false);
    }
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) {
      setServerError(null);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const errors = validateForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const payload: EventCreateRequest = {
      event_code: values.event_code.trim(),
      name: values.name.trim(),
      category: values.category.trim(),
      venue: values.venue.trim(),
      city: values.city.trim(),
      date_time: new Date(values.date_time).toISOString(),
      ticket_price: Number(values.ticket_price).toFixed(2),
      seats_available: Number(values.seats_available),
      media_type: values.media_type,
      is_featured: values.is_featured,
      booking_mode: values.booking_mode,
      external_ticket_url: values.external_ticket_url.trim() || null,
      organizer_name: values.organizer_name.trim() || null,
      thumbnail_url: values.thumbnail_url.trim() || null,
      video_url: values.video_url.trim() || null,
    };

    setIsSubmitting(true);
    setServerError(null);
    try {
      await onSubmit(payload);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else if (err instanceof Error) {
        setServerError(err.message);
      } else {
        setServerError("Unable to save event. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBaseClass =
    "w-full rounded-xl border border-border-subtle bg-surface-2 px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:outline-none";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-form-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border-subtle bg-surface-1 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-6 py-4">
          <div>
            <h2
              id="event-form-modal-title"
              className="text-lg font-semibold text-ink-primary"
            >
              {isEditing ? "Edit Event" : "Create Event"}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {isEditing
                ? "Update event details and seat inventory."
                : "Publish a new ticketed event to the catalog."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary disabled:opacity-50"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-3 text-sm text-status-danger"
            >
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-code"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Event Code
              </label>
              <input
                id="event-code"
                type="text"
                value={values.event_code}
                onChange={(e) => updateField("event_code", e.target.value)}
                placeholder="e.g. MUS-204"
                className={`${inputBaseClass} font-mono`}
              />
              {fieldErrors.event_code && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.event_code}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="event-category"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Category
              </label>
              <input
                id="event-category"
                type="text"
                value={values.category}
                onChange={(e) => updateField("category", e.target.value)}
                placeholder="e.g. Music, Comedy, Tech"
                className={inputBaseClass}
              />
              {fieldErrors.category && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.category}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="event-name"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
            >
              Event Name
            </label>
            <input
              id="event-name"
              type="text"
              value={values.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="e.g. Midnight Synthwave Live"
              className={inputBaseClass}
            />
            {fieldErrors.name && (
              <p className="mt-1 text-xs text-status-danger">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-venue"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Venue
              </label>
              <input
                id="event-venue"
                type="text"
                value={values.venue}
                onChange={(e) => updateField("venue", e.target.value)}
                placeholder="e.g. Jawaharlal Nehru Stadium"
                className={inputBaseClass}
              />
              {fieldErrors.venue && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.venue}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="event-city"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                City
              </label>
              <input
                id="event-city"
                type="text"
                value={values.city}
                onChange={(e) => updateField("city", e.target.value)}
                placeholder="e.g. Delhi NCR"
                className={inputBaseClass}
              />
              {fieldErrors.city && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.city}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="event-datetime"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Date &amp; Time
              </label>
              <input
                id="event-datetime"
                type="datetime-local"
                value={values.date_time}
                onChange={(e) => updateField("date_time", e.target.value)}
                className={inputBaseClass}
              />
              {fieldErrors.date_time && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.date_time}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="event-price"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Price (₹)
              </label>
              <input
                id="event-price"
                type="number"
                min="0"
                step="0.01"
                value={values.ticket_price}
                onChange={(e) => updateField("ticket_price", e.target.value)}
                placeholder="1499"
                className={`${inputBaseClass} tabular-nums-data`}
              />
              {fieldErrors.ticket_price && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.ticket_price}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="event-seats"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Seats Available
              </label>
              <input
                id="event-seats"
                type="number"
                min="0"
                step="1"
                value={values.seats_available}
                onChange={(e) => updateField("seats_available", e.target.value)}
                placeholder="150"
                className={`${inputBaseClass} tabular-nums-data`}
              />
              {fieldErrors.seats_available && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.seats_available}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="event-media-type"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Media Type
              </label>
              <select
                id="event-media-type"
                value={values.media_type}
                onChange={(e) =>
                  updateField("media_type", e.target.value as MediaType)
                }
                className={inputBaseClass}
              >
                <option value="event">Event</option>
                <option value="movie">Movie</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="event-thumbnail-url"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Thumbnail URL (Optional)
              </label>
              <input
                id="event-thumbnail-url"
                type="url"
                value={values.thumbnail_url}
                onChange={(e) => updateField("thumbnail_url", e.target.value)}
                placeholder="https://images.example.com/poster.jpg"
                className={inputBaseClass}
              />
              {fieldErrors.thumbnail_url && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.thumbnail_url}
                </p>
              )}
            </div>
          </div>

          {values.thumbnail_url.trim() && isValidHttpUrl(values.thumbnail_url.trim()) && (
            <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-2 p-2.5">
              <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-surface-3">
                {!previewError ? (
                  <img
                    src={values.thumbnail_url.trim()}
                    alt="Thumbnail preview"
                    onError={() => setPreviewError(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-ink-muted">
                    Unavailable
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-primary">
                  Thumbnail Preview
                </p>
                <p className="truncate text-[11px] text-ink-muted">
                  {previewError
                    ? "Could not load image preview from URL."
                    : "Poster image loaded."}
                </p>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="event-video-url"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
            >
              Video / Trailer URL (Optional)
            </label>
            <input
              id="event-video-url"
              type="url"
              value={values.video_url}
              onChange={(e) => updateField("video_url", e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... or .mp4"
              className={inputBaseClass}
            />
            {fieldErrors.video_url && (
              <p className="mt-1 text-xs text-status-danger">
                {fieldErrors.video_url}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-booking-mode"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Booking Mode
              </label>
              <select
                id="event-booking-mode"
                value={values.booking_mode}
                onChange={(e) =>
                  updateField("booking_mode", e.target.value as BookingMode)
                }
                className={inputBaseClass}
              >
                <option value="internal">Internal (StagePass)</option>
                <option value="external">External Listing</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="event-organizer-name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
              >
                Organizer Name (Optional)
              </label>
              <input
                id="event-organizer-name"
                type="text"
                value={values.organizer_name}
                onChange={(e) => updateField("organizer_name", e.target.value)}
                placeholder="e.g. StagePass Originals"
                className={inputBaseClass}
              />
              {fieldErrors.organizer_name && (
                <p className="mt-1 text-xs text-status-danger">
                  {fieldErrors.organizer_name}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="event-external-ticket-url"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
            >
              External Ticket URL (Optional)
            </label>
            <input
              id="event-external-ticket-url"
              type="url"
              value={values.external_ticket_url}
              onChange={(e) =>
                updateField("external_ticket_url", e.target.value)
              }
              placeholder="https://partner.example.com/tickets/..."
              className={inputBaseClass}
            />
            {fieldErrors.external_ticket_url && (
              <p className="mt-1 text-xs text-status-danger">
                {fieldErrors.external_ticket_url}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-2 px-3.5 py-2.5">
            <input
              id="event-featured"
              type="checkbox"
              checked={values.is_featured}
              onChange={(e) => updateField("is_featured", e.target.checked)}
              className="h-4 w-4 rounded border-border-strong bg-surface-1 text-accent focus:ring-accent"
            />
            <label
              htmlFor="event-featured"
              className="text-sm font-medium text-ink-primary cursor-pointer"
            >
              Featured in Carousel
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-border-strong bg-surface-2 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-3 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting
                ? isEditing
                  ? "Saving..."
                  : "Creating..."
                : isEditing
                  ? "Save Changes"
                  : "Create Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
