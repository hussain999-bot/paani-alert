"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  CheckCircle2,
  Clock,
  Droplets,
  Map as MapIcon,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { ReportMap } from "@/components/map";
import { StatusPill, UrgencyBadge } from "@/components/report-badges";
import { getMeta, getReports, getReportStats, assetUrl } from "@/lib/api";
import { STATUS_COLOR, TYPE_LABEL, formatCoords, timeAgo } from "@/lib/format";
import type { Report } from "@/lib/types";
import { cn } from "@/lib/utils";

const STAT_CARDS = [
  { key: "total", label: "Reports on record", tint: "bg-[#e4f3f2] text-brand-dark", bar: "bg-brand" },
  { key: "new", label: "Waiting for action", tint: "bg-[#fde9e5] text-[#b93a27]", bar: "bg-coral" },
  { key: "in_progress", label: "Being fixed now", tint: "bg-[#fdf1dc] text-[#9a6305]", bar: "bg-amber" },
  { key: "fixed", label: "Marked fixed", tint: "bg-[#e2f5ec] text-[#0f7a50]", bar: "bg-leaf" },
] as const;

const STEPS = [
  {
    n: "01",
    title: "Snap it, pin it",
    body: "Took a photo of a leaking line or a flooded street? Add it, drop a pin on the map and send it in under a minute.",
    icon: Camera,
  },
  {
    n: "02",
    title: "AI rates the urgency",
    body: "Gemini looks at the photo, problem type and optional note, then suggests urgency from 1 to 5 with a short reason. The rating is advisory — the response team still reviews every report.",
    icon: Sparkles,
  },
  {
    n: "03",
    title: "Follow the fix",
    body: "Every report moves from New to In progress to Fixed on the live map. The response team posts a timestamped note at each step.",
    icon: Wrench,
  },
];

const FEATURES = [
  {
    title: "One map, every status",
    body: "New, in-progress and fixed reports are colour-coded across Karachi so residents and crews see the same picture.",
    icon: MapIcon,
    tint: "bg-[#e4f3f2] text-brand-dark",
  },
  {
    title: "Water tanker queue",
    body: "The second tool in the same place: request a tanker, get a token and watch your live position and estimated wait.",
    icon: Truck,
    tint: "bg-[#e8eefb] text-[#3056a8]",
  },
  {
    title: "Photos stay useful",
    body: "Every upload is resized and re-encoded on the server, which strips GPS and other camera metadata before storage.",
    icon: ShieldCheck,
    tint: "bg-[#e2f5ec] text-[#0f7a50]",
  },
  {
    title: "Fast on a phone",
    body: "Large photos are compressed before upload, the map loads on demand, and the AI urgency rating appears automatically.",
    icon: Clock,
    tint: "bg-[#fdf1dc] text-[#9a6305]",
  },
];

