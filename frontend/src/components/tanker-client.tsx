"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  Copy,
  Link2,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Phone,
  RefreshCw,
  Share2,
  Timer,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { TankerStatusPill } from "@/components/report-badges";
import { ApiError, createTankerRequest, getMeta, getTanker } from "@/lib/api";
import { TANKER_STATUS_LABEL, formatCoords, formatDateTime, formatMinutes } from "@/lib/format";
import { getBrowserPosition, isInKarachi, reverseGeocode } from "@/lib/geo";
import type { TankerQueue } from "@/lib/types";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "paani_tanker_id";

const STEPS: { key: "requested" | "dispatched" | "delivered"; label: string; blurb: string }[] = [
  { key: "requested", label: "Requested", blurb: "Token issued" },
  { key: "dispatched", label: "Dispatched", blurb: "Tanker on the way" },
  { key: "delivered", label: "Delivered", blurb: "Water received" },
];

function stepState(data: TankerQueue): ("done" | "current" | "todo")[] {
  if (data.status === "queued") return ["done", "todo", "todo"];
  if (data.status === "dispatched") return ["done", "done", "todo"];
  if (data.status === "delivered") return ["done", "done", "done"];
  return ["done", "todo", "todo"];
}

function QueueStepper({ data }: { data: TankerQueue }) {
  const states = stepState(data);
  return (
    <ol className="mt-6 grid grid-cols-3 gap-2">
      {STEPS.map((step, index) => {
        const state = states[index];
        const active = step.key === "requested" ? data.status === "queued" : step.key === data.status;
        return (
          <li key={step.key} className="relative">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "relative z-10 grid size-8 shrink-0 place-items-center rounded-full text-xs font-extrabold transition-colors",
                  state === "done"
                    ? "bg-brand text-white"
                    : active
                      ? "bg-amber text-white"
                      : "border border-line bg-mist text-muted",
                )}
              >
                {state === "done" ? <Check className="size-4" aria-hidden="true" /> : index + 1}
              </span>
              {index < STEPS.length - 1 && (
                <span
                  className={cn("h-1 flex-1 rounded-full", states[index + 1] === "done" || state === "done" ? "bg-brand" : "bg-line")}
                  aria-hidden="true"
                />
              )}
            </div>
            <p className={cn("mt-2 text-xs font-bold sm:text-sm", state === "todo" && data.status !== "cancelled" ? "text-muted" : "text-ink")}>
              {step.label}
            </p>
            <p className="mt-0.5 hidden text-[11px] text-muted sm:block">{step.blurb}</p>
          </li>
        );
      })}
    </ol>
  );
}

function StatBox({ label, value, hint, icon: Icon }: { label: string; value: string; hint: string; icon: typeof Timer }) {
  return (
    <div className="rounded-2xl border border-line bg-mist/50 p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
        <Icon className="size-3.5 text-brand" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
    </div>
  );
}

/* ============================== Status view ============================== */

