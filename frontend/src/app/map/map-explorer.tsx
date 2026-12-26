"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ListFilter, MapPin, Plus, RefreshCw, SearchX, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { ReportMap } from "@/components/map";
import { ReportCard } from "@/components/report-card";
import { ReportDrawer } from "@/components/report-detail";
import { getReports } from "@/lib/api";
import { REPORT_TYPES, STATUS_COLOR, STATUS_LABEL, TYPE_LABEL } from "@/lib/format";
import type { Report, ReportStatus, ReportType } from "@/lib/types";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | ReportStatus;

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "in_progress", label: "In progress" },
  { value: "fixed", label: "Fixed" },
];

export default function MapExplorer() {
  const searchParams = useSearchParams();
  const initialId = Number(searchParams.get("report"));
  const [selectedId, setSelectedId] = useState<number | null>(Number.isFinite(initialId) && initialId > 0 ? initialId : null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ReportType>("all");

  const reportsQuery = useQuery({
    queryKey: ["reports"],
    queryFn: ({ signal }) => getReports(signal),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  });

  const reports = useMemo(() => reportsQuery.data ?? [], [reportsQuery.data]);

  const counts = useMemo(() => {
    const base: Record<StatusFilter, number> = { all: reports.length, new: 0, in_progress: 0, fixed: 0 };
    for (const report of reports) base[report.status] += 1;
    return base;
  }, [reports]);

  const filtered = useMemo(() => {
    return reports.filter((report) => {
      if (statusFilter !== "all" && report.status !== statusFilter) return false;
      if (typeFilter !== "all" && report.type !== typeFilter) return false;
      return true;
    });
  }, [reports, statusFilter, typeFilter]);

  const selectedReport = useMemo(
    () => reports.find((report) => report.id === selectedId) ?? null,
    [reports, selectedId],
  );

  const syncUrl = useCallback((id: number | null) => {
    const url = id ? `/map?report=${id}` : "/map";
    window.history.replaceState(null, "", url);
  }, []);

  const openReport = useCallback(
    (report: Report) => {
      setSelectedId(report.id);
      syncUrl(report.id);
    },
    [syncUrl],
  );

  const closeReport = useCallback(() => {
    setSelectedId(null);
    syncUrl(null);
  }, [syncUrl]);

  const resetFilters = () => {
    setStatusFilter("all");
    setTypeFilter("all");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-coral opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-coral" />
            </span>
            Live map
          </span>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">
            Every report, one map
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Updates every few seconds. Tap a pin or a card to see the photo, urgency rating and fix timeline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-white/80 px-3 py-1.5 text-xs font-semibold text-muted sm:inline-flex">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
            </span>
            Auto-refreshing
          </span>
          <Link href="/report" className="btn btn-primary btn-sm">
            <Plus className="size-4" aria-hidden="true" />
            Report an issue
          </Link>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-ink-soft">
        <span className="font-bold uppercase tracking-[0.12em] text-muted">Legend</span>
        {(["new", "in_progress", "fixed"] as ReportStatus[]).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: STATUS_COLOR[status] }} aria-hidden="true" />
            {STATUS_LABEL[status]}
            <span className="text-muted">({counts[status]})</span>
          </span>
        ))}
      </div>

      {/* Main */}
      <div className="mt-5 flex flex-col gap-4 lg:grid lg:h-[calc(100dvh-15.5rem)] lg:max-h-[820px] lg:min-h-[540px] lg:grid-cols-[24.5rem_1fr]">
        {/* Map */}
        <div className="card relative isolate order-1 overflow-hidden p-0 lg:order-2">
          <div className="h-[54vh] min-h-[360px] w-full lg:h-full">
            {reportsQuery.isPending ? (
              <div className="skeleton grid h-full place-items-center text-sm font-semibold text-muted">Loading Karachi map…</div>
            ) : (
              <ReportMap reports={filtered} selectedId={selectedId} onSelect={openReport} />
            )}
          </div>

          {reportsQuery.isError && (
            <div className="absolute inset-x-3 top-3 z-[600] flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef]/95 px-4 py-3 text-sm text-[#8e3322] shadow-lg backdrop-blur">
              <span>Could not refresh live reports. Showing the last loaded data.</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => reportsQuery.refetch()}>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {!reportsQuery.isPending && filtered.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-4 z-[600] flex justify-center px-4">
              <span className="rounded-full bg-white/95 px-4 py-2 text-xs font-semibold text-ink shadow-md">
                No reports match these filters
              </span>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="card order-2 flex min-h-0 flex-col overflow-hidden p-0 lg:order-1">
          <div className="border-b border-line p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <ListFilter className="size-4 text-brand" aria-hidden="true" />
                Filter reports
              </p>
              <span className="text-xs font-medium text-muted">
                {filtered.length} of {reports.length}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
              {STATUS_FILTERS.map((item) => {
                const active = statusFilter === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(item.value)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      active
                        ? "border-transparent bg-ink text-white shadow-sm"
                        : "border-line bg-white text-ink-soft hover:border-[#b9d3d1] hover:bg-mist",
                    )}
                  >
                    {item.value !== "all" && (
                      <span className="size-2 rounded-full" style={{ backgroundColor: STATUS_COLOR[item.value] }} aria-hidden="true" />
                    )}
                    {item.label}
                    <span className={cn("text-[11px]", active ? "text-white/70" : "text-muted")}>{counts[item.value]}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <label htmlFor="type-filter" className="sr-only">
                Filter by problem type
              </label>
              <select
                id="type-filter"
                className="select select-sm text-sm"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as "all" | ReportType)}
              >
                <option value="all">All problem types</option>
                {REPORT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
              {(statusFilter !== "all" || typeFilter !== "all") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn btn-ghost btn-sm shrink-0"
                  aria-label="Clear filters"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="scroll-slim min-h-0 flex-1 space-y-2 overflow-y-auto p-3 lg:max-h-none">
            {reportsQuery.isPending &&
              [0, 1, 2, 3].map((item) => (
                <div key={item} className="flex gap-3.5 rounded-2xl border border-line p-3">
                  <div className="skeleton size-[76px] shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="skeleton h-4 w-2/3 rounded-full" />
                    <div className="skeleton h-3 w-1/2 rounded-full" />
                    <div className="skeleton h-4 w-1/3 rounded-full" />
                  </div>
                </div>
              ))}

            {reportsQuery.isError && !reportsQuery.data && (
              <div className="p-6 text-center">
                <p className="text-sm font-semibold text-ink">Can&apos;t load reports right now.</p>
                <p className="mt-1 text-xs text-muted">Check that the Paani Alert API is running, then try again.</p>
                <button type="button" className="btn btn-soft btn-sm mt-4" onClick={() => reportsQuery.refetch()}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Try again
                </button>
              </div>
            )}

            {!reportsQuery.isPending && !reportsQuery.isError && filtered.length === 0 && (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-mist text-muted">
                  <SearchX className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-bold text-ink">No reports match these filters</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Try clearing the filters, or be the first to report a problem in this category.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                    Clear filters
                  </button>
                  <Link href="/report" className="btn btn-primary btn-sm">
                    <Plus className="size-3.5" aria-hidden="true" />
                    Report an issue
                  </Link>
                </div>
              </div>
            )}

            {filtered.map((report) => (
              <ReportCard key={report.id} report={report} selected={report.id === selectedId} onOpen={openReport} />
            ))}
          </div>

          <div className="hidden items-center gap-1.5 border-t border-line bg-mist/60 px-4 py-2.5 text-[11px] text-muted lg:flex">
            <MapPin className="size-3.5" aria-hidden="true" />
            {typeFilter === "all" ? "Showing all problem types across Karachi" : `Showing ${TYPE_LABEL[typeFilter]}`}
          </div>
        </aside>
      </div>

      <ReportDrawer report={selectedReport} onClose={closeReport} />
    </div>
  );
}
