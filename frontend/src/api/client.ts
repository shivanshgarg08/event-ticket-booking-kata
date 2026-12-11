const DEFAULT_API_BASE_URL = "http://localhost:8000";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

export interface ApiErrorDetail {
  loc?: Array<string | number>;
  msg: string;
  type?: string;
}

/** Structured error thrown when an API request returns a non-2xx response. */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: ApiErrorDetail[] | unknown;

  constructor(
    status: number,
    message: string,
    details?: ApiErrorDetail[] | unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export interface ApiRequestOptions
  extends Omit<RequestInit, "body" | "headers"> {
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
    if (typeof detail === "string") {
      return { message: detail };
    }
    if (Array.isArray(detail)) {
      const firstMsg = detail[0]?.msg;
      return {
        message: typeof firstMsg === "string" ? firstMsg : `Request failed (${status})`,
        details: detail,
      };
    }
    return { message: `Request failed (${status})`, details: detail };
  }
  return { message: `Request failed with status ${status}` };
}

/** Centralized fetch wrapper with Bearer JWT support and structured error parsing. */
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

  if (token) {
    requestHeaders.Authorization = `Bearer ${token}`;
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
