"use client";

import { Menu, Plus, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/map", label: "Live map" },
  { href: "/tanker", label: "Tanker queue" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Logo />

        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main navigation">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "rounded-full px-3.5 py-2 text-sm font-medium transition-colors",
                isActive(item.href)
                  ? "bg-[#e4f3f2] text-ink"
                  : "text-muted hover:bg-[#eef5f4] hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/report" className="btn btn-primary btn-sm hidden sm:inline-flex">
            <Plus className="size-4" aria-hidden="true" />
            Report an issue
          </Link>
          <button
            type="button"
            className="grid size-10 place-items-center rounded-full border border-line bg-white text-ink transition-colors hover:bg-mist md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-nav" className="border-t border-line bg-white px-4 pb-5 pt-3 shadow-[0_24px_40px_-30px_rgba(7,42,51,0.6)] md:hidden">
          <nav className="flex flex-col" aria-label="Mobile navigation">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-xl px-3.5 py-3 text-[0.95rem] font-medium",
                  isActive(item.href) ? "bg-[#e4f3f2] text-ink" : "text-muted hover:bg-mist hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <Link href="/report" onClick={() => setOpen(false)} className="btn btn-primary mt-3 w-full">
            <Plus className="size-4" aria-hidden="true" />
            Report an issue
          </Link>
        </div>
      )}
    </header>
  );
}
