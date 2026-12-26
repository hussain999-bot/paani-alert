import type { Metadata } from "next";
import AdminDashboard from "@/components/admin-dashboard";

export const metadata: Metadata = {
  title: "Admin dashboard",
  description: "Operations dashboard for Paani Alert — update report statuses and manage the water tanker queue.",
};

export default function AdminPage() {
  return <AdminDashboard />;
}
