export type ReportType = "leak" | "flooding" | "no_water" | "overflow";
export type ReportStatus = "new" | "in_progress" | "fixed";
export type TankerStatus = "queued" | "dispatched" | "delivered" | "cancelled";

export interface ReportUpdate {
  id: number;
  status: ReportStatus;
  note: string | null;
  created_at: string;
}

export interface Report {
  id: number;
  type: ReportType;
  description: string | null;
  photo_url: string;
  lat: number;
  lng: number;
  address: string | null;
  status: ReportStatus;
  urgency_score: number | null;
  urgency_label: string | null;
  urgency_reason: string | null;
  ai_status: "pending" | "done" | "fallback" | string;
  created_at: string;
  updated_at: string;
  updates: ReportUpdate[];
}

export interface ReportStats {
  total: number;
  new: number;
  in_progress: number;
  fixed: number;
}

/** Public tanker queue state. Contains no personal details. */
export interface TankerPublic {
  id: number;
  token: number;
  status: TankerStatus;
  created_at: string;
  updated_at: string;
  dispatched_at: string | null;
  delivered_at: string | null;
  position: number | null;
  ahead: number;
  queue_length: number;
  eta_minutes: number | null;
}

/** Full tanker request for the authenticated admin dashboard only. */
export interface TankerQueue extends TankerPublic {
  name: string;
  phone: string;
  address: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
}

export interface ApiMeta {
  app_name: string;
  city: string;
  ai_enabled: boolean;
  avg_minutes_per_tanker: number;
  max_upload_mb: number;
}
