const CATEGORY_GRADIENTS: Record<string, string> = {
  music: "from-rose-950 via-fuchsia-950 to-surface-2",
  comedy: "from-amber-950 via-orange-950 to-surface-2",
  tech: "from-cyan-950 via-sky-950 to-surface-2",
  sports: "from-emerald-950 via-teal-950 to-surface-2",
  arts: "from-violet-950 via-purple-950 to-surface-2",
  festival: "from-pink-950 via-rose-950 to-surface-2",
};

const FALLBACK_GRADIENT = "from-zinc-900 via-slate-900 to-surface-2";

/** Return a deterministic Tailwind gradient class pair for an event category. */
export function getCategoryGradient(category: string): string {
  const normalized = category.trim().toLowerCase();
  return CATEGORY_GRADIENTS[normalized] ?? FALLBACK_GRADIENT;
}

/** Format an ISO timestamp into a short readable date (e.g. "Fri, 14 Nov 2026"). */
export function formatEventDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Format an ISO timestamp into a short readable time (e.g. "7:30 PM"). */
export function formatEventTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Format an ISO timestamp into a full date and time string. */
export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

/** Format a numeric or string price into USD currency with 2 decimal places. */
export function formatPrice(amount: string | number): string {
  const numeric = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);
}
