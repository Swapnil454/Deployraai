import { redirect } from "next/navigation";

export default function ObservabilityIndexPage() {
  redirect("/dashboard/observability/dashboards");
}
