"use client";

import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";
import type { ReportMapProps } from "./types";

const LeafletReportMap = dynamic(() => import("./leaflet-report-map"), {
  ssr: false,
  loading: () => (
    <div className="relative grid h-full min-h-[220px] w-full place-items-center overflow-hidden bg-[#dcebea]">
      <div className="water-grid absolute inset-0 opacity-70" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-2 text-brand-dark">
        <span className="grid size-11 place-items-center rounded-full bg-white/85 shadow-sm">
          <MapPin className="size-5" aria-hidden="true" />
        </span>
        <span className="text-xs font-semibold tracking-wide text-ink/60">Loading Karachi map…</span>
      </div>
    </div>
  ),
});

export default function ReportMap(props: ReportMapProps) {
  return <LeafletReportMap {...props} />;
}
