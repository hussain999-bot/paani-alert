import type { Metadata } from "next";
import { Suspense } from "react";
import MapExplorer from "./map-explorer";

export const metadata: Metadata = {
  title: "Live map",
  description: "See every water report in Karachi on a live map — new, in progress and fixed.",
};

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="skeleton h-10 w-64 rounded-xl" />
          <div className="mt-6 grid gap-4 lg:grid-cols-[24rem_1fr]">
            <div className="skeleton h-[70vh] rounded-[1.35rem]" />
            <div className="skeleton h-[70vh] rounded-[1.35rem]" />
          </div>
        </div>
      }
    >
      <MapExplorer />
    </Suspense>
  );
}
