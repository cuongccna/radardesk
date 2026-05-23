import { type CrawledPage } from "@/lib/crawler/fetchPage";
import { getChangedetectionClient } from "@/lib/changedetection/client";
import { CHANGEDETECTION_PROVIDER } from "@/lib/changedetection/sync";

type ChangedetectionSourceMonitor = {
  name: string;
  url: string;
  externalProvider?: string | null;
  externalWatchId?: string | null;
};

export function shouldUseChangedetectionSnapshotSource(monitor: ChangedetectionSourceMonitor) {
  return (
    process.env.CHANGEDETECTION_RUN_SOURCE === "snapshot" &&
    monitor.externalProvider === CHANGEDETECTION_PROVIDER &&
    Boolean(monitor.externalWatchId)
  );
}

export async function fetchChangedetectionSnapshotPage(
  monitor: ChangedetectionSourceMonitor,
): Promise<CrawledPage> {
  if (!monitor.externalWatchId) {
    throw new Error("Monitor is missing externalWatchId for changedetection.io snapshot source.");
  }

  const client = getChangedetectionClient();
  await client.triggerWatch(monitor.externalWatchId);
  const snapshotText = await client.getSnapshot(monitor.externalWatchId, "latest");

  return {
    url: monitor.url,
    title: monitor.name,
    rawContent: snapshotText,
    markdownContent: snapshotText,
    fetchedAt: new Date(),
  };
}