function TankerStatusView({
  data,
  id,
  isFetching,
  onRefresh,
  onReset,
}: {
  data: TankerQueue;
  id: number;
  isFetching: boolean;
  onRefresh: () => void;
  onReset: () => void;
}) {
  const metaQuery = useQuery({ queryKey: ["meta"], queryFn: ({ signal }) => getMeta(signal), staleTime: 5 * 60_000 });
  const avgMinutes = metaQuery.data?.avg_minutes_per_tanker ?? 25;

  const headline =
    data.status === "queued"
      ? data.position === 1
        ? "You're next in line!"
        : `You're #${data.position ?? "–"} in the queue`
      : data.status === "dispatched"
        ? "Your tanker is on the way"
        : data.status === "delivered"
          ? "Tanker delivered — enjoy!"
          : "This request was cancelled";

  const subline =
    data.status === "queued"
      ? data.position === 1
        ? "Stay nearby — your tanker is at the front of the queue."
        : `${data.ahead} ${data.ahead === 1 ? "request" : "requests"} ahead of you. This page updates automatically.`
      : data.status === "dispatched"
        ? `A tanker has been dispatched to ${data.address}.`
        : data.status === "delivered"
          ? `Water was delivered to ${data.address}. Thanks for using Paani Alert.`
          : "Contact your local tanker operator if you still need water, or send a new request.";

  const copyLink = async () => {
    const url = `${window.location.origin}/tanker?id=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Status link copied — open it on any phone to follow this request.");
    } catch {
      toast.error("Couldn't copy the link. You can copy it from the address bar.");
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="animate-fade-up card overflow-hidden">
        {/* Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0e7f78] via-[#0b6b66] to-[#072a33] px-5 py-8 text-white sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute inset-0 water-grid opacity-20" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-aqua/30 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex size-28 shrink-0 flex-col items-center justify-center rounded-[1.75rem] border border-white/20 bg-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-sm sm:size-32">
              <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a9ece7]">Token</span>
              <span className="mt-0.5 text-4xl font-extrabold tracking-tight sm:text-5xl">#{data.token}</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold text-[#a9ece7]">
                  <Truck className="size-3.5" aria-hidden="true" />
                  Water tanker request
                </span>
                <TankerStatusPill status={data.status} className="bg-white/95" />
              </div>
              <h1 className="mt-3 text-2xl font-extrabold tracking-[-0.03em] sm:text-[2.1rem] sm:leading-tight">{headline}</h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/75">{subline}</p>
            </div>
          </div>

          <div className="relative mt-8 rounded-2xl border border-white/12 bg-white/[0.07] px-4 pb-4 pt-2 backdrop-blur-sm sm:px-5">
            <QueueStepper data={data} />
          </div>
        </div>

        {data.status === "cancelled" && (
          <div className="mx-5 mt-5 flex items-start gap-2.5 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322] sm:mx-8">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>This request was cancelled before delivery. You can send a new request any time.</span>
          </div>
        )}

        {/* Body */}
        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="grid grid-cols-2 gap-3">
              {data.status === "queued" ? (
                <>
                  <StatBox
                    label="Queue position"
                    value={`#${data.position ?? "–"}`}
                    hint={data.queue_length === 1 ? "You're the only one waiting" : `of ${data.queue_length} waiting`}
                    icon={UserRound}
                  />
                  <StatBox
                    label="Ahead of you"
                    value={`${data.ahead}`}
                    hint={data.ahead === 0 ? "You're first in line" : `${data.ahead} ${data.ahead === 1 ? "request" : "requests"} to dispatch first`}
                    icon={Clock}
                  />
                  <StatBox
                    label="Estimated arrival"
                    value={formatMinutes(data.eta_minutes)}
                    hint={`Based on ~${avgMinutes} min per tanker`}
                    icon={Timer}
                  />
                  <StatBox label="Token number" value={`#${data.token}`} hint="Keep this for reference" icon={Truck} />
                </>
              ) : (
                <>
                  <StatBox
                    label="Requested"
                    value={formatDateTime(data.created_at).split(",")[1]?.trim() || "—"}
                    hint="Token issued"
                    icon={Clock}
                  />
                  <StatBox
                    label="Dispatched"
                    value={data.dispatched_at ? formatDateTime(data.dispatched_at).split(",")[1]?.trim() || "Yes" : "—"}
                    hint={data.dispatched_at ? "Tanker left for your address" : "Not yet dispatched"}
                    icon={Truck}
                  />
                  <StatBox
                    label="Delivered"
                    value={data.delivered_at ? formatDateTime(data.delivered_at).split(",")[1]?.trim() || "Yes" : "—"}
                    hint={data.delivered_at ? "Water delivered" : "Pending delivery"}
                    icon={CheckCircle2}
                  />
                  <StatBox label="Token number" value={`#${data.token}`} hint="Keep this for reference" icon={UserRound} />
                </>
              )}
            </div>

            {data.status === "queued" && (
              <p className="mt-4 flex items-start gap-2 rounded-2xl bg-[#eff9f8] px-4 py-3 text-xs leading-relaxed text-ink-soft">
                <Timer className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                <span>
                  Arrival is an estimate based on about <strong>{avgMinutes} minutes per tanker</strong>. Traffic and
                  tanker availability can change it — your position updates automatically every few seconds.
                </span>
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-soft btn-sm" onClick={onRefresh} disabled={isFetching}>
                <RefreshCw className={cn("size-3.5", isFetching && "animate-spin")} aria-hidden="true" />
                {isFetching ? "Refreshing…" : "Refresh now"}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyLink()}>
                <Link2 className="size-3.5" aria-hidden="true" />
                Copy status link
              </button>
              <Link href="/report" className="btn btn-ghost btn-sm">
                Report a water problem
              </Link>
            </div>
          </div>

          {/* Details card */}
          <aside className="rounded-2xl border border-line bg-mist/50 p-5">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Request details</p>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div>
                <dt className="text-xs text-muted">Requested by</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                  <UserRound className="size-3.5 text-brand" aria-hidden="true" />
                  {data.name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Delivery address</dt>
                <dd className="mt-0.5 flex items-start gap-1.5 font-semibold text-ink">
                  <MapPin className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                  <span>
                    {data.address}
                    {data.lat != null && data.lng != null && (
                      <span className="mt-0.5 block text-xs font-normal text-muted">{formatCoords(data.lat, data.lng)}</span>
                    )}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Phone</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-ink">
                  <Phone className="size-3.5 text-brand" aria-hidden="true" />
                  {data.phone}
                </dd>
              </div>
              {data.notes && (
                <div>
                  <dt className="text-xs text-muted">Notes</dt>
                  <dd className="mt-0.5 leading-relaxed text-ink-soft">{data.notes}</dd>
                </div>
              )}
              <div className="border-t border-line pt-3.5">
                <dt className="text-xs text-muted">Last updated</dt>
                <dd className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-ink-soft">
                  <span className="relative flex size-1.5">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" />
                    <span className="relative inline-flex size-1.5 rounded-full bg-brand" />
                  </span>
                  {formatDateTime(data.updated_at)} · {TANKER_STATUS_LABEL[data.status]}
                </dd>
              </div>
            </dl>
            <button type="button" className="btn btn-ghost btn-sm mt-5 w-full" onClick={onReset}>
              <Share2 className="size-3.5" aria-hidden="true" />
              Start a new request
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}

/* =============================== Main ================================== */

export default function TankerClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialId = Number(searchParams.get("id"));
  const [activeId, setActiveId] = useState<number | null>(Number.isFinite(initialId) && initialId > 0 ? initialId : null);
  const [hydrated, setHydrated] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; address?: string; form?: string }>({});
  const [submitting, setSubmitting] = useState(false);

  const metaQuery = useQuery({ queryKey: ["meta"], queryFn: ({ signal }) => getMeta(signal), staleTime: 5 * 60_000 });
  const avgMinutes = metaQuery.data?.avg_minutes_per_tanker ?? 25;

  // Hydrate the saved request id from localStorage after mount (browser-only API).
  useEffect(() => {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY));
    /* eslint-disable react-hooks/set-state-in-effect */
    if (activeId == null && Number.isFinite(saved) && saved > 0) setActiveId(saved);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tankerQuery = useQuery({
    queryKey: ["tanker", activeId],
    queryFn: ({ signal }) => getTanker(activeId!, signal),
    enabled: activeId != null && hydrated,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "delivered" || status === "cancelled" ? false : 5000;
    },
    retry: (failureCount, error) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 0)) return false;
      return failureCount < 1;
    },
  });

  const resetToForm = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setActiveId(null);
    setName("");
    setPhone("");
    setAddress("");
    setNotes("");
    setLocation(null);
    setLocMsg(null);
    setLocError(null);
    setErrors({});
    router.replace("/tanker");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const locateMe = async () => {
    setLocating(true);
    setLocError(null);
    try {
      const position = await getBrowserPosition();
      if (!isInKarachi(position.lat, position.lng)) {
        setLocError("Your location is outside Karachi, so we skipped attaching it. You can still request a tanker by typing your address.");
        return;
      }
      const value = { lat: position.lat, lng: position.lng };
      setLocation(value);
      setLocMsg(`Location attached (${formatCoords(value.lat, value.lng)})`);
      setLocating(false);
      const place = await reverseGeocode(value.lat, value.lng);
      if (place) setAddress((prev) => (prev.trim() ? prev : place));
    } catch (error) {
      setLocError(error instanceof Error ? error.message : "Could not get your location. You can still type your address.");
    } finally {
      setLocating(false);
    }
  };

  const onSubmit = async () => {
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Enter the name the tanker team should ask for.";
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 7) next.phone = "Enter a valid phone number (at least 7 digits).";
    if (address.trim().length < 5) next.address = "Enter your street, block and area so the tanker can find you.";
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Please check the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTankerRequest({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        notes: notes.trim() || null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
      });
      window.localStorage.setItem(STORAGE_KEY, String(created.id));
      queryClient.setQueryData(["tanker", created.id], created);
      setActiveId(created.id);
      router.replace(`/tanker?id=${created.id}`);
      toast.success(`You're in the queue! Token #${created.token} · Position ${created.position ?? "–"}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not send your request. Please try again.";
      setErrors((prev) => ({ ...prev, form: message }));
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  /* ----------------------------- Loading / 404 ----------------------------- */
  if (activeId != null) {
    if (!hydrated || tankerQuery.isPending) {
      return (
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="card overflow-hidden">
            <div className="skeleton h-56 w-full" />
            <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="skeleton h-28 rounded-2xl" />
              ))}
            </div>
          </div>
          <p className="mt-4 text-center text-sm text-muted">Looking up your place in the queue…</p>
        </div>
      );
    }

    if (tankerQuery.isError) {
      const notFound = tankerQuery.error instanceof ApiError && tankerQuery.error.status === 404;
      return (
        <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center sm:px-6">
          <span className="grid size-14 place-items-center rounded-2xl bg-[#fdf1dc] text-[#9a6305]">
            <CircleAlert className="size-7" aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ink">
            {notFound ? "We couldn't find that tanker request" : "Can't load your queue position"}
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            {notFound
              ? "The link may be wrong or the request was removed. You can join the queue with a new request."
              : tankerQuery.error instanceof Error
                ? tankerQuery.error.message
                : "Check your connection and try again."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {!notFound && (
              <button type="button" className="btn btn-primary" onClick={() => tankerQuery.refetch()}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={resetToForm}>
              Start a new request
            </button>
          </div>
        </div>
      );
    }

    const data = tankerQuery.data;
    if (data) {
      return (
        <TankerStatusView
          data={data}
          id={data.id}
          isFetching={tankerQuery.isFetching}
          onRefresh={() => void tankerQuery.refetch()}
          onReset={resetToForm}
        />
      );
    }
  }

  /* ------------------------------- Form view ------------------------------- */
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="max-w-2xl">
        <span className="eyebrow">
          <Truck className="size-3.5" aria-hidden="true" />
          Water tanker queue
        </span>
        <h1 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.6rem] sm:leading-[1.05]">
          Need a tanker? Join the queue from your phone.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          Send one request, get a token number instantly, and watch your place update live. No repeated calls, no
          guessing where the tanker is.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit();
          }}
          className="card p-5 sm:p-7"
        >
          {errors.form && (
            <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322]">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{errors.form}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="t-name" className="field-label">
                Full name
              </label>
              <input
                id="t-name"
                type="text"
                className={cn("input", errors.name && "input-error")}
                placeholder="e.g. Ayesha Siddiqui"
                autoComplete="name"
                maxLength={120}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
              />
              {errors.name && <p className="mt-1.5 text-xs font-medium text-[#b93a27]">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="t-phone" className="field-label">
                Phone number
              </label>
              <input
                id="t-phone"
                type="tel"
                inputMode="tel"
                className={cn("input", errors.phone && "input-error")}
                placeholder="03xx-xxxxxxx"
                autoComplete="tel"
                maxLength={20}
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                }}
              />
              {errors.phone && <p className="mt-1.5 text-xs font-medium text-[#b93a27]">{errors.phone}</p>}
              <p className="mt-1.5 text-[11px] text-muted">Shared only with the dispatch team for this delivery.</p>
            </div>
          </div>

          <div className="mt-4">
            <label htmlFor="t-address" className="field-label">
              Delivery address
            </label>
            <input
              id="t-address"
              type="text"
              className={cn("input", errors.address && "input-error")}
              placeholder="House / building, street, block, area — e.g. House 12, Street 4, Block 13D, Gulshan-e-Iqbal"
              autoComplete="street-address"
              maxLength={400}
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                if (errors.address) setErrors((prev) => ({ ...prev, address: undefined }));
              }}
            />
            {errors.address && <p className="mt-1.5 text-xs font-medium text-[#b93a27]">{errors.address}</p>}
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="t-notes" className="field-label">
                Notes <span className="font-normal text-muted">(optional)</span>
              </label>
            </div>
            <textarea
              id="t-notes"
              className="textarea"
              style={{ minHeight: 84 }}
              rows={2}
              maxLength={400}
              placeholder="e.g. 2,000 gallon tanker for a family building. Gate is on the side street."
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          <div className="mt-5 rounded-2xl border border-line bg-mist/50 p-4">
            <p className="text-sm font-bold text-ink">
              Share your location <span className="font-normal text-muted">(optional, helps dispatch)</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              You can still request a tanker without sharing GPS — your written address is enough.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-soft btn-sm" onClick={() => void locateMe()} disabled={locating}>
                {locating ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <LocateFixed className="size-3.5" aria-hidden="true" />}
                {locating ? "Finding you…" : location ? "Update my location" : "Use my current location"}
              </button>
              {location && (
                <>
                  <span className="chip bg-[#e2f5ec] text-[#0f7a50]">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Attached
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setLocation(null);
                      setLocMsg(null);
                    }}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </>
              )}
            </div>
            {locMsg && !locError && <p className="mt-2 text-xs font-medium text-brand-dark">{locMsg}</p>}
            {locError && (
              <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-[#8e3322]">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {locError}
              </p>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? (
                <>
                  <LoaderCircle className="size-[1.1rem] animate-spin" aria-hidden="true" />
                  Joining the queue…
                </>
              ) : (
                <>
                  Join the queue
                  <ArrowRight className="size-[1.1rem]" aria-hidden="true" />
                </>
              )}
            </button>
            <p className="text-xs leading-relaxed text-muted">
              You&apos;ll get a token and live position immediately. Save the status link to check back later.
            </p>
          </div>
        </form>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="card p-5">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">How the queue works</h2>
            <ol className="mt-4 space-y-3.5 text-sm">
              {[
                { title: "Send a request", body: "You get a token and a place at the back of the queue." },
                { title: "Watch your position", body: "The page polls for updates, so your position and ETA refresh every 5 seconds." },
                { title: "Tanker dispatched", body: "The dispatch team marks your request dispatched when the tanker leaves." },
                { title: "Delivered", body: "The request closes once the water reaches your address." },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#e4f3f2] text-[11px] font-extrabold text-brand-dark">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block font-bold text-ink">{step.title}</span>
                    <span className="text-xs leading-relaxed text-muted">{step.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card p-5">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">Good to know</h2>
            <ul className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-muted">
              <li className="flex gap-2">
                <Timer className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span>
                  Arrival estimates assume about{" "}
                  <strong className="text-ink-soft">{avgMinutes} minutes per tanker</strong> in the queue.
                </span>
              </li>
              <li className="flex gap-2">
                <Copy className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                Your status link works on any device — copy it from the status page.
              </li>
              <li className="flex gap-2">
                <Truck className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
                This is a civic prototype; dispatch is managed by the Paani Alert admin team.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
