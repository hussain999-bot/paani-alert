import type { Metadata } from "next";
import ReportForm from "@/components/report-form";

export const metadata: Metadata = {
  title: "Report an issue",
  description: "Report a water leak, flooded street, no water supply or overflowing water in Karachi with a photo and location.",
};

export default function ReportPage() {
  return <ReportForm />;
}
