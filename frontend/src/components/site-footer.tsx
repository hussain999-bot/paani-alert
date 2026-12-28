import { Logo } from "@/components/logo";
import Link from "next/link";

const LINKS = [
  { href: "/map", label: "Live map" },
  { href: "/report", label: "Report an issue" },
  { href: "/tanker", label: "Tanker queue" },
  { href: "/admin", label: "Admin dashboard" },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 bg-ink text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr] lg:px-8">
        <div className="max-w-md">
          <Logo light />
          <p className="mt-5 text-sm leading-relaxed">
            A civic companion for Karachi&apos;s water and rain. Report leaks, flooding and dry taps to a tracked repair
            map, and join the water-tanker queue from your phone.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/70">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#7fe3df] opacity-70" />
              <span className="relative inline-flex size-2 rounded-full bg-[#7fe3df]" />
            </span>
            Built for Karachi · Water &amp; rain track
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 text-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/40">Explore</p>
            <ul className="mt-4 space-y-3">
              {LINKS.slice(0, 3).map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/40">For the city</p>
            <ul className="mt-4 space-y-3">
              <li>
                <Link href="/admin" className="transition-colors hover:text-white">
                  Operations dashboard
                </Link>
              </li>
              <li>
                <Link href="/report" className="transition-colors hover:text-white">
                  Add a report
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="transition-colors hover:text-white">
                  Privacy &amp; data
                </Link>
              </li>
              <li>
                <a href="https://www.openstreetmap.org/about" target="_blank" rel="noreferrer" className="transition-colors hover:text-white">
                  Map data: OpenStreetMap
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© 2026 Paani Alert. A civic prototype for Karachi.</p>
          <p>Pilot demo: seeded reports and photos are illustrative; new submissions are stored live.</p>
        </div>
      </div>
    </footer>
  );
}
