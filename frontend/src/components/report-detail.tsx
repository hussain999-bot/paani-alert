"use client";

import { Clock, MapPin, Sparkles, ExternalLink, Check, LoaderCircle } from "lucide-react";
import { useEffect } from "react";
import { assetUrl } from "@/lib/api";
import { STATUS_LABEL, TYPE_LABEL, formatCoords, formatDateTime, timeAgo, urgencyLabel, urgencyTone } from "@/lib/format";
import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusPill, UrgencyBadge } from "./report-badges";

export function UrgencyBlock({ report }: { report: Report }) {
  const tone = urgencyTone(report.urgency_score);
  const pending = report.urgency_score == null;
  const source =
    report.ai_status === "done"
      ? "Rated by Gemini from the photo, problem type and optional note"
      : report.ai_status === "fallback"
        ? "Rule-based estimate — Gemini was unavailable for this photo"
        : "Gemini is reading the photo and report details";

  return (
    <div className="rounded-2xl border border-line bg-mist/60 p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-muted">
          <Sparkles className="size-3.5 text-brand" aria-hidden="true" />
          Urgency
        </p>
        {pending ? (
          <span className="chip bg-white text-muted">
            <LoaderCircle className="size-3 animate-spin" aria-hidden="true" />
            Analyzing
          </span>
        ) : (
          <UrgencyBadge score={report.urgency_score} label={report.urgency_label} />
        )}
      </div>

      {pending ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin text-brand" aria-hidden="true" />
          Gemini is looking at the photo and rating how urgent this is…
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex flex-1 gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((step) => (
                <span
                  key={step}
                  className={cn(
                    "h-2 flex-1 rounded-full transition-colors",
                    step <= (report.urgency_score ?? 0) ? tone.bar : "bg-line",
                  )}
                />
              ))}
            </div>
            <span className="text-sm font-bold text-ink">
              {urgencyLabel(report.urgency_score, report.urgency_label)}
            </span>
          </div>
          {report.urgency_reason && (
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">&ldquo;{report.urgency_reason}&rdquo;</p>
          )}
          <p className="mt-2 text-xs text-muted">{source}</p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            AI estimate only — not a verified emergency assessment. The response team sets the status and adds timeline
            notes.
          </p>
        </>
      )}
    </div>
  );
}

export function ReportDetailPanel({ report }: { report: Report }) {
  const address = report.address || "Location pinned on map";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${report.lat},${report.lng}`;

  return (
    <div className="flex flex-col">
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#dcebea]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetUrl(report.photo_url)}
          alt={`${TYPE_LABEL[report.type]} reported at ${address}`}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 to-transparent" aria-hidden="true" />
        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <StatusPill status={report.status} className="bg-white/95 shadow-sm" />
          {report.urgency_score != null && (
            <UrgencyBadge
              score={report.urgency_score}
              label={report.urgency_label}
              className="bg-white/95 shadow-sm"
            />
          )}
        </div>
        <p className="absolute bottom-4 left-4 right-4 text-xs font-semibold uppercase tracking-[0.14em] text-white/90">
          Report #PA-{report.id} · {TYPE_LABEL[report.type]}
        </p>
      </div>

      <div className="space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">{TYPE_LABEL[report.type]}</h2>
          <p className="mt-2 flex items-start gap-2 text-sm text-ink-soft">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
            <span>
              {address}
              <span className="mt-0.5 block text-xs text-muted">{formatCoords(report.lat, report.lng)}</span>
            </span>
          </p>
        </div>

        {report.description && (
          <p className="rounded-2xl bg-mist px-4 py-3 text-sm leading-relaxed text-ink-soft">
            {report.description}
          </p>
        )}

        <UrgencyBlock report={report} />

        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Fix timeline</h3>
            <span className="text-[11px] text-muted">Posted by the response team</span>
          </div>
          <ol className="mt-4 space-y-0">
            {report.updates.map((update, index) => {
              const isLast = index === report.updates.length - 1;
              const dotColor =
                update.status === "fixed"
                  ? "bg-leaf"
                  : update.status === "in_progress"
                    ? "bg-amber"
                    : "bg-coral";
              return (
                <li key={update.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {!isLast && (
                    <span className="absolute left-[7px] top-4 h-[calc(100%-8px)] w-px bg-line" aria-hidden="true" />
                  )}
                  <span className={cn("relative z-10 mt-1 size-[15px] shrink-0 rounded-full border-[3px] border-white shadow-sm", dotColor)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <p className={cn("text-sm font-bold", isLast ? "text-ink" : "text-ink-soft")}>
                        {STATUS_LABEL[update.status]}
                      </p>
                      <p className="flex items-center gap-1 text-[11px] text-muted">
                        <Clock className="size-3" aria-hidden="true" />
                        {formatDateTime(update.created_at)}
                      </p>
                    </div>
                    {update.note && <p className="mt-1 text-sm leading-relaxed text-muted">{update.note}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <a href={mapsUrl} target="_blank" rel="noreferrer" className="btn btn-soft btn-sm">
            <ExternalLink className="size-3.5" aria-hidden="true" />
            Open in Google Maps
          </a>
          <span className="ml-auto text-xs text-muted">Reported {timeAgo(report.created_at)}</span>
        </div>
      </div>
    </div>
  );
}

export function ReportDrawer({ report, onClose }: { report: Report | null; onClose: () => void }) {
  const open = report !== null;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 transition-opacity duration-200",
        report ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
      )}
      aria-hidden={!report}
    >
      <button
        type="button"
        aria-label="Close report details"
        tabIndex={report ? 0 : -1}
        onClick={onClose}
        className="absolute inset-0 bg-ink/45 backdrop-blur-[3px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={report ? `${TYPE_LABEL[report.type]} report details` : "Report details"}
        className={cn(
          "scroll-slim absolute inset-y-0 right-0 w-full max-w-md overflow-y-auto bg-white shadow-2xl transition-transform duration-300 ease-out",
          report ? "translate-x-0" : "translate-x-full",
        )}
      >
        {report && (
          <>
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-white/95 text-ink shadow-md transition-transform hover:scale-105"
              aria-label="Close report details"
            >
              <span aria-hidden="true" className="text-lg leading-none">
                ×
              </span>
            </button>
            <ReportDetailPanel report={report} />
            <div className="sticky bottom-0 border-t border-line bg-white/95 p-3 backdrop-blur">
              <button type="button" className="btn btn-ghost w-full" onClick={onClose}>
                <Check className="size-4" aria-hidden="true" />
                Done
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
