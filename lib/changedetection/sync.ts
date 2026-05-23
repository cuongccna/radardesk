import { getChangedetectionClient } from "@/lib/changedetection/client";

export const CHANGEDETECTION_PROVIDER = "changedetection";

export type ExternalWatchMapping = {
  externalProvider: typeof CHANGEDETECTION_PROVIDER;
  externalWatchId: string;
};

type CreateExternalWatchInput = {
  name: string;
  url: string;
};

type ExternalWatchMonitor = {
  id: string;
  name: string;
  externalProvider: string | null;
  externalWatchId: string | null;
};

export async function createExternalWatchForMonitor(
  input: CreateExternalWatchInput,
): Promise<ExternalWatchMapping | null> {
  const client = getChangedetectionClient();
  if (!client.isEnabled()) {
    return null;
  }

  const watch = await client.createWatch({
    title: input.name,
    url: input.url,
    tags: ["radardesk"],
  });

  return {
    externalProvider: CHANGEDETECTION_PROVIDER,
    externalWatchId: watch.uuid,
  };
}

export async function deleteExternalWatchForMonitor(monitor: ExternalWatchMonitor) {
  if (monitor.externalProvider !== CHANGEDETECTION_PROVIDER || !monitor.externalWatchId) {
    return;
  }

  const client = getChangedetectionClient();
  if (!client.isEnabled()) {
    return;
  }

  try {
    await client.deleteWatch(monitor.externalWatchId);
  } catch (error) {
    console.error(
      `[changedetection.io] Could not delete external watch ${monitor.externalWatchId} for monitor ${monitor.id} (${monitor.name}).`,
      error,
    );
  }
}
