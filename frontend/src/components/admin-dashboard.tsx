"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Clock,
  ClipboardList,
  Info,
  LoaderCircle,
  Lock,
  LogOut,
  MapPin,
  Phone,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Timer,
  Truck,
  Wrench,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { StatusPill, TankerStatusPill, UrgencyBadge } from "@/components/report-badges";
import {
  ApiError,
  adminAdvanceTanker,
  adminChangeReportStatus,
  adminListTankers,
  adminLogin,
  assetUrl,
  getReports,
  getReportStats,
} from "@/lib/api";
import {
  REPORT_TYPES,
  STATUS_LABEL,
  TYPE_LABEL,
  formatCoords,
  formatDateTime,
  formatMinutes,
  timeAgo,
} from "@/lib/format";
import type { Report, ReportStatus, TankerQueue, TankerStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const SESSION_KEY = "paani_admin_passcode";

type Tab = "reports" | "tankers";
type StatusFilter = "all" | ReportStatus;

const REPORT_NEXT: Record<ReportStatus, { status: ReportStatus; label: string; tone: "primary" | "ghost" }[]> = {
  new: [
    { status: "in_progress", label: "Start work", tone: "primary" },
    { status: "fixed", label: "Mark fixed", tone: "ghost" },
  ],
  in_progress: [
    { status: "fixed", label: "Mark fixed", tone: "primary" },
    { status: "new", label: "Back to new", tone: "ghost" },
  ],
  fixed: [{ status: "in_progress", label: "Reopen", tone: "ghost" }],
};

const TANKER_ACTIONS: Record<TankerStatus, { status: "dispatched" | "delivered" | "cancelled"; label: string; tone: "primary" | "danger" }[]> = {
  queued: [
    { status: "dispatched", label: "Dispatch tanker", tone: "primary" },
    { status: "cancelled", label: "Cancel", tone: "danger" },
  ],
  dispatched: [
    { status: "delivered", label: "Mark delivered", tone: "primary" },
    { status: "cancelled", label: "Cancel", tone: "danger" },
  ],
  delivered: [],
  cancelled: [],
};

const TANKER_ORDER: Record<TankerStatus, number> = { queued: 0, dispatched: 1, delivered: 2, cancelled: 3 };

/* ------------------------------- Login ------------------------------- */

function AdminLogin({ onSuccess }: { onSuccess: (passcode: string) => void }) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!passcode.trim()) {
      setError("Enter the admin passcode.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await adminLogin(passcode);
      onSuccess(passcode);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not sign in. Please try again.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-16 sm:px-6 sm:py-24">
      <div className="card animate-fade-up p-6 sm:p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-[#e4f3f2] text-brand-dark">
          <ShieldCheck className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold tracking-[-0.03em] text-ink">Operations dashboard</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Enter the admin passcode to update report statuses and manage the water tanker queue.
        </p>

        <form onSubmit={submit} className="mt-6" noValidate>
          <label htmlFor="admin-passcode" className="field-label">
            Admin passcode
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              id="admin-passcode"
              type="password"
              autoComplete="current-password"
              className={cn("input pl-10", error && "input-error")}
              placeholder="Enter passcode"
              value={passcode}
              onChange={(event) => {
                setPasscode(event.target.value);
                if (error) setError(null);
              }}
            />
          </div>
          {error && (
            <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-[#b93a27]">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary mt-5 w-full" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Checking passcode…
              </>
            ) : (
              <>
                Sign in
                <ArrowRight className="size-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>

        {process.env.NODE_ENV === "development" && (
          <p className="mt-5 rounded-xl bg-mist px-3.5 py-2.5 text-xs leading-relaxed text-muted">
            Local development default passcode: <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-ink">paani-admin</code>{" "}
            (change <code className="font-mono">ADMIN_PASSCODE</code> in <code className="font-mono">backend/.env</code>).
          </p>
        )}

        <Link href="/" className="btn btn-ghost btn-sm mt-5 w-full">
          Back to Paani Alert
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------ Stat strip ------------------------------ */

function StatCard({ label, value, tint, icon: Icon }: { label: string; value: number | string; tint: string; icon: typeof ClipboardList }) {
  return (
    <div className="card flex items-center gap-2.5 p-3 sm:gap-3.5 sm:p-4">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl sm:size-10", tint)}>
        <Icon className="size-4 sm:size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase leading-tight tracking-[0.06em] text-muted sm:text-[11px] sm:tracking-[0.1em]">{label}</p>
        <p className="mt-0.5 text-xl font-extrabold leading-tight tracking-tight text-ink sm:text-2xl">{value}</p>
      </div>
    </div>
  );
}

/* ------------------------------ Reports tab ----------------------------- */

function ReportsTab({ passcode, onUnauthorized }: { passcode: string; onUnauthorized: () => void }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | (typeof REPORT_TYPES)[number]["value"]>("all");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<{ id: number; status: ReportStatus } | null>(null);

  const reportsQuery = useQuery({
    queryKey: ["reports"],
    queryFn: ({ signal }) => getReports(signal),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  });
  const statsQuery = useQuery({ queryKey: ["report-stats"], queryFn: ({ signal }) => getReportStats(signal), refetchInterval: 5_000 });

  const reports = useMemo(() => reportsQuery.data ?? [], [reportsQuery.data]);
  const counts = useMemo(() => {
    const base: Record<StatusFilter, number> = { all: reports.length, new: 0, in_progress: 0, fixed: 0 };
    for (const report of reports) base[report.status] += 1;
    return base;
  }, [reports]);

  const filtered = useMemo(
    () =>
      reports.filter(
        (report) =>
          (statusFilter === "all" || report.status === statusFilter) &&
          (typeFilter === "all" || report.type === typeFilter),
      ),
    [reports, statusFilter, typeFilter],
  );

  const changeStatus = async (report: Report, status: ReportStatus) => {
    setBusy({ id: report.id, status });
    try {
      const updated = await adminChangeReportStatus(passcode, report.id, status, notes[report.id]);
      queryClient.setQueryData<Report[]>(["reports"], (old) => old?.map((item) => (item.id === updated.id ? updated : item)));
      queryClient.setQueryData<Report>(["report", updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["report-stats"] });
      setNotes((prev) => ({ ...prev, [report.id]: "" }));
      toast.success(`Report #PA-${report.id} moved to ${STATUS_LABEL[status]}. The public map updates immediately.`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onUnauthorized();
        return;
      }
      toast.error(error instanceof Error ? error.message : "Could not update this report.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total reports" value={statsQuery.data?.total ?? "–"} tint="bg-[#e4f3f2] text-brand-dark" icon={ClipboardList} />
        <StatCard label="Waiting (new)" value={statsQuery.data?.new ?? "–"} tint="bg-[#fde9e5] text-[#b93a27]" icon={CircleAlert} />
        <StatCard label="In progress" value={statsQuery.data?.in_progress ?? "–"} tint="bg-[#fdf1dc] text-[#9a6305]" icon={Wrench} />
        <StatCard label="Fixed" value={statsQuery.data?.fixed ?? "–"} tint="bg-[#e2f5ec] text-[#0f7a50]" icon={CheckCircle2} />
      </div>

      {/* Filters */}
      <div className="card mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter reports by status">
          {(["all", "new", "in_progress", "fixed"] as StatusFilter[]).map((value) => {
            const active = statusFilter === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                  active ? "border-transparent bg-ink text-white" : "border-line bg-white text-ink-soft hover:bg-mist",
                )}
              >
                {value === "all" ? "All" : STATUS_LABEL[value]}
                <span className={cn("text-[11px]", active ? "text-white/70" : "text-muted")}>{counts[value]}</span>
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="admin-type-filter" className="sr-only">
            Filter by problem type
          </label>
          <select
            id="admin-type-filter"
            className="select select-sm text-sm"
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}
          >
            <option value="all">All problem types</option>
            {REPORT_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => { void reportsQuery.refetch(); void statsQuery.refetch(); }} disabled={reportsQuery.isFetching}>
            <RefreshCw className={cn("size-3.5", reportsQuery.isFetching && "animate-spin")} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {reportsQuery.isError && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322]">
          <span>Could not load reports. {reportsQuery.error instanceof Error ? reportsQuery.error.message : ""}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => reportsQuery.refetch()}>
            Try again
          </button>
        </div>
      )}

      {/* List */}
      <div className="mt-4 space-y-3">
        {reportsQuery.isPending &&
          [0, 1, 2].map((item) => (
            <div key={item} className="card flex gap-4 p-4">
              <div className="skeleton h-24 w-32 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2.5 py-1">
                <div className="skeleton h-4 w-1/3 rounded-full" />
                <div className="skeleton h-3 w-2/3 rounded-full" />
                <div className="skeleton h-8 w-1/2 rounded-xl" />
              </div>
            </div>
          ))}

        {!reportsQuery.isPending && filtered.length === 0 && (
          <div className="card px-6 py-12 text-center">
            <p className="text-sm font-bold text-ink">No reports match this view</p>
            <p className="mt-1 text-xs text-muted">Try a different status or problem type filter.</p>
          </div>
        )}

        {filtered.map((report) => {
          const lastUpdate = report.updates[report.updates.length - 1];
          const isBusy = busy?.id === report.id;
          return (
            <article key={report.id} className="card overflow-hidden p-0">
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                {/* Photo */}
                <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-[#dcebea] sm:h-24 sm:w-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(report.photo_url)} alt={`${TYPE_LABEL[report.type]} report`} loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-ink shadow-sm">
                    #PA-{report.id}
                  </span>
                </div>

                {/* Main */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold tracking-tight text-ink">{TYPE_LABEL[report.type]}</h3>
                    <StatusPill status={report.status} />
                    {report.urgency_score != null ? (
                      <UrgencyBadge score={report.urgency_score} label={report.urgency_label} />
                    ) : (
                      <span className="chip bg-[#eef3f3] text-muted">Rating urgency…</span>
                    )}
                    <Link href={`/map?report=${report.id}`} className="ml-auto hidden text-xs font-semibold text-brand-dark hover:underline sm:inline-flex sm:items-center sm:gap-1">
                      View on map
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  <p className="mt-1.5 flex items-start gap-1.5 text-sm text-ink-soft">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                    <span>
                      {report.address || "Pinned on map"}
                      <span className="ml-1.5 text-xs text-muted">({formatCoords(report.lat, report.lng)})</span>
                    </span>
                  </p>

                  {report.description && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{report.description}</p>}

                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" aria-hidden="true" />
                      Reported {timeAgo(report.created_at)} ({formatDateTime(report.created_at)})
                    </span>
                    {report.ai_status === "fallback" && <span className="chip bg-[#eef3f3] text-muted">Automatic urgency estimate</span>}
                    {report.ai_status === "done" && <span className="chip bg-[#eef9f8] text-brand-dark">Gemini rated</span>}
                  </p>

                  {lastUpdate && (
                    <p className="mt-2 rounded-lg bg-mist px-2.5 py-1.5 text-xs text-muted">
                      <span className="font-semibold text-ink-soft">{STATUS_LABEL[lastUpdate.status]}:</span>{" "}
                      {lastUpdate.note || "No note"} <span className="whitespace-nowrap">· {formatDateTime(lastUpdate.created_at)}</span>
                    </p>
                  )}

                  {/* Controls */}
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <label htmlFor={`note-${report.id}`} className="sr-only">
                      Note for report {report.id}
                    </label>
                    <input
                      id={`note-${report.id}`}
                      type="text"
                      className="input select-sm flex-1 text-sm"
                      placeholder="Add a note for the timeline (optional)"
                      maxLength={300}
                      value={notes[report.id] ?? ""}
                      onChange={(event) => setNotes((prev) => ({ ...prev, [report.id]: event.target.value }))}
                      disabled={isBusy}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {REPORT_NEXT[report.status].map((action) => {
                        const actionBusy = isBusy && busy?.status === action.status;
                        return (
                          <button
                            key={action.status}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void changeStatus(report, action.status)}
                            className={cn(
                              "btn btn-sm",
                              action.tone === "primary" ? "btn-primary" : "btn-ghost",
                            )}
                          >
                            {actionBusy ? (
                              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                            ) : action.status === "fixed" ? (
                              <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            ) : action.status === "in_progress" ? (
                              <Wrench className="size-3.5" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="size-3.5" aria-hidden="true" />
                            )}
                            {action.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------ Tankers tab ----------------------------- */

function TankersTab({ passcode, onUnauthorized }: { passcode: string; onUnauthorized: () => void }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<{ id: number; status: string } | null>(null);

  const tankersQuery = useQuery({
    queryKey: ["admin-tankers", passcode],
    queryFn: ({ signal }) => adminListTankers(passcode, signal),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
    retry: false,
  });

  useEffect(() => {
    if (tankersQuery.error instanceof ApiError && tankersQuery.error.status === 401) onUnauthorized();
  }, [tankersQuery.error, onUnauthorized]);

  const tankers = useMemo(() => tankersQuery.data ?? [], [tankersQuery.data]);
  const sorted = useMemo(
    () =>
      [...tankers].sort((a, b) => {
        const order = TANKER_ORDER[a.status] - TANKER_ORDER[b.status];
        if (order !== 0) return order;
        return a.status === "queued" || a.status === "dispatched" ? a.token - b.token : b.token - a.token;
      }),
    [tankers],
  );

  const queuedCount = tankers.filter((tanker) => tanker.status === "queued").length;
  const dispatchedCount = tankers.filter((tanker) => tanker.status === "dispatched").length;

  const advance = async (tanker: TankerQueue, status: "dispatched" | "delivered" | "cancelled") => {
    setBusy({ id: tanker.id, status });
    try {
      const updated = await adminAdvanceTanker(passcode, tanker.id, status);
      queryClient.setQueryData<TankerQueue[]>(["admin-tankers", passcode], (old) =>
        old?.map((item) => (item.id === updated.id ? updated : item)),
      );
      queryClient.setQueryData(["tanker", updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ["tanker", updated.id] });
      const messages: Record<typeof status, string> = {
        dispatched: `Token #${tanker.token} dispatched. The requester's page will update within seconds.`,
        delivered: `Token #${tanker.token} marked delivered.`,
        cancelled: `Token #${tanker.token} cancelled. The queue has been recalculated.`,
      };
      toast.success(messages[status]);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onUnauthorized();
        return;
      }
      toast.error(error instanceof Error ? error.message : "Could not update this tanker request.");
      void tankersQuery.refetch();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Queued" value={queuedCount} tint="bg-[#e4f3f2] text-brand-dark" icon={Timer} />
        <StatCard label="On the way" value={dispatchedCount} tint="bg-[#fdf1dc] text-[#9a6305]" icon={Truck} />
        <StatCard label="Delivered" value={tankers.filter((item) => item.status === "delivered").length} tint="bg-[#e2f5ec] text-[#0f7a50]" icon={CheckCircle2} />
        <StatCard label="Cancelled" value={tankers.filter((item) => item.status === "cancelled").length} tint="bg-[#eef2f2] text-muted" icon={XCircle} />
      </div>

      <div className="card mt-5 flex flex-wrap items-center justify-between gap-2 p-4">
        <p className="text-sm text-muted">
          {queuedCount === 0 ? "No one is waiting in the tanker queue right now." : `${queuedCount} ${queuedCount === 1 ? "request" : "requests"} waiting. Dispatch in token order to keep the queue fair.`}
        </p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void tankersQuery.refetch()} disabled={tankersQuery.isFetching}>
          <RefreshCw className={cn("size-3.5", tankersQuery.isFetching && "animate-spin")} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {tankersQuery.isError && !(tankersQuery.error instanceof ApiError && tankersQuery.error.status === 401) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322]">
          <span>Could not load the tanker queue. {tankersQuery.error instanceof Error ? tankersQuery.error.message : ""}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => tankersQuery.refetch()}>
            Try again
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3">
        {tankersQuery.isPending &&
          [0, 1, 2].map((item) => (
            <div key={item} className="card space-y-2.5 p-5">
              <div className="skeleton h-4 w-1/4 rounded-full" />
              <div className="skeleton h-3 w-1/2 rounded-full" />
              <div className="skeleton h-8 w-2/5 rounded-xl" />
            </div>
          ))}

        {!tankersQuery.isPending && sorted.length === 0 && (
          <div className="card px-6 py-12 text-center">
            <p className="text-sm font-bold text-ink">No tanker requests yet</p>
            <p className="mt-1 text-xs text-muted">New requests from the public tanker page will show up here.</p>
          </div>
        )}

        {sorted.map((tanker) => {
          const isBusy = busy?.id === tanker.id;
          const actions = TANKER_ACTIONS[tanker.status];
          return (
            <article key={tanker.id} className={cn("card p-4 sm:p-5", tanker.status === "delivered" || tanker.status === "cancelled" ? "opacity-80" : "")}>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 flex-1 gap-3.5">
                  <span className="grid size-14 shrink-0 flex-col place-items-center rounded-2xl bg-ink text-white">
                    <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#8edcd7]">Token</span>
                    <span className="text-lg font-extrabold leading-none">#{tanker.token}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold tracking-tight text-ink">{tanker.name}</h3>
                      <TankerStatusPill status={tanker.status} />
                      {tanker.status === "queued" && tanker.position != null && (
                        <span className="chip bg-[#e4f3f2] text-brand-dark">
                          Position #{tanker.position} of {tanker.queue_length}
                        </span>
                      )}
                      {tanker.status === "queued" && tanker.eta_minutes != null && (
                        <span className="chip bg-[#fdf1dc] text-[#9a6305]">ETA {formatMinutes(tanker.eta_minutes)}</span>
                      )}
                    </div>

                    <div className="mt-2 grid gap-1.5 text-sm text-ink-soft sm:grid-cols-2">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          {tanker.address}
                          {tanker.lat != null && tanker.lng != null && (
                            <span className="block text-[11px] text-muted">{formatCoords(tanker.lat, tanker.lng)}</span>
                          )}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                        <a href={`tel:${tanker.phone}`} className="font-medium hover:underline">
                          {tanker.phone}
                        </a>
                      </p>
                    </div>

                    {tanker.notes && (
                      <p className="mt-2 rounded-xl bg-mist px-3 py-2 text-xs leading-relaxed text-muted">
                        <span className="font-semibold text-ink-soft">Note from resident:</span> {tanker.notes}
                      </p>
                    )}

                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" />
                        Requested {formatDateTime(tanker.created_at)} ({timeAgo(tanker.created_at)})
                      </span>
                      {tanker.dispatched_at && <span>Dispatched {formatDateTime(tanker.dispatched_at)}</span>}
                      {tanker.delivered_at && <span>Delivered {formatDateTime(tanker.delivered_at)}</span>}
                    </p>
                  </div>
                </div>

                {actions.length > 0 && (
                  <div className="flex shrink-0 flex-wrap gap-1.5 lg:flex-col">
                    {actions.map((action) => {
                      const actionBusy = isBusy && busy?.status === action.status;
                      return (
                        <button
                          key={action.status}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void advance(tanker, action.status)}
                          className={cn("btn btn-sm", action.tone === "primary" ? "btn-primary" : "btn-danger-soft")}
                        >
                          {actionBusy ? (
                            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : action.status === "dispatched" ? (
                            <Play className="size-3.5" aria-hidden="true" />
                          ) : action.status === "delivered" ? (
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          ) : (
                            <XCircle className="size-3.5" aria-hidden="true" />
                          )}
                          {action.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------- Dashboard ------------------------------ */

export default function AdminDashboard() {
  const [passcode, setPasscode] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("reports");

  // Restore the admin session (browser-only API) after mount.
  useEffect(() => {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    /* eslint-disable react-hooks/set-state-in-effect */
    if (saved) setPasscode(saved);
    setReady(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const login = (value: string) => {
    window.sessionStorage.setItem(SESSION_KEY, value);
    setPasscode(value);
    toast.success("Signed in to the operations dashboard.");
  };

  const logout = (message?: string) => {
    window.sessionStorage.removeItem(SESSION_KEY);
    setPasscode(null);
    if (message) toast.error(message);
  };

  if (!ready) {
    return (
      <div className="mx-auto flex max-w-md justify-center px-4 py-24">
        <LoaderCircle className="size-6 animate-spin text-brand" aria-hidden="true" />
      </div>
    );
  }

  if (!passcode) {
    return <AdminLogin onSuccess={login} />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Operations
          </span>
          <h1 className="mt-2.5 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">Admin dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            Update report statuses, add notes to the public timeline, and move tanker requests through the queue.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => logout()}>
          <LogOut className="size-3.5" aria-hidden="true" />
          Sign out
        </button>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-1.5 rounded-full border border-line bg-white/80 p-1.5 shadow-sm w-fit" role="tablist" aria-label="Admin sections">
        {(
          [
            { value: "reports", label: "Reports", icon: ClipboardList },
            { value: "tankers", label: "Tanker queue", icon: Truck },
          ] as { value: Tab; label: string; icon: typeof ClipboardList }[]
        ).map((item) => {
          const active = tab === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.value)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors",
                active ? "bg-ink text-white shadow-sm" : "text-muted hover:bg-mist hover:text-ink",
              )}
            >
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {tab === "reports" ? (
          <ReportsTab passcode={passcode} onUnauthorized={() => logout("Your admin session is no longer valid. Please sign in again.")} />
        ) : (
          <TankersTab passcode={passcode} onUnauthorized={() => logout("Your admin session is no longer valid. Please sign in again.")} />
        )}
      </div>

      <p className="mt-6 flex items-start gap-2 rounded-2xl border border-line bg-white/70 px-4 py-3 text-xs leading-relaxed text-muted">
        <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        Every status change is public on the live map immediately and is written into the report&apos;s timeline with a
        timestamp. The list refreshes every 5 seconds; action buttons are disabled while a change is saving.
      </p>
    </div>
  );
}
