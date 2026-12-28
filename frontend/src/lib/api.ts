import type { ApiMeta, Report, ReportStats, TankerPublic, TankerQueue } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Turn a stored photo URL (relative for local dev, absolute for Supabase) into a full URL. */
export function assetUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function detailToMessage(detail: unknown): string | null {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "msg" in item) {
          const record = item as { msg?: string; loc?: unknown[] };
          const field = Array.isArray(record.loc)
            ? record.loc.filter((part) => part !== "body" && part !== "query" && part !== "path").join(".")
            : "";
          const msg = String(record.msg ?? "Invalid value").replace(/^Value error,\s*/i, "");
          return field ? `${field}: ${msg}` : msg;
        }
        return null;
      })
      .filter(Boolean);
    return parts.length ? parts.join(" • ") : null;
  }
  return null;
}

async function parseError(response: Response): Promise<string> {
  try {
    const data = await response.json();
    const message = detailToMessage(data?.detail) ?? data?.message;
    if (message) return String(message);
  } catch {
    /* ignore non-JSON error bodies */
  }
  if (response.status === 413) return "That file is too large. Please choose a photo under 6 MB.";
  if (response.status >= 500) return "The Paani Alert server had a problem. Please try again.";
  return `Request failed (${response.status}). Please try again.`;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError("Can't reach the Paani Alert server. Check your connection and try again.", 0);
  }
  if (!response.ok) {
    throw new ApiError(await parseError(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/* ------------------------------ Public API ------------------------------ */

export const getReports = (signal?: AbortSignal) => apiFetch<Report[]>("/api/reports", { signal });

export const getReport = (id: number, signal?: AbortSignal) => apiFetch<Report>(`/api/reports/${id}`, { signal });

export const getReportStats = (signal?: AbortSignal) => apiFetch<ReportStats>("/api/reports/stats", { signal });

export const getMeta = (signal?: AbortSignal) => apiFetch<ApiMeta>("/api/meta", { signal });

export function createReport(form: FormData) {
  return apiFetch<Report>("/api/reports", { method: "POST", body: form });
}

export function createTankerRequest(payload: {
  name: string;
  phone: string;
  address: string;
  notes?: string | null;
  lat?: number | null;
  lng?: number | null;
}) {
  return apiFetch<TankerPublic>("/api/tankers", { method: "POST", body: JSON.stringify(payload) });
}

export const getTanker = (id: number, signal?: AbortSignal) =>
  apiFetch<TankerPublic>(`/api/tankers/${id}`, { signal });

/* ------------------------------- Admin API ------------------------------ */

export const adminHeaders = (passcode: string) => ({ "X-Admin-Passcode": passcode });

export const adminLogin = (passcode: string) =>
  apiFetch<{ ok: boolean }>("/api/admin/login", { method: "POST", body: JSON.stringify({ passcode }) });

export const adminListTankers = (passcode: string, signal?: AbortSignal) =>
  apiFetch<TankerQueue[]>("/api/admin/tankers", { headers: adminHeaders(passcode), signal });

export const adminChangeReportStatus = (passcode: string, id: number, status: string, note?: string) =>
  apiFetch<Report>(`/api/admin/reports/${id}/status`, {
    method: "PATCH",
    headers: adminHeaders(passcode),
    body: JSON.stringify({ status, note: note?.trim() || null }),
  });

export const adminAdvanceTanker = (passcode: string, id: number, status: "dispatched" | "delivered" | "cancelled") =>
  apiFetch<TankerQueue>(`/api/admin/tankers/${id}/status`, {
    method: "PATCH",
    headers: adminHeaders(passcode),
    body: JSON.stringify({ status }),
  });
