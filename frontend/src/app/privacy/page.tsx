import type { Metadata } from "next";
import { Camera, Database, ExternalLink, ShieldCheck, Sparkles, Truck } from "lucide-react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy & data",
  description: "What Paani Alert collects, what is shown publicly, how Gemini uses report photos, and how to request removal.",
};

const SECTIONS = [
  {
    icon: Camera,
    title: "When you report a water problem",
    intro: "You do not need an account, and we do not ask for your name or phone number.",
    items: [
      "Your photo and pin appear publicly on the live map and report pages.",
      "Every uploaded photo is resized and re-encoded as a new JPEG on our server, which strips GPS and other camera metadata before storage.",
      "The problem type and optional note are shown publicly, so do not include private details.",
      "The pin and optional address are shown publicly. Address lookup uses OpenStreetMap's Nominatim service.",
    ],
  },
  {
    icon: Truck,
    title: "When you request a water tanker",
    intro: "Tanker requests are used to organise the queue and dispatch a tanker.",
    items: [
      "Your name, phone number, delivery address, optional notes and optional GPS are shared only with the Paani Alert response team for dispatch. They are not shown on the public status page.",
      "Your public status page shows only your request number, token, queue position, status and timestamps. Anyone with its link can view that queue status, so share it carefully.",
      "Your browser stores the latest request ID locally so you can reopen your status page on that device.",
    ],
  },
  {
    icon: Sparkles,
    title: "AI urgency rating",
    intro: "Gemini is used only to suggest how urgent a report looks.",
    items: [
      "Gemini receives the uploaded photo, the problem type and the optional note — nothing else from the report.",
      "The score and short reason are shown alongside the report as an advisory estimate, not a verified emergency assessment.",
      "The response team decides the actual status and posts every timeline update.",
      "If Gemini is unavailable or not configured, a rule-based estimate is shown instead.",
      "Gemini is a third-party service provided by Google; its handling of API requests is governed by Google's terms.",
    ],
  },
  {
    icon: Database,
    title: "Storage, cookies and retention",
    intro: "Paani Alert is a civic prototype and pilot demo.",
    items: [
      "Reports, tanker requests and photos are stored in Supabase (PostgreSQL database and Storage). The app is hosted on Vercel.",
      "Seeded sample reports and photos are illustrative demo content.",
      "Paani Alert does not use sign-up accounts or advertising trackers. The admin login is kept in your browser tab's session storage and cleared when the tab is closed.",
      "Pilot data is kept while the project runs. To request removal of a report, tanker request or photo, contact the project team.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <span className="eyebrow">
        <ShieldCheck className="size-3.5" aria-hidden="true" />
        Privacy &amp; data
      </span>
      <h1 className="text-balance mt-3 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[2.6rem] sm:leading-[1.05]">
        What you share — and who can see it
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
        Paani Alert is a civic prototype for Karachi. Reports are public by design so residents and crews see the same
        picture. Here is a plain-language summary of what is collected, what is public and how to ask for removal.
      </p>
      <p className="mt-2 text-xs text-muted">Last updated: 26 December 2026</p>

      <div className="mt-8 space-y-4">
        {SECTIONS.map((section) => (
          <section key={section.title} className="card p-5 sm:p-7">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#e4f3f2] text-brand-dark">
                <section.icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-ink">{section.title}</h2>
                <p className="mt-0.5 text-sm text-muted">{section.intro}</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5 pl-1 text-sm leading-relaxed text-ink-soft">
              {section.items.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-4 rounded-2xl border border-[#cfe7e4] bg-[#eff9f8] px-5 py-4 text-sm leading-relaxed text-ink-soft">
        <strong className="font-bold text-ink">Need something removed?</strong> Open an issue on the project repository
        with the report number or tanker token (never post personal details publicly), and the team can delete the
        record and its photo.{" "}
        <a
          href="https://github.com/hussain999-bot/paani-alert/issues"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-brand-dark underline underline-offset-2 hover:text-brand"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
          Project issues
        </a>
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/report" className="btn btn-primary btn-sm">
          <Camera className="size-4" aria-hidden="true" />
          Report an issue
        </Link>
        <Link href="/" className="btn btn-ghost btn-sm">
          Back to home
        </Link>
      </div>
    </div>
  );
}
