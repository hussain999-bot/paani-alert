"use client";

import dynamic from "next/dynamic";
import type { LocationMapProps } from "./location-types";

const LeafletLocationMap = dynamic(() => import("./leaflet-location-map"), {
  ssr: false,
  loading: () => (
    <div className="skeleton grid place-items-center rounded-2xl border border-line text-xs font-semibold text-muted" style={{ height: 260 }}>
      Loading map…
    </div>
  ),
});

export default function LocationMap(props: LocationMapProps) {
  return <LeafletLocationMap {...props} />;
}
