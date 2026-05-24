import { createExternalWatchForMonitor } from "@/lib/changedetection/sync";
import { assertPublicHttpUrl } from "@/lib/crawler/publicUrl";
import { normalizePublicHttpUrl } from "@/lib/discovery/validation";
import { isUniqueConstraintError, monitorSelect, normalizeCreateMonitorInput } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

export type CreateMonitorForUserInput = {
  userId: string;
  name: string;
  url: string;
  frequency?: string;
  validateReachable?: boolean;
  isTest?: boolean;
  status?: "ACTIVE" | "PAUSED";
  pauseReason?: "MANUAL" | "PILOT_ISOLATION" | "SOURCE_REVOKED" | null;
};

export async function createMonitorForUser(input: CreateMonitorForUserInput) {
  const normalized = normalizeCreateMonitorInput({
    name: input.name,
    url: input.url,
    frequency: input.frequency ?? "DAILY",
  });
  if ("error" in normalized) {
    return { error: normalized.error, status: 400 as const };
  }

  const existing = await prisma.monitor.findFirst({
    where: {
      userId: input.userId,
      url: normalized.data.url,
    },
    select: {
      id: true,
    },
  });

  if (existing) {
    return { error: "Monitor URL already exists.", status: 409 as const, existingMonitorId: existing.id };
  }

  if (input.validateReachable) {
    try {
      await preflightMonitorUrl(normalized.data.url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Selected URL could not be reached.";
      return { error: `Selected URL is not monitorable: ${message}`, status: 422 as const };
    }
  }

  let externalMapping: Awaited<ReturnType<typeof createExternalWatchForMonitor>> = null;
  try {
    externalMapping = await createExternalWatchForMonitor({
      name: normalized.data.name,
      url: normalized.data.url,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create external watch.";
    return { error: message, status: 502 as const };
  }

  try {
    const monitor = await prisma.monitor.create({
      data: {
        userId: input.userId,
        ...normalized.data,
        isTest: input.isTest ?? false,
        status: input.status ?? "ACTIVE",
        pauseReason: input.pauseReason ?? null,
        ...(externalMapping ?? {}),
      },
      select: monitorSelect,
    });

    return { monitor, status: 201 as const };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { error: "Monitor URL already exists.", status: 409 as const };
    }

    throw error;
  }
}

export async function preflightMonitorUrl(url: string) {
  let currentUrl = url;

  for (let redirects = 0; redirects <= 5; redirects += 1) {
    await assertPublicHttpUrl(currentUrl);
    const response = await fetch(currentUrl, {
      method: "GET",
      headers: {
        accept: "text/html, text/plain, application/xhtml+xml",
        "user-agent": "RadarDesk/0.1 public-url-monitor",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error("Redirect response did not include a location.");
      }

      const redirectedUrl = normalizePublicHttpUrl(new URL(location, currentUrl).toString());
      if (!redirectedUrl) {
        throw new Error("Redirect target must be a public http or https URL.");
      }
      await assertPublicHttpUrl(redirectedUrl);
      currentUrl = redirectedUrl;
      continue;
    }

    if (!response.ok) {
      throw new Error(`Fetch failed with status ${response.status}.`);
    }

    return;
  }

  throw new Error("Too many redirects.");
}
