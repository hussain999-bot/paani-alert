import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-[0.8rem] bg-gradient-to-br from-[#129a90] via-[#0e7f78] to-[#072a33] text-white shadow-[0_8px_18px_-8px_rgba(14,127,120,0.9)]",
        className,
      )}
    >
      <svg viewBox="0 0 32 32" className="size-6" fill="none" aria-hidden="true">
        <path
          d="M16 4.6c3.9 4.9 7.2 8.9 7.2 12.9a7.2 7.2 0 1 1-14.4 0c0-4 3.3-8 7.2-12.9Z"
          fill="currentColor"
          fillOpacity="0.94"
        />
        <path
          d="M11.3 18.2c1.4 1.5 3 2.2 4.9 2.2 1.6 0 3-.4 4.4-1.4"
          stroke="#0a625d"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <circle cx="13.4" cy="15.3" r="1.15" fill="#0a625d" fillOpacity="0.8" />
      </svg>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 h-2 bg-white/15" />
    </span>
  );
}

export function Logo({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className="group inline-flex items-center gap-2.5" aria-label="Paani Alert home">
      <LogoMark className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className={cn("text-[1.05rem] font-extrabold tracking-tight", light ? "text-white" : "text-ink")}>
            Paani<span className={light ? "text-[#7fe3df]" : "text-brand"}>Alert</span>
          </span>
          <span className={cn("mt-1 text-[0.62rem] font-semibold uppercase tracking-[0.16em]", light ? "text-white/50" : "text-muted")}>
            Karachi water watch
          </span>
        </span>
      )}
    </Link>
  );
}