function HeroMap({ reports, total }: { reports: Report[]; total: number }) {
  const latestUrgent = reports.find((report) => report.status === "new" && (report.urgency_score ?? 0) >= 4) ?? reports[0];

  return (
    <div className="card relative overflow-hidden p-2.5 sm:p-3">
      <div className="relative isolate h-[330px] overflow-hidden rounded-[1.2rem] bg-[#dcebea] sm:h-[420px]">
        <ReportMap reports={reports} interactive={false} compact />

        <Link href="/map" className="absolute inset-0 z-[450]" aria-label="Open the live map of Karachi reports" />

        <div className="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-ink shadow-md backdrop-blur">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-coral opacity-70" />
              <span className="relative inline-flex size-2 rounded-full bg-coral" />
            </span>
            Live demo map
          </span>
          <span className="hidden items-center gap-1.5 rounded-full bg-ink/85 px-3 py-1.5 text-xs font-semibold text-white shadow-md backdrop-blur sm:inline-flex">
            {total} reports
          </span>
        </div>

        {latestUrgent && (
          <div className="pointer-events-none absolute inset-x-3 bottom-7 z-[500] sm:inset-x-auto sm:left-3 sm:max-w-[19rem]">
            <div className="rounded-2xl border border-white/70 bg-white/95 p-3.5 shadow-[0_20px_40px_-24px_rgba(7,42,51,0.7)] backdrop-blur">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: STATUS_COLOR[latestUrgent.status] }} />
                  {TYPE_LABEL[latestUrgent.type]}
                </span>
                <span className="text-[11px] text-muted">{timeAgo(latestUrgent.created_at)}</span>
              </div>
              <p className="mt-1.5 line-clamp-1 text-sm font-bold text-ink">
                {latestUrgent.address || formatCoords(latestUrgent.lat, latestUrgent.lng)}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <StatusPill status={latestUrgent.status} />
                {latestUrgent.urgency_score != null && (
                  <UrgencyBadge score={latestUrgent.urgency_score} label={latestUrgent.urgency_label} />
                )}
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute bottom-8 right-3 z-[500] hidden rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-brand-dark shadow-md lg:inline-flex lg:items-center lg:gap-1">
          Open the map
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const reportsQuery = useQuery({ queryKey: ["reports"], queryFn: ({ signal }) => getReports(signal), refetchInterval: 15_000 });
  const statsQuery = useQuery({ queryKey: ["report-stats"], queryFn: ({ signal }) => getReportStats(signal), refetchInterval: 15_000 });
  const metaQuery = useQuery({ queryKey: ["meta"], queryFn: ({ signal }) => getMeta(signal), staleTime: 5 * 60_000 });

  const reports = reportsQuery.data ?? [];
  const stats = statsQuery.data;
  const recent = reports.slice(0, 3);
  const apiDown = reportsQuery.isError && statsQuery.isError;

  return (
    <div className="overflow-x-clip">
      {/* ---------------- Hero ---------------- */}
      <section className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[560px] water-grid opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-14 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:px-8 lg:pb-20 lg:pt-20">
          <div className="animate-fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#bfe0dd] bg-white/75 px-3.5 py-1.5 text-xs font-bold text-brand-dark shadow-[0_8px_20px_-16px_rgba(14,127,120,0.9)] backdrop-blur">
              <Droplets className="size-3.5" aria-hidden="true" />
              Karachi water &amp; rain watch
              <span className="ml-0.5 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                Pilot demo
              </span>
            </p>

            <h1 className="text-balance mt-6 text-[2.65rem] font-extrabold leading-[0.98] tracking-[-0.045em] text-ink sm:text-6xl lg:text-[4.15rem]">
              Water problems shouldn&apos;t go{" "}
              <span className="relative inline-block whitespace-nowrap text-brand">
                unnoticed
                <svg
                  className="absolute -bottom-1.5 left-0 h-3 w-full text-aqua"
                  viewBox="0 0 220 12"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M2 8.5C40 2.5 78 2.5 110 6.5C142 10.5 180 9.5 218 4" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>{" "}
              — or unfixed.
            </h1>

            <p className="mt-6 max-w-xl text-[1.02rem] leading-relaxed text-muted sm:text-lg">
              One platform with two civic tools: report leaks, flooded streets and dry taps to a tracked repair map,
              and join the water-tanker queue from your phone.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/report" className="btn btn-primary btn-lg">
                <Plus className="size-[1.15rem]" aria-hidden="true" />
                Report an issue
              </Link>
              <Link href="/map" className="btn btn-ghost btn-lg">
                <MapIcon className="size-[1.15rem]" aria-hidden="true" />
                Explore live map
              </Link>
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-sm text-ink-soft">
              {["No sign-up needed", "AI urgency rating with a reason", "Live status timeline"].map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-brand" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>

            {apiDown && (
              <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322]">
                <span>Live data is not loading right now. The map and forms will work once the API is reachable.</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { reportsQuery.refetch(); statsQuery.refetch(); }}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}
          </div>

          <div className="animate-fade-up [animation-delay:120ms]">
            {reportsQuery.isPending ? (
              <div className="card p-3">
                <div className="skeleton grid h-[330px] place-items-center rounded-[1.2rem] text-xs font-semibold text-muted sm:h-[420px]">
                  Loading live Karachi map…
                </div>
              </div>
            ) : (
              <HeroMap reports={reports} total={stats?.total ?? reports.length} />
            )}
            <p className="mt-3 flex items-center justify-between px-1 text-xs text-muted">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-3.5" aria-hidden="true" />
                Covering Karachi — tap the map to explore every report.
              </span>
              {metaQuery.data && !metaQuery.data.ai_enabled && (
                <span className="hidden sm:inline">AI key not set — using smart estimates</span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* ---------------- Stats ---------------- */}
      <section aria-label="Pilot report statistics" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-xs text-muted">
          <p>
            <strong className="font-semibold text-ink-soft">Pilot demo</strong> · seeded example reports plus live
            submissions. Statuses are updated by the response team.
          </p>
          {reportsQuery.dataUpdatedAt > 0 && (
            <p className="tabular-nums">
              Last updated{" "}
              {new Date(reportsQuery.dataUpdatedAt).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" })}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {STAT_CARDS.map((card) => {
            const value = stats?.[card.key];
            return (
              <div key={card.key} className="card relative overflow-hidden p-5 sm:p-6">
                <span className={cn("absolute inset-y-0 left-0 w-1.5", card.bar)} aria-hidden="true" />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[0.7rem] font-bold uppercase tracking-[0.12em] text-muted">{card.label}</p>
                  <span className={cn("grid size-8 place-items-center rounded-xl text-sm font-extrabold", card.tint)} aria-hidden="true">
                    {value ?? "–"}
                  </span>
                </div>
                <p className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
                  {statsQuery.isPending ? <span className="skeleton inline-block h-9 w-16 rounded-lg align-middle" /> : (value ?? "–")}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {card.key === "total"
                    ? "Seeded examples and live citizen reports"
                    : card.key === "new"
                      ? "Waiting for the response team"
                      : card.key === "in_progress"
                        ? "Response team has started work"
                        : "Closed by the response team with a note"}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <div className="max-w-2xl">
          <span className="eyebrow">How it works</span>
          <h2 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.6rem] sm:leading-[1.05]">
            From a photo on your phone to a fixed street.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted">
            No forms in triplicate, no call centre queue. Paani Alert keeps the report short for you and the follow-up
            visible for everyone.
          </p>
        </div>

        <div className="relative mt-10 grid gap-4 md:grid-cols-3 md:gap-5">
          <div className="pointer-events-none absolute left-[16%] right-[16%] top-[3.4rem] hidden border-t-2 border-dashed border-[#bcdcd9] md:block" aria-hidden="true" />
          {STEPS.map((step) => (
            <article key={step.n} className="card relative p-6 sm:p-7">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#e4f3f2] to-[#cdebe8] text-brand-dark shadow-inner">
                  <step.icon className="size-5.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-sm font-bold tracking-widest text-[#9fbdbb]">{step.n}</span>
              </div>
              <h3 className="mt-5 text-lg font-extrabold tracking-tight text-ink">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#cfe7e4] bg-[#eff9f8] px-5 py-4 text-sm text-ink-soft sm:flex-row sm:items-start">
          <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-white px-3 py-1 text-xs font-bold text-brand-dark shadow-sm">
            <Sparkles className="size-3.5" aria-hidden="true" />
            AI, explained
          </span>
          <p className="leading-relaxed">
            Gemini receives only the photo, problem type and optional note. It suggests urgency from{" "}
            <strong>1 (minor)</strong> to <strong>5 (critical)</strong> with a short reason. The score is advisory, not
            a verified emergency assessment — the response team can act on any report and closes it with a note. If
            Gemini is unavailable, a rule-based estimate is shown instead so reporting never breaks.
          </p>
        </div>
      </section>

      {/* ---------------- Recent reports ---------------- */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="eyebrow">Latest from the city</span>
            <h2 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.4rem]">
              Recent reports
            </h2>
          </div>
          <Link href="/map" className="btn btn-ghost btn-sm">
            View all on the map
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {reportsQuery.isPending &&
            [0, 1, 2].map((item) => (
              <div key={item} className="card overflow-hidden p-0">
                <div className="skeleton h-44 w-full" />
                <div className="space-y-2 p-5">
                  <div className="skeleton h-4 w-2/3 rounded-full" />
                  <div className="skeleton h-3 w-1/2 rounded-full" />
                </div>
              </div>
            ))}

          {recent.map((report) => (
            <Link
              key={report.id}
              href={`/map?report=${report.id}`}
              className="card group overflow-hidden p-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_50px_-32px_rgba(7,42,51,0.55)]"
            >
              <div className="relative h-44 overflow-hidden bg-[#dcebea]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={assetUrl(report.photo_url)}
                  alt={`${TYPE_LABEL[report.type]} at ${report.address ?? "Karachi"}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/45 via-transparent to-transparent" aria-hidden="true" />
                <div className="absolute left-3 top-3 flex gap-2">
                  <StatusPill status={report.status} className="bg-white/95 shadow-sm" />
                </div>
                {report.urgency_score != null && (
                  <div className="absolute right-3 top-3">
                    <UrgencyBadge score={report.urgency_score} label={report.urgency_label} className="bg-white/95 shadow-sm" />
                  </div>
                )}
                <p className="absolute bottom-3 left-4 right-4 text-sm font-bold text-white drop-shadow-sm">
                  {TYPE_LABEL[report.type]}
                </p>
              </div>
              <div className="p-5">
                <p className="flex items-start gap-1.5 text-sm font-semibold text-ink">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                  <span className="line-clamp-1">{report.address || formatCoords(report.lat, report.lng)}</span>
                </p>
                {report.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{report.description}</p>}
                <p className="mt-3 flex items-center justify-between text-xs text-muted">
                  <span>{timeAgo(report.created_at)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-brand-dark">
                    View details
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------------- Features ---------------- */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <span className="eyebrow">Built for the street</span>
            <h2 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.5rem] sm:leading-[1.06]">
              Civic reporting that works on a busy Karachi road.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted">
              Big touch targets, honest status labels and no dead ends. If GPS is denied, you can place the pin
              yourself. If the network drops, the app tells you and lets you retry.
            </p>
            <Link href="/report" className="btn btn-ink mt-7">
              <Camera className="size-4" aria-hidden="true" />
              Try reporting an issue
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <article key={feature.title} className="card p-6">
                <span className={cn("grid size-11 place-items-center rounded-2xl", feature.tint)}>
                  <feature.icon className="size-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-extrabold tracking-tight text-ink">{feature.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{feature.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Tanker CTA ---------------- */}
      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 sm:pt-28 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-6 py-10 text-white sm:px-10 sm:py-12 lg:px-14">
          <div className="pointer-events-none absolute inset-0 water-grid opacity-[0.18]" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-24 -top-28 size-[26rem] rounded-full bg-gradient-to-br from-aqua/35 via-brand/20 to-transparent blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-36 left-1/3 size-[22rem] rounded-full bg-brand/30 blur-3xl" aria-hidden="true" />

          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#a9ece7]">
                <Truck className="size-3.5" aria-hidden="true" />
                Water tanker queue
              </span>
              <h2 className="text-balance mt-4 text-3xl font-extrabold tracking-[-0.035em] sm:text-[2.5rem] sm:leading-[1.05]">
                Need a tanker? Join the queue from your phone.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-white/70">
                Send one request, get a token number instantly, and watch your live position and estimated wait — no
                repeated phone calls to the tanker operator.
              </p>
              <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/75">
                {["Live queue position", "Estimated arrival window", "Admin dispatch updates"].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-[#7fe3df]" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row lg:flex-col">
              <Link href="/tanker" className="btn btn-white btn-lg">
                <Truck className="size-[1.1rem]" aria-hidden="true" />
                Request a tanker
              </Link>
              <Link href="/map" className="btn btn-lg border border-white/20 bg-white/5 text-white hover:bg-white/10">
                <MapIcon className="size-[1.1rem]" aria-hidden="true" />
                See what&apos;s reported
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
