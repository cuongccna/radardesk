import { Prisma } from "@/app/generated/prisma/client";

export const DEMO_USER_EMAIL = "demo@radardesk.local";

export const monitorSelect = {
  id: true,
  userId: true,
  name: true,
  url: true,
  frequency: true,
  status: true,
  pauseReason: true,
  lastRunAt: true,
  externalProvider: true,
  externalWatchId: true,
  isTest: true,
  isPilot: true,
  pilotVendorName: true,
  pilotEvidenceUrl: true,
  pilotApprovedAt: true,
  pilotStartedAt: true,
  pilotTargetEndAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.MonitorSelect;

export const snapshotSelect = {
  id: true,
  monitorId: true,
  contentHash: true,
  title: true,
  normalizedContent: true,
  createdAt: true,
} satisfies Prisma.SnapshotSelect;

export const changeEventSelect = {
  id: true,
  monitorId: true,
  previousSnapshotId: true,
  currentSnapshotId: true,
  changeType: true,
  importance: true,
  summary: true,
  diffText: true,
  aiReason: true,
  businessImpact: true,
  recommendedAction: true,
  audience: true,
  feedbackVerdict: true,
  feedbackActionTaken: true,
  feedbackNote: true,
  feedbackAt: true,
  createdAt: true,
} satisfies Prisma.ChangeEventSelect;

export const MIN_CHANGE_RATIO = Number(process.env.MIN_CHANGE_RATIO ?? "0.03");

export const monitorFrequencies = ["DAILY", "EVERY_6_HOURS", "WEEKLY", "MANUAL"] as const;
export const monitorStatuses = ["ACTIVE", "PAUSED", "ERROR"] as const;

type MonitorFrequency = (typeof monitorFrequencies)[number];
type MonitorStatus = (typeof monitorStatuses)[number];

type CreateMonitorInput = {
  name?: unknown;
  url?: unknown;
  frequency?: unknown;
};

type UpdateMonitorInput = {
  name?: unknown;
  url?: unknown;
  frequency?: unknown;
  status?: unknown;
};

export type ValidCreateMonitorInput = {
  name: string;
  url: string;
  frequency: MonitorFrequency;
};

export type ValidUpdateMonitorInput = {
  name?: string;
  url?: string;
  frequency?: MonitorFrequency;
  status?: MonitorStatus;
};

export function normalizeCreateMonitorInput(input: CreateMonitorInput) {
  const name = normalizeName(input.name);
  if (!name) {
    return { error: "Name is required." };
  }

  const url = normalizeUrl(input.url);
  if (!url) {
    return { error: "URL must be a valid http or https URL." };
  }

  const frequency = normalizeFrequency(input.frequency ?? "DAILY");
  if (!frequency) {
    return { error: "Frequency is invalid." };
  }

  return {
    data: {
      name,
      url,
      frequency,
    },
  };
}

export function normalizeUpdateMonitorInput(input: UpdateMonitorInput) {
  const data: ValidUpdateMonitorInput = {};

  if ("name" in input) {
    const name = normalizeName(input.name);
    if (!name) {
      return { error: "Name is required." };
    }
    data.name = name;
  }

  if ("url" in input) {
    const url = normalizeUrl(input.url);
    if (!url) {
      return { error: "URL must be a valid http or https URL." };
    }
    data.url = url;
  }

  if ("frequency" in input) {
    const frequency = normalizeFrequency(input.frequency);
    if (!frequency) {
      return { error: "Frequency is invalid." };
    }
    data.frequency = frequency;
  }

  if ("status" in input) {
    const status = normalizeStatus(input.status);
    if (!status) {
      return { error: "Status is invalid." };
    }
    data.status = status;
  }

  if (Object.keys(data).length === 0) {
    return { error: "At least one monitor field is required." };
  }

  return { data };
}

export function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function normalizeName(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  const name = value.trim();
  return name.length > 0 ? name : null;
}

function normalizeUrl(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeFrequency(value: unknown) {
  return typeof value === "string" && monitorFrequencies.includes(value as MonitorFrequency)
    ? (value as MonitorFrequency)
    : null;
}

function normalizeStatus(value: unknown) {
  return typeof value === "string" && monitorStatuses.includes(value as MonitorStatus)
    ? (value as MonitorStatus)
    : null;
}
