import { STATUS_LABEL, STATUS_STYLE, TANKER_STATUS_LABEL, TANKER_STATUS_STYLE, urgencyLabel, urgencyTone } from "@/lib/format";
import type { ReportStatus, TankerStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function StatusPill({ status, className }: { status: ReportStatus; className?: string }) {
  const dot =
    status === "new" ? "bg-[#e8503a]" : status === "in_progress" ? "bg-[#e69a1a]" : "bg-[#16a36a]";
  return (
    <span className={cn("chip", STATUS_STYLE[status], className)}>
      <span className={cn("size-1.5 rounded-full", dot)} aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function TankerStatusPill({ status, className }: { status: TankerStatus; className?: string }) {
  return <span className={cn("chip", TANKER_STATUS_STYLE[status], className)}>{TANKER_STATUS_LABEL[status]}</span>;
}

export function UrgencyBadge({
  score,
  label,
  className,
}: {
  score: number | null | undefined;
  label?: string | null;
  className?: string;
}) {
  const tone = urgencyTone(score);
  return (
    <span className={cn("chip", tone.className, className)}>
      <span className={cn("h-1.5 w-3 rounded-full", tone.bar)} aria-hidden="true" />
      {score != null ? `${urgencyLabel(score, label)} · ${score}/5` : "Rating…"}
    </span>
  );
}
