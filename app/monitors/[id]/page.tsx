import { MonitorDetail } from "@/components/monitors/MonitorDetail";

export default async function MonitorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return <MonitorDetail monitorId={id} />;
}
