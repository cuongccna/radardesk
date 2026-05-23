import { isIP } from "node:net";

import { type DiscoveryCandidate } from "@/lib/discovery/types";

export const MAX_DISCOVERY_QUERY_LENGTH = 800;

const privateHostnames = new Set(["localhost", "localhost.localdomain"]);

export function normalizeDiscoveryQuery(value: unknown) {
  if (typeof value !== "string") {
    return { error: "Discovery query is required." };
  }

  const query = value.trim().replace(/\s+/g, " ");

  if (!query) {
    return { error: "Discovery query is required." };
  }

  if (query.length > MAX_DISCOVERY_QUERY_LENGTH) {
    return { error: `Discovery query must be ${MAX_DISCOVERY_QUERY_LENGTH} characters or fewer.` };
  }

  return { query };
}

export function normalizeMaxResults(value: unknown) {
  const parsed = Number(value ?? process.env.DISCOVERY_MAX_RESULTS ?? "8");
  if (!Number.isFinite(parsed)) {
    return 8;
  }

  return Math.min(Math.max(Math.floor(parsed), 1), 10);
}

export function normalizeDiscoveryCandidates(candidates: DiscoveryCandidate[], maxResults: number) {
  const seen = new Set<string>();
  const normalized: DiscoveryCandidate[] = [];

  for (const candidate of candidates) {
    const url = normalizePublicHttpUrl(candidate.url);
    if (!url || seen.has(url)) {
      continue;
    }

    seen.add(url);
    normalized.push({
      url,
      title: cleanText(candidate.title) || hostnameFromUrl(url),
      description: cleanText(candidate.description) || "Public page that may be useful to monitor.",
      reason: cleanText(candidate.reason) || "This page matched the monitoring request.",
      confidence: normalizeConfidence(candidate.confidence),
      sourceProvider: cleanText(candidate.sourceProvider) || "unknown",
      sourceRank: Math.max(1, Math.floor(Number(candidate.sourceRank) || normalized.length + 1)),
    });

    if (normalized.length >= maxResults) {
      break;
    }
  }

  return normalized;
}

export function normalizePublicHttpUrl(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    const hostname = url.hostname.toLowerCase();
    if (privateHostnames.has(hostname) || hostname.endsWith(".local")) {
      return null;
    }

    if (isPrivateIp(hostname)) {
      return null;
    }

    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isPrivateIp(hostname: string) {
  const ipVersion = isIP(hostname);
  if (!ipVersion) {
    return false;
  }

  if (ipVersion === 6) {
    return hostname === "::1" || hostname.startsWith("fc") || hostname.startsWith("fd");
  }

  const parts = hostname.split(".").map(Number);
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

function normalizeConfidence(value: unknown) {
  const confidence = Math.floor(Number(value));
  if (!Number.isFinite(confidence)) {
    return 60;
  }

  return Math.min(Math.max(confidence, 1), 100);
}

function cleanText(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function hostnameFromUrl(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return "Untitled page";
  }
}
