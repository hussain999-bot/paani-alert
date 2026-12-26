import type { Report } from "@/lib/types";

export interface ReportMapProps {
  reports: Report[];
  selectedId?: number | null;
  onSelect?: (report: Report) => void;
  interactive?: boolean;
  compact?: boolean;
}
