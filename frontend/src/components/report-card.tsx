"use client";

import { MapPin, Clock, Sparkles } from "lucide-react";
import { assetUrl } from "@/lib/api";
import { STATUS_COLOR, TYPE_LABEL, formatCoords, timeAgo } from "@/lib/format";
import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusPill, UrgencyBadge } from "./report-badges";

export function ReportCard({
  report,
  selected = false,
  onOpen,
}: {
  report: Report;
  selected?: boolean;
  onOpen: (report: Report) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(report)}
      aria-pressed={selected}
      className={cn(
        "group flex w-full gap-3.5 rounded-2xl border bg-white p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-24px_rgba(7,42,51,0.5)]",
        selected ? "border-brand bg-[#f4fbfa] shadow-[0_16px_32px_-24px_rgba(7,42,51,0.5)]" : "border-line",
      )}
    >
      <div className="relative size-[76px] shrink-0 overflow-hidden rounded-xl bg-[#dcebea]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetUrl(report.photo_url)}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <span
          className="absolute left-1.5 top-1.5 size-2.5 rounded-full border-2 border-white shadow-sm"
          style={{ backgroundColor: STATUS_COLOR[report.status] }}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-bold text-ink">{TYPE_LABEL[report.type]}</span>
          <StatusPill status={report.status} />
        </div>
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
          <MapPin className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{report.address || formatCoords(report.lat, report.lng)}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden="true" />
            {timeAgo(report.created_at)}
          </span>
          {report.urgency_score != null ? (
            <UrgencyBadge score={report.urgency_score} label={report.urgency_label} />
          ) : (
            <span className="chip bg-[#eef3f3] text-muted">
              <Sparkles className="size-3" aria-hidden="true" />
              Rating urgency…
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
