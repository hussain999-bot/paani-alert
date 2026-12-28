"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  CloudRain,
  DropletOff,
  Droplets,
  ImagePlus,
  Lightbulb,
  LoaderCircle,
  LocateFixed,
  MapPin,
  RefreshCw,
  ShowerHead,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { LocationMap } from "@/components/map";
import { assetUrl, createReport, getReport } from "@/lib/api";
import { REPORT_TYPES, TYPE_LABEL, formatCoords } from "@/lib/format";
import { getBrowserPosition, isInKarachi, reverseGeocode } from "@/lib/geo";
import { preparePhotoForUpload } from "@/lib/image";
import type { Report, ReportType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { UrgencyBlock } from "./report-detail";

const TYPE_ICONS: Record<ReportType, typeof Droplets> = {
  leak: Droplets,
  flooding: CloudRain,
  no_water: DropletOff,
  overflow: ShowerHead,
};

const MAX_BYTES = 6 * 1024 * 1024;
// Vercel Functions reject request bodies over 4.5 MB before they reach the API.
const MAX_SERVER_UPLOAD_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Errors {
  photo?: string;
  type?: string;
  location?: string;
  form?: string;
}

function fileSizeLabel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ReportForm() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reportType, setReportType] = useState<ReportType | null>(null);
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locMessage, setLocMessage] = useState<string | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<Report | null>(null);

  const liveQuery = useQuery({
    queryKey: ["report", created?.id],
    queryFn: ({ signal }) => getReport(created!.id, signal),
    initialData: created ?? undefined,
    enabled: created !== null,
    refetchInterval: (query) => (query.state.data?.ai_status === "pending" ? 2000 : false),
  });

  const liveReport = created ? (liveQuery.data ?? created) : null;

  /* ----------------------------- Photo ----------------------------- */
  const acceptFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setErrors((prev) => ({ ...prev, photo: "Please choose a JPG, PNG or WEBP photo." }));
      return;
    }
    if (file.size > MAX_BYTES) {
      setErrors((prev) => ({ ...prev, photo: "That photo is larger than 6 MB. Choose a smaller one or take a new photo." }));
      return;
    }
    setErrors((prev) => ({ ...prev, photo: undefined }));
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  };

  const removePhoto = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    acceptFile(event.dataTransfer.files?.[0]);
  };

  /* ---------------------------- Location --------------------------- */
  const fillAddressIfEmpty = async (coords: { lat: number; lng: number }) => {
    const name = await reverseGeocode(coords.lat, coords.lng);
    if (name) setAddress((prev) => (prev.trim() ? prev : name));
  };

  const pickOnMap = (value: { lat: number; lng: number }) => {
    if (!isInKarachi(value.lat, value.lng)) {
      setLocError("Paani Alert currently covers Karachi only. Pick a spot inside the city.");
      return;
    }
    setLocError(null);
    setLocMessage(`Pin set at ${formatCoords(value.lat, value.lng)}`);
    setErrors((prev) => ({ ...prev, location: undefined }));
    setLocation(value);
    void fillAddressIfEmpty(value);
  };

  const locateMe = async () => {
    setLocating(true);
    setLocError(null);
    try {
      const position = await getBrowserPosition();
      if (!isInKarachi(position.lat, position.lng)) {
        setLocError(
          "Your current location is outside Paani Alert's Karachi service area. Tap the map to place the pin where the problem is.",
        );
        return;
      }
      const value = { lat: position.lat, lng: position.lng };
      setLocation(value);
      setErrors((prev) => ({ ...prev, location: undefined }));
      setLocMessage(`Location found (±${Math.round(position.accuracy)} m accuracy)`);
      void fillAddressIfEmpty(value);
    } catch (error) {
      setLocError(error instanceof Error ? error.message : "Could not get your location. Tap the map to place the pin.");
    } finally {
      setLocating(false);
    }
  };

  /* ----------------------------- Submit ---------------------------- */
  const validate = (): Errors => {
    const next: Errors = {};
    if (!photo) next.photo = "Add a photo of the problem so the team can see it.";
    if (!reportType) next.type = "Choose what kind of water problem this is.";
    if (!location) next.location = "Set the location — use your current location or tap the map.";
    return next;
  };

  const onSubmit = async () => {
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error("A few details are missing. Check the highlighted fields.");
      const firstId = next.photo ? "section-photo" : next.type ? "section-type" : "section-location";
      document.getElementById(firstId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!photo || !reportType || !location) return;

    setSubmitting(true);
    try {
      // Large phone photos are resized in the browser so the upload stays small and fast.
      const uploadPhoto = await preparePhotoForUpload(photo);
      if (uploadPhoto.size > MAX_SERVER_UPLOAD_BYTES) {
        throw new Error("This photo couldn't be prepared for upload. Please choose a smaller one.");
      }

      const form = new FormData();
      form.append("type", reportType);
      form.append("description", description.trim());
      form.append("address", address.trim());
      form.append("lat", String(location.lat));
      form.append("lng", String(location.lng));
      form.append("photo", uploadPhoto, uploadPhoto.name || "photo.jpg");

      const report = await createReport(form);
      setCreated(report);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
      void queryClient.invalidateQueries({ queryKey: ["report-stats"] });
      toast.success("Report submitted. Thank you for looking out for Karachi!");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not send the report. Please try again.";
      setErrors((prev) => ({ ...prev, form: message }));
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    removePhoto();
    setCreated(null);
    setReportType(null);
    setDescription("");
    setAddress("");
    setLocation(null);
    setLocMessage(null);
    setLocError(null);
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* --------------------------- Success view ------------------------- */
  if (created && liveReport) {
    const pendingAI = liveReport.urgency_score == null;
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="card animate-fade-up overflow-hidden">
          <div className="relative overflow-hidden bg-gradient-to-br from-[#0e7f78] via-[#0b6b66] to-[#072a33] px-6 py-9 text-white sm:px-9">
            <div className="pointer-events-none absolute inset-0 water-grid opacity-20" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full bg-aqua/30 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                <CheckCircle2 className="size-8 text-[#a9ece7]" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#a9ece7]">Report received</p>
                <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                  Thank you — it&apos;s on the map.
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-white/75">
                  Report <span className="font-mono font-semibold text-white">#PA-{liveReport.id}</span> is now marked{" "}
                  <span className="font-semibold text-white">New</span>. Follow its progress any time on the live map.
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-6 p-5 sm:grid-cols-[1fr_1.1fr] sm:p-8">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#dcebea]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetUrl(liveReport.photo_url)}
                alt={`${TYPE_LABEL[liveReport.type]} you reported`}
                className="h-full w-full object-cover"
              />
              <span className="absolute left-3 top-3 chip bg-white/95 text-ink shadow-sm">{TYPE_LABEL[liveReport.type]}</span>
            </div>

            <div className="flex flex-col gap-4">
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">{TYPE_LABEL[liveReport.type]}</h2>
                <p className="mt-1.5 flex items-start gap-1.5 text-sm text-ink-soft">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                  <span>
                    {liveReport.address || "Pinned on the map"}
                    <span className="block text-xs text-muted">{formatCoords(liveReport.lat, liveReport.lng)}</span>
                  </span>
                </p>
              </div>
              <UrgencyBlock report={liveReport} />
              {pendingAI && (
                <p className="flex items-center gap-2 text-xs text-muted">
                  <LoaderCircle className="size-3.5 animate-spin text-brand" aria-hidden="true" />
                  This update appears automatically — you don&apos;t need to refresh.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-line bg-mist/50 px-5 py-4 sm:px-8">
            <Link href={`/map?report=${liveReport.id}`} className="btn btn-primary">
              Track it on the live map
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/tanker" className="btn btn-ghost">
              Need a water tanker?
            </Link>
            <button type="button" onClick={resetForm} className="btn btn-ghost ml-auto">
              <ImagePlus className="size-4" aria-hidden="true" />
              Report another issue
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ----------------------------- Form view --------------------------- */
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="max-w-2xl">
        <span className="eyebrow">
          <Camera className="size-3.5" aria-hidden="true" />
          Report an issue
        </span>
        <h1 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.6rem] sm:leading-[1.05]">
          Spotted a water problem? Tell us in three quick steps.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
          A photo and a pin are all we need. Your photo and pin will appear publicly on the map, and Gemini will
          suggest an urgency rating (1–5) as a prioritisation aid.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-5 lg:grid-cols-[1fr_19.5rem]">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit();
          }}
          className="space-y-4"
        >
          {errors.form && (
            <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-[#f4c9c0] bg-[#fdf2ef] px-4 py-3 text-sm text-[#8e3322]">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{errors.form}</span>
            </div>
          )}

          {/* Step 1 — Photo */}
          <section id="section-photo" className="card scroll-mt-24 p-5 sm:p-7">
            <div className="flex items-start gap-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-white">1</span>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">Add a photo</h2>
                <p className="mt-0.5 text-sm text-muted">Show the leak, the flooded street or the overflowing water.</p>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#f3e2bf] bg-[#fffaf0] px-3.5 py-3 text-xs leading-relaxed text-ink-soft">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#9a6305]" aria-hidden="true" />
              <span>
                <strong className="font-bold text-ink">Your photo and pin are published on the public map.</strong> GPS
                metadata is stripped on upload, and no account is needed. Please don&apos;t upload private or sensitive
                images.{" "}
                <Link href="/privacy" className="font-semibold text-brand-dark underline underline-offset-2 hover:text-brand">
                  How data is handled
                </Link>
              </span>
            </div>

            <div className="mt-5">
              <input
                ref={fileInputRef}
                id="report-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture={undefined}
                className="sr-only"
                onChange={(event) => {
                  acceptFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />

              {preview ? (
                <div>
                  <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-line bg-[#dcebea]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt="Selected problem photo" className="h-full w-full object-cover" />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/65 to-transparent p-3 pt-10">
                      <span className="truncate rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-ink">
                        {photo?.name} · {photo ? fileSizeLabel(photo.size) : ""}
                      </span>
                      <div className="flex gap-1.5">
                        <button type="button" className="btn btn-white btn-sm" onClick={() => fileInputRef.current?.click()}>
                          <RefreshCw className="size-3.5" aria-hidden="true" />
                          Change
                        </button>
                        <button type="button" className="btn btn-white btn-sm px-2.5" onClick={removePhoto} aria-label="Remove photo">
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                    <Sparkles className="size-3.5 text-brand" aria-hidden="true" />
                    Photo ready. Location metadata is stripped on upload.
                  </p>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Choose or drop a photo"
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-9 text-center transition-colors sm:py-11",
                    dragging
                      ? "border-brand bg-[#e9f7f6]"
                      : errors.photo
                        ? "border-[#f0b3a8] bg-[#fdf5f3] hover:bg-[#fdf0ed]"
                        : "border-[#bcdcd9] bg-mist/50 hover:border-brand hover:bg-[#eef8f7]",
                  )}
                >
                  <span className="grid size-13 place-items-center rounded-2xl bg-white text-brand shadow-sm">
                    <ImagePlus className="size-6" aria-hidden="true" />
                  </span>
                  <p className="mt-3.5 text-sm font-bold text-ink">Take or choose a photo</p>
                  <p className="mt-1 text-xs text-muted">Tap here to open your camera or gallery · JPG, PNG or WEBP up to 6 MB</p>
                  <span className="btn btn-soft btn-sm mt-4" aria-hidden="true">
                    <Camera className="size-3.5" />
                    Choose photo
                  </span>
                </div>
              )}

              {errors.photo && (
                <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#b93a27]">
                  <TriangleAlert className="size-3.5" aria-hidden="true" />
                  {errors.photo}
                </p>
              )}
            </div>
          </section>

          {/* Step 2 — Type */}
          <section id="section-type" className="card scroll-mt-24 p-5 sm:p-7">
            <div className="flex items-start gap-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-white">2</span>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">What&apos;s happening?</h2>
                <p className="mt-0.5 text-sm text-muted">Pick the closest match, then add a sentence if it helps.</p>
              </div>
            </div>

            <div className="mt-5 grid gap-2.5 sm:grid-cols-2" role="group" aria-label="Problem type">
              {REPORT_TYPES.map((item) => {
                const Icon = TYPE_ICONS[item.value];
                const active = reportType === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setReportType(item.value);
                      setErrors((prev) => ({ ...prev, type: undefined }));
                    }}
                    className={cn(
                      "group relative flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200",
                      active
                        ? "border-brand bg-[#eff9f8] shadow-[0_10px_24px_-18px_rgba(14,127,120,0.9)]"
                        : "border-line bg-white hover:-translate-y-0.5 hover:border-[#a9cfcc] hover:shadow-[0_10px_24px_-20px_rgba(7,42,51,0.5)]",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-10 shrink-0 place-items-center rounded-xl transition-colors",
                        active ? "bg-brand text-white" : "bg-mist text-brand-dark group-hover:bg-[#e4f3f2]",
                      )}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-ink">{item.label}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted">{item.blurb}</span>
                    </span>
                    {active && (
                      <CheckCircle2 className="absolute right-3 top-3 size-4 text-brand" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
            {errors.type && (
              <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#b93a27]">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {errors.type}
              </p>
            )}

            <div className="mt-5">
              <div className="flex items-center justify-between">
                <label htmlFor="description" className="field-label">
                  Describe it <span className="font-normal text-muted">(optional)</span>
                </label>
                <span className="text-[11px] text-muted">{description.length}/600</span>
              </div>
              <textarea
                id="description"
                className="textarea"
                maxLength={600}
                rows={3}
                placeholder="e.g. Water has been gushing from a broken pipe since morning. Half the street is flooded."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </section>

          {/* Step 3 — Location */}
          <section id="section-location" className="card scroll-mt-24 p-5 sm:p-7">
            <div className="flex items-start gap-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-white">3</span>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">Where is it?</h2>
                <p className="mt-0.5 text-sm text-muted">Use your current location or tap the map to drop a pin.</p>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-soft btn-sm" onClick={() => void locateMe()} disabled={locating}>
                  {locating ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <LocateFixed className="size-3.5" aria-hidden="true" />}
                  {locating ? "Finding you…" : "Use my current location"}
                </button>
                {location && (
                  <span className="chip bg-[#e2f5ec] text-[#0f7a50]">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Pin set
                  </span>
                )}
                {location && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setLocation(null);
                      setLocMessage(null);
                    }}
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Clear pin
                  </button>
                )}
              </div>

              {locError && (
                <p role="alert" className="flex items-start gap-1.5 rounded-xl border border-[#f4c9c0] bg-[#fdf2ef] px-3 py-2 text-xs font-medium text-[#8e3322]">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  {locError}
                </p>
              )}
              {locMessage && !locError && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-brand-dark">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  {locMessage}
                </p>
              )}

              <LocationMap value={location} onChange={pickOnMap} height={250} />

              <div>
                <label htmlFor="address" className="field-label">
                  Area or landmark <span className="font-normal text-muted">(optional — filled from the pin when possible)</span>
                </label>
                <input
                  id="address"
                  type="text"
                  className="input"
                  maxLength={300}
                  placeholder="e.g. Block 13D, Gulshan-e-Iqbal, near the bakery"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                />
              </div>

              {errors.location && (
                <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-[#b93a27]">
                  <TriangleAlert className="size-3.5" aria-hidden="true" />
                  {errors.location}
                </p>
              )}
            </div>
          </section>

          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? (
                <>
                  <LoaderCircle className="size-[1.1rem] animate-spin" aria-hidden="true" />
                  Sending report…
                </>
              ) : (
                <>
                  Submit report
                  <ArrowRight className="size-[1.1rem]" aria-hidden="true" />
                </>
              )}
            </button>
            <p className="text-xs leading-relaxed text-muted sm:max-w-xs">
              No account needed. By submitting, you confirm this photo and pin can be shown publicly on the map.
            </p>
          </div>
        </form>

        {/* Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="card p-5">
            <span className="grid size-10 place-items-center rounded-2xl bg-[#fdf1dc] text-[#9a6305]">
              <Lightbulb className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3.5 text-base font-extrabold tracking-tight text-ink">What makes a great report</h2>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-muted">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Keep the problem visible in the photo — step back so the scale is clear.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Drop the pin at the exact spot; drag it if the map is slightly off.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                Mention landmarks, how deep the water is, or whether traffic is blocked.
              </li>
            </ul>
          </div>

          <div className="card p-5">
            <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-muted">What happens next</h2>
            <ol className="mt-4 space-y-3.5 text-sm">
              {[
                { status: "New", body: "Your report appears publicly on the map and Gemini adds an advisory urgency rating with a reason.", color: "bg-coral" },
                { status: "In progress", body: "The response team adds a note and marks work underway in the admin dashboard.", color: "bg-amber" },
                { status: "Fixed", body: "The response team closes the report as Fixed once the work is done, with a note on the timeline.", color: "bg-leaf" },
              ].map((step, index) => (
                <li key={step.status} className="flex gap-3">
                  <span className="relative flex flex-col items-center">
                    <span className={cn("mt-1.5 size-2.5 rounded-full", step.color)} aria-hidden="true" />
                    {index < 2 && <span className="mt-1 w-px flex-1 bg-line" aria-hidden="true" />}
                  </span>
                  <span>
                    <span className="block font-bold text-ink">{step.status}</span>
                    <span className="text-xs leading-relaxed text-muted">{step.body}</span>
                  </span>
                </li>
              ))}
            </ol>
            <Link href="/map" className="btn btn-ghost btn-sm mt-5 w-full">
              See the live map
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
