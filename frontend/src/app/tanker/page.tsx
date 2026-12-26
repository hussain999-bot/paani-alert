import type { Metadata } from "next";
import { Suspense } from "react";
import TankerClient from "@/components/tanker-client";

export const metadata: Metadata = {
  title: "Water tanker queue",
  description: "Request a water tanker in Karachi and track your live place in the queue with an estimated arrival time.",
};

export default function TankerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="skeleton h-10 w-72 rounded-xl" />
          <div className="skeleton mt-6 h-[26rem] rounded-[1.35rem]" />
        </div>
      }
    >
      <TankerClient />
    </Suspense>
  );
}
