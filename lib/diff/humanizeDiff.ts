export type HumanizedDiffField = {
  key: string;
  label: string;
  from: string;
  to: string;
};

export type HumanizedDiff = {
  kind: "empty" | "technical_metadata" | "content";
  title: string;
  summary: string;
  changedFields: HumanizedDiffField[];
  removedLines: string[];
  addedLines: string[];
  rawDiff: string;
};

const fieldLabels: Record<string, string> = {
  fl: "Request trace ID",
  h: "Host",
  ip: "Visitor IP",
  ts: "Request time",
  visit: "Visit status",
  scheme: "Protocol",
  uag: "Crawler user agent",
  colo: "Cloudflare data center",
  sliver: "Cloudflare routing bucket",
  http: "HTTP version",
  loc: "Request country",
  tls: "TLS version",
  sni: "SNI mode",
  warp: "Cloudflare WARP",
  gateway: "Cloudflare Gateway",
  rbi: "Browser isolation",
  kex: "TLS key exchange",
};

const volatileMetadataKeys = new Set(["fl", "ts"]);

export function humanizeDiff(diffText: string): HumanizedDiff {
  const rawDiff = diffText.trim();
  const removedLines = collectLines(rawDiff, "- ");
  const addedLines = collectLines(rawDiff, "+ ");

  if (!rawDiff) {
    return {
      kind: "empty",
      title: "No readable diff",
      summary: "RadarDesk did not receive line-level diff text for this event.",
      changedFields: [],
      removedLines: [],
      addedLines: [],
      rawDiff,
    };
  }

  const technicalDiff = humanizeTechnicalMetadataDiff(removedLines, addedLines);
  if (technicalDiff) {
    return { ...technicalDiff, rawDiff };
  }

  return {
    kind: "content",
    title: "Page content changed",
    summary: summarizeContentLines(removedLines.length, addedLines.length),
    changedFields: [],
    removedLines,
    addedLines,
    rawDiff,
  };
}

function collectLines(diffText: string, prefix: "- " | "+ ") {
  return diffText
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith(prefix))
    .map((line) => line.slice(prefix.length).trim())
    .filter(Boolean);
}

function humanizeTechnicalMetadataDiff(
  removedLines: string[],
  addedLines: string[],
): Omit<HumanizedDiff, "rawDiff"> | null {
  if (removedLines.length !== 1 || addedLines.length !== 1) {
    return null;
  }

  const previousFields = parseKeyValueLine(removedLines[0]);
  const currentFields = parseKeyValueLine(addedLines[0]);

  if (!previousFields || !currentFields) {
    return null;
  }

  const keys = Array.from(new Set([...previousFields.keys(), ...currentFields.keys()]));
  const changedFields = keys
    .filter((key) => previousFields.get(key) !== currentFields.get(key))
    .map((key) => ({
      key,
      label: fieldLabels[key] ?? key,
      from: formatFieldValue(key, previousFields.get(key) ?? ""),
      to: formatFieldValue(key, currentFields.get(key) ?? ""),
    }));

  const onlyVolatileMetadataChanged = changedFields.every((field) =>
    volatileMetadataKeys.has(field.key),
  );

  return {
    kind: "technical_metadata",
    title: onlyVolatileMetadataChanged
      ? "Only request metadata changed"
      : "Technical request details changed",
    summary: onlyVolatileMetadataChanged
      ? "The website content appears unchanged. Only Cloudflare/request metadata such as trace ID or timestamp moved between scans."
      : "RadarDesk found a technical response detail change, not a clear human-readable page content change.",
    changedFields,
    removedLines: [],
    addedLines: [],
  };
}

function parseKeyValueLine(line: string) {
  const fields = new Map<string, string>();
  const tokens = line.split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    const separatorIndex = token.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    fields.set(token.slice(0, separatorIndex), token.slice(separatorIndex + 1));
  }

  return fields.size >= 4 ? fields : null;
}

function formatFieldValue(key: string, value: string) {
  if (key !== "ts") {
    return value;
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return value;
  }

  return `${value} (${new Date(numericValue * 1000).toISOString()})`;
}

function summarizeContentLines(removedCount: number, addedCount: number) {
  if (removedCount > 0 && addedCount > 0) {
    return `${removedCount} old line(s) were removed and ${addedCount} new line(s) were added.`;
  }

  if (addedCount > 0) {
    return `${addedCount} new line(s) were added.`;
  }

  if (removedCount > 0) {
    return `${removedCount} old line(s) were removed.`;
  }

  return "RadarDesk detected a change, but it was not represented as added or removed lines.";
}
