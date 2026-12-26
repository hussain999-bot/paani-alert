import type { ReportStatus, ReportType, TankerStatus } from "./types";

export const REPORT_TYPES: { value: ReportType; label: string; blurb: string }[] = [
  { value: "leak", label: "Water leak", blurb: "Broken pipe, leaking valve or main" },
  { value: "flooding", label: "Flooded street", blurb: "Rain water or standing water on the road" },
  { value: "no_water", label: "No water supply", blurb: "Area or building without water" },
  { value: "overflow", label: "Overflowing water", blurb: "Tank, manhole or sewer overflowing" },
];

export const TYPE_LABEL: Record<ReportType, string> = {
  leak: "Water leak",
  flooding: "Flooded street",
  no_water: "No water supply",
  overflow: "Overflowing water",
};

export const STATUS_LABEL: Record<ReportStatus, string> = {
  new: "New",
  in_progress: "In progress",
  fixed: "Fixed",
};

export const STATUS_STYLE: Record<ReportStatus, string> = {
  new: "bg-[#fde9e5] text-[#b93a27]",
  in_progress: "bg-[#fdf1dc] text-[#9a6305]",
  fixed: "bg-[#e2f5ec] text-[#0f7a50]",
};

export const STATUS_COLOR: Record<ReportStatus, string> = {
  new: "#e8503a",
  in_progress: "#e69a1a",
  fixed: "#16a36a",
};

export const TANKER_STATUS_LABEL: Record<TankerStatus, string> = {
  queued: "In queue",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const TANKER_STATUS_STYLE: Record<TankerStatus, string> = {
  queued: "bg-[#e4f4f5] text-[#0a625d]",
  dispatched: "bg-[#fdf1dc] text-[#9a6305]",
  delivered: "bg-[#e2f5ec] text-[#0f7a50]",
  cancelled: "bg-[#eef2f2] text-[#58757c]",
};

export function urgencyTone(score: number | null | undefined): {
  className: string;
  bar: string;
  text: string;
} {
  if (score == null) return { className: "bg-[#eef3f3] text-[#58757c]", bar: "bg-line", text: "Pending" };
  if (score >= 5) return { className: "bg-[#fde3de] text-[#a52f1d]", bar: "bg-coral", text: "Critical" };
  if (score >= 3) return { className: "bg-[#fdf1dc] text-[#8f5a04]", bar: "bg-amber", text: score === 4 ? "High" : "Notable" };
  if (score === 2) return { className: "bg-[#e4f4f5] text-[#0a625d]", bar: "bg-aqua", text: "Low" };
  return { className: "bg-[#e2f5ec] text-[#0f7a50]", bar: "bg-leaf", text: "Minor" };
}

export function urgencyLabel(score: number | null | undefined, fallback?: string | null): string {
  if (fallback) return fallback;
  if (score == null) return "Pending";
  if (score >= 5) return "Critical";
  if (score >= 3) return "High";
  if (score === 2) return "Medium";
  return "Low";
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatMinutes(minutes: number | null | undefined): string {
  if (minutes == null) return "—";
  if (minutes < 60) return `~${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `~${hours}h ${rest}m` : `~${hours}h`;
}
