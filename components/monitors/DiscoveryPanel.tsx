"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Monitor = {
  id: string;
  name: string;
  url: string;
  frequency: "DAILY" | "EVERY_6_HOURS" | "WEEKLY" | "MANUAL";
  status: "ACTIVE" | "PAUSED" | "ERROR";
  pauseReason: "MANUAL" | "PILOT_ISOLATION" | "SOURCE_REVOKED" | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type DiscoverySuggestion = {
  id: string;
  url: string;
  title: string;
  description: string;
  reason: string;
  confidence: number;
  sourceProvider: string;
  sourceRank: number;
  vendorName: string | null;
  registrableDomain: string | null;
  verificationStatus: "UNVERIFIED" | "OFFICIAL_VERIFIED";
  verificationEvidence: string | null;
  verificationEvidenceUrl: string | null;
  verifiedAt: string | null;
  selected: boolean;
  rejected: boolean;
  monitorId: string | null;
};

type DiscoverySession = {
  id: string;
  query: string;
  status: "PENDING" | "COMPLETED" | "FAILED";
  provider: string | null;
  errorMessage: string | null;
  createdAt: string;
  suggestions: DiscoverySuggestion[];
};

type DiscoveryPanelProps = {
  onMonitorsCreated: (monitors: Monitor[]) => void;
  onSourceStatusChanged: () => void;
};

type ApprovalDraft = {
  vendorName: string;
  evidenceUrl: string;
  evidenceNote: string;
  confirmed: boolean;
};

type ApprovedSourceEvent = {
  id: string;
  action: "APPROVED" | "REAPPROVED" | "REVOKED";
  reason: string | null;
  affectedMonitorCount: number;
  createdAt: string;
};

type ApprovedSource = {
  vendorName: string;
  registrableDomain: string;
  evidenceUrl: string;
  status: "APPROVED" | "REVOKED";
  sourceKind: "PILOT_REGISTRY" | "OPERATOR_APPROVED";
  approvedAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  events: ApprovedSourceEvent[];
  monitors: Array<{
    id: string;
    name: string;
    status: "ACTIVE" | "PAUSED" | "ERROR";
    pauseReason: "MANUAL" | "PILOT_ISOLATION" | "SOURCE_REVOKED" | null;
    isPilot: boolean;
  }>;
};

type RevocationDraft = {
  reason: string;
  confirmed: boolean;
};

export function DiscoveryPanel({ onMonitorsCreated, onSourceStatusChanged }: DiscoveryPanelProps) {
  const [query, setQuery] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [sessions, setSessions] = useState<DiscoverySession[]>([]);
  const [activeSession, setActiveSession] = useState<DiscoverySession | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [promptSuggestions, setPromptSuggestions] = useState<string[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isCheckingManualUrl, setIsCheckingManualUrl] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvalDrafts, setApprovalDrafts] = useState<Record<string, ApprovalDraft>>({});
  const [approvedSources, setApprovedSources] = useState<ApprovedSource[]>([]);
  const [revocationDrafts, setRevocationDrafts] = useState<Record<string, RevocationDraft>>({});
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [revokingDomain, setRevokingDomain] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedCount = selectedIds.size;
  const verifiedOfficialIds = useMemo(
    () =>
      activeSession?.suggestions
        .filter((item) => item.verificationStatus === "OFFICIAL_VERIFIED" && !item.monitorId)
        .map((item) => item.id) ?? [],
    [activeSession],
  );

  async function loadApprovedSources() {
    try {
      const response = await fetch("/api/discovery/approvals", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not load official-source approvals.");
      setApprovedSources(body.sources ?? []);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoadingSources(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function loadInitialSessions() {
      try {
        const response = await fetch("/api/discovery/sessions", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load discovery history.");

        if (isMounted) {
          setSessions(body.sessions ?? []);
          setPromptSuggestions(body.promptSuggestions ?? []);
          setActiveSession((current) => current ?? body.sessions?.[0] ?? null);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (isMounted) {
          setIsLoadingHistory(false);
        }
      }
    }

    void loadInitialSessions();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialApprovedSources() {
      try {
        const response = await fetch("/api/discovery/approvals", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load official-source approvals.");
        if (isMounted) {
          setApprovedSources(body.sources ?? []);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(getErrorMessage(loadError));
        }
      } finally {
        if (isMounted) {
          setIsLoadingSources(false);
        }
      }
    }

    void loadInitialApprovedSources();

    return () => {
      isMounted = false;
    };
  }, []);

  async function discover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsDiscovering(true);
    setError(null);
    setMessage(null);
    setSelectedIds(new Set());

    try {
      const response = await fetch("/api/discovery/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not discover URLs.");

      setActiveSession(body.session);
      setSessions((current) => [body.session, ...current.filter((item) => item.id !== body.session.id)]);
      setMessage(
        body.session.suggestions.length > 0
          ? `Found ${body.session.suggestions.length} public URL suggestions.`
          : "No URL suggestions found. Try a more specific request.",
      );
    } catch (discoverError) {
      setError(getErrorMessage(discoverError));
    } finally {
      setIsDiscovering(false);
    }
  }

  async function verifyManualUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsCheckingManualUrl(true);
    setError(null);
    setMessage(null);
    setSelectedIds(new Set());

    try {
      const response = await fetch("/api/discovery/manual", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: manualTitle, url: manualUrl }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not verify URL.");

      setActiveSession(body.session);
      setSessions((current) => [body.session, ...current.filter((item) => item.id !== body.session.id)]);
      const [suggestion] = body.session.suggestions;
      setMessage(
        suggestion?.verificationStatus === "OFFICIAL_VERIFIED"
          ? "Official source verified. Review the evidence and select it to create a monitor."
          : "This domain needs official-source review. Add vendor evidence below to approve it for monitoring.",
      );
    } catch (verifyError) {
      setError(getErrorMessage(verifyError));
    } finally {
      setIsCheckingManualUrl(false);
    }
  }

  async function openSession(sessionId: string) {
    setError(null);
    setMessage(null);
    setSelectedIds(new Set());

    try {
      const response = await fetch(`/api/discovery/sessions/${sessionId}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not open discovery session.");
      setActiveSession(body.session);
      setQuery(body.session.query);
    } catch (openError) {
      setError(getErrorMessage(openError));
    }
  }

  async function createSelectedMonitors() {
    if (!activeSession || selectedIds.size === 0) return;

    setIsCreating(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/discovery/sessions/${activeSession.id}/monitors`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resultIds: Array.from(selectedIds) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create monitors.");

      const createdMonitors = body.createdMonitors ?? [];
      onMonitorsCreated(createdMonitors);
      setSelectedIds(new Set());
      await openSession(activeSession.id);

      const skippedCount = body.skipped?.length ?? 0;
      const firstSkippedReason = body.skipped?.[0]?.reason;
      setMessage(
        skippedCount > 0
          ? `Created ${createdMonitors.length} monitor(s). Skipped ${skippedCount}: ${firstSkippedReason ?? "not monitorable."}`
          : body.pausedForRunningPilot && createdMonitors.length > 0
            ? `Created ${createdMonitors.length} monitor(s) as paused. The measured pilot is running, so new sources will not be auto-scanned yet.`
          : `Created ${createdMonitors.length} monitor(s).`,
      );
    } catch (createError) {
      setError(getErrorMessage(createError));
    } finally {
      setIsCreating(false);
    }
  }

  async function approveOfficialSource(event: FormEvent<HTMLFormElement>, suggestion: DiscoverySuggestion) {
    event.preventDefault();
    const draft = approvalDrafts[suggestion.id] ?? emptyApprovalDraft();
    setApprovingId(suggestion.id);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/discovery/suggestions/${suggestion.id}/approval`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          vendorName: draft.vendorName,
          evidenceUrl: draft.evidenceUrl,
          evidenceNote: draft.evidenceNote,
          confirmOfficialSource: draft.confirmed,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not approve official source.");

      if (activeSession) {
        await openSession(activeSession.id);
      }
      await loadApprovedSources();
      setMessage(
        `Approved ${body.approval.registrableDomain} as an official source for ${body.approval.vendorName}. Select its pages to create monitors.`,
      );
    } catch (approvalError) {
      setError(getErrorMessage(approvalError));
    } finally {
      setApprovingId(null);
    }
  }

  async function revokeOfficialSource(event: FormEvent<HTMLFormElement>, source: ApprovedSource) {
    event.preventDefault();
    const draft = revocationDrafts[source.registrableDomain] ?? emptyRevocationDraft();
    setRevokingDomain(source.registrableDomain);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(
        `/api/discovery/approvals/${encodeURIComponent(source.registrableDomain)}/revoke`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reason: draft.reason, confirmRevoke: draft.confirmed }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not revoke official source approval.");

      await loadApprovedSources();
      if (activeSession) {
        await openSession(activeSession.id);
      }
      onSourceStatusChanged();
      setSelectedIds(new Set());
      setMessage(
        `Revoked ${source.registrableDomain}. Paused ${body.pausedMonitorCount} monitor(s).` +
          (body.affectedPilotMonitorCount > 0
            ? " This affects the measured pilot and its observation window must be reviewed."
            : ""),
      );
    } catch (revokeError) {
      setError(getErrorMessage(revokeError));
    } finally {
      setRevokingDomain(null);
    }
  }

  function updateApprovalDraft(id: string, update: Partial<ApprovalDraft>) {
    setApprovalDrafts((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptyApprovalDraft()), ...update },
    }));
  }

  function updateRevocationDraft(domain: string, update: Partial<RevocationDraft>) {
    setRevocationDrafts((current) => ({
      ...current,
      [domain]: { ...(current[domain] ?? emptyRevocationDraft()), ...update },
    }));
  }

  function toggleSelection(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function selectVerifiedOfficial() {
    setSelectedIds(new Set(verifiedOfficialIds));
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 p-4">
          <h2 className="text-lg font-semibold">Discover URLs with AI</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-600">
            Describe what you want to monitor. RadarDesk will find public URLs, explain why
            each one matters, and let you approve official vendor sources before monitoring.
          </p>
        </div>

        <form onSubmit={discover} className="grid gap-3 p-4">
          <label className="flex flex-col gap-2 text-sm font-medium text-zinc-700">
            Monitoring request
            <textarea
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              rows={4}
              className="min-h-28 resize-y border border-zinc-300 px-3 py-2 text-zinc-950 outline-none transition focus:border-teal-700"
              placeholder="Example: Track pricing and product updates from AI customer support tools"
            />
          </label>
          {promptSuggestions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {promptSuggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  className="border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:border-teal-300 hover:text-teal-800"
                  onClick={() => setQuery(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isDiscovering || !query.trim()}
              className="h-10 border border-teal-700 bg-teal-700 px-4 text-sm font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDiscovering ? "Finding URLs..." : "Find URLs"}
            </button>
            {activeSession?.suggestions.length ? (
              <button
                type="button"
                className="h-10 border border-zinc-300 px-4 text-sm font-medium text-zinc-700 hover:border-zinc-500"
                onClick={selectVerifiedOfficial}
              >
                Select verified official pages
              </button>
            ) : null}
          </div>
        </form>

        <form onSubmit={verifyManualUrl} className="grid gap-3 border-t border-zinc-200 p-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">Add a known official URL</h3>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              A known page follows the same official-source check and selection step as an AI suggestion.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto]">
            <label className="flex flex-col gap-2 text-xs font-medium text-zinc-600">
              Display name
              <input
                value={manualTitle}
                onChange={(event) => setManualTitle(event.target.value)}
                className="h-10 border border-zinc-300 px-3 text-sm text-zinc-950 outline-none focus:border-teal-700"
                placeholder="CRM pricing"
              />
            </label>
            <label className="flex flex-col gap-2 text-xs font-medium text-zinc-600">
              Official page URL
              <input
                value={manualUrl}
                onChange={(event) => setManualUrl(event.target.value)}
                className="h-10 border border-zinc-300 px-3 text-sm text-zinc-950 outline-none focus:border-teal-700"
                placeholder="https://vendor.vn/bang-gia"
                required
              />
            </label>
            <button
              type="submit"
              disabled={isCheckingManualUrl || !manualUrl.trim()}
              className="h-10 self-end border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-700 hover:border-teal-400 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCheckingManualUrl ? "Checking..." : "Verify URL"}
            </button>
          </div>
        </form>

        {error ? (
          <div className="mx-4 mb-4 border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}
        {message ? (
          <div className="mx-4 mb-4 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        ) : null}

        <div className="border-t border-zinc-200 p-4">
          {!activeSession ? (
            <div className="text-sm text-zinc-500">
              Start with a request above. Results will appear here as selectable URL cards.
            </div>
          ) : null}

          {activeSession ? (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="text-xs uppercase text-zinc-500">Current session</div>
                  <p className="mt-1 text-sm font-medium text-zinc-900">{activeSession.query}</p>
                </div>
                <span className="w-fit border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-semibold text-zinc-600">
                  {activeSession.provider ?? "unknown"}
                </span>
              </div>

              {activeSession.suggestions.length === 0 ? (
                <div className="border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-500">
                  No URL suggestions in this session.
                </div>
              ) : null}

              {activeSession.suggestions.map((suggestion) => (
                <div
                  key={suggestion.id}
                  className={`grid gap-3 border p-4 sm:grid-cols-[auto_minmax(0,1fr)_120px] ${
                    suggestion.verificationStatus === "OFFICIAL_VERIFIED"
                      ? "cursor-pointer border-zinc-200 hover:border-teal-300"
                      : "cursor-not-allowed border-zinc-200 bg-zinc-50"
                  }`}
                >
                  <input
                    aria-label={`Select ${suggestion.title} for monitoring`}
                    type="checkbox"
                    className="mt-1 size-4"
                    checked={selectedIds.has(suggestion.id)}
                    onChange={() => toggleSelection(suggestion.id)}
                    disabled={Boolean(suggestion.monitorId) || suggestion.verificationStatus !== "OFFICIAL_VERIFIED"}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-950">{suggestion.title}</h3>
                      {suggestion.monitorId ? (
                        <span className="border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          Monitored
                        </span>
                      ) : null}
                      {suggestion.verificationStatus === "OFFICIAL_VERIFIED" ? (
                        <span className="border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          Official verified
                        </span>
                      ) : (
                        <span className="border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                          Needs source review
                        </span>
                      )}
                    </div>
                    <a
                      href={suggestion.url}
                      className="mt-1 block break-all text-xs text-teal-700 hover:text-teal-900"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {suggestion.url}
                    </a>
                    <p className="mt-2 text-sm leading-6 text-zinc-700">{suggestion.description}</p>
                    <p className="mt-2 text-sm leading-6 text-zinc-600">
                      <span className="font-medium text-zinc-900">Why:</span> {suggestion.reason}
                    </p>
                    <div className="mt-2 border border-zinc-200 bg-white px-3 py-2 text-xs leading-5 text-zinc-600">
                      <span className="font-medium text-zinc-900">Source check:</span>{" "}
                      {suggestion.verificationEvidence}
                      {suggestion.verificationEvidenceUrl ? (
                        <>
                          {" "}
                          <a
                            href={suggestion.verificationEvidenceUrl}
                            className="font-medium text-teal-700 hover:text-teal-900"
                            target="_blank"
                            rel="noreferrer"
                          >
                            Review evidence
                          </a>
                        </>
                      ) : null}
                    </div>
                    {suggestion.verificationStatus !== "OFFICIAL_VERIFIED" ? (
                      <form
                        className="mt-3 grid gap-3 border border-amber-200 bg-amber-50 p-3"
                        onSubmit={(event) => approveOfficialSource(event, suggestion)}
                      >
                        <p className="text-xs leading-5 text-amber-900">
                          Approve only when this is a vendor-owned public domain. Evidence must be a public page
                          on the same domain, such as About, Contact, product, or pricing.
                        </p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-700">
                            Vendor or organization
                            <input
                              value={approvalDrafts[suggestion.id]?.vendorName ?? ""}
                              onChange={(event) =>
                                updateApprovalDraft(suggestion.id, { vendorName: event.target.value })
                              }
                              className="h-9 border border-zinc-300 bg-white px-2 text-sm text-zinc-950 outline-none focus:border-teal-700"
                              placeholder="Thai Son E-Invoice"
                              required
                            />
                          </label>
                          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-700">
                            Official evidence URL
                            <input
                              value={approvalDrafts[suggestion.id]?.evidenceUrl ?? ""}
                              onChange={(event) =>
                                updateApprovalDraft(suggestion.id, { evidenceUrl: event.target.value })
                              }
                              className="h-9 border border-zinc-300 bg-white px-2 text-sm text-zinc-950 outline-none focus:border-teal-700"
                              placeholder={`https://${suggestion.registrableDomain ?? "vendor.vn"}/gioi-thieu`}
                              required
                            />
                          </label>
                        </div>
                        <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-700">
                          Evidence note
                          <input
                            value={approvalDrafts[suggestion.id]?.evidenceNote ?? ""}
                            onChange={(event) =>
                              updateApprovalDraft(suggestion.id, { evidenceNote: event.target.value })
                            }
                            className="h-9 border border-zinc-300 bg-white px-2 text-sm text-zinc-950 outline-none focus:border-teal-700"
                            placeholder="Official product or company page confirming ownership"
                          />
                        </label>
                        <label className="flex items-start gap-2 text-xs leading-5 text-zinc-700">
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4"
                            checked={approvalDrafts[suggestion.id]?.confirmed ?? false}
                            onChange={(event) =>
                              updateApprovalDraft(suggestion.id, { confirmed: event.target.checked })
                            }
                          />
                          I confirmed this is an official public source owned by the vendor.
                        </label>
                        <button
                          type="submit"
                          disabled={approvingId === suggestion.id || !(approvalDrafts[suggestion.id]?.confirmed ?? false)}
                          className="h-9 w-fit border border-teal-700 bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {approvingId === suggestion.id ? "Approving..." : "Approve official source"}
                        </button>
                      </form>
                    ) : null}
                  </div>
                  <div className="sm:text-right">
                    <div className="text-xs font-medium uppercase text-zinc-500">Relevance</div>
                    <div className="mt-1 text-xl font-semibold text-zinc-950">{suggestion.confidence}%</div>
                    <div className="mt-1 text-xs text-zinc-500">Rank #{suggestion.sourceRank}</div>
                    {suggestion.vendorName ? (
                      <div className="mt-3 text-xs font-medium text-zinc-700">{suggestion.vendorName}</div>
                    ) : null}
                    {suggestion.registrableDomain ? (
                      <div className="mt-1 break-all text-xs text-zinc-500">{suggestion.registrableDomain}</div>
                    ) : null}
                  </div>
                </div>
              ))}

              {activeSession.suggestions.length > 0 ? (
                <div className="sticky bottom-0 border border-zinc-200 bg-white p-3 shadow-sm">
                  <p className="mb-2 text-xs text-zinc-500">
                    Monitoring accepts only approved official vendor pages. Approve a new domain with evidence once, then select its pages.
                  </p>
                  <button
                    type="button"
                    disabled={isCreating || selectedCount === 0}
                    className="h-10 border border-zinc-950 bg-zinc-950 px-4 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={createSelectedMonitors}
                  >
                    {isCreating ? "Creating monitors..." : `Create ${selectedCount} monitor(s)`}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <aside className="border border-zinc-200 bg-white">
        <div className="border-b border-zinc-200 p-4">
          <h2 className="text-lg font-semibold">Discovery history</h2>
          <p className="mt-1 text-sm text-zinc-500">Previous requests stay available here.</p>
        </div>
        <div className="max-h-[680px] overflow-y-auto p-3">
          {isLoadingHistory ? (
            <div className="p-3 text-sm text-zinc-500">Loading history...</div>
          ) : null}
          {!isLoadingHistory && sessions.length === 0 ? (
            <div className="p-3 text-sm text-zinc-500">No discovery sessions yet.</div>
          ) : null}
          <div className="flex flex-col gap-2">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                className={`border p-3 text-left text-sm transition ${
                  activeSession?.id === session.id
                    ? "border-teal-300 bg-teal-50"
                    : "border-zinc-200 hover:border-zinc-400"
                }`}
                onClick={() => openSession(session.id)}
              >
                <div className="line-clamp-2 font-medium text-zinc-900">{session.query}</div>
                <div className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                  <span>{formatDate(session.createdAt)}</span>
                  <span>{session.suggestions.length} URLs</span>
                </div>
              </button>
            ))}
          </div>
        </div>
        <div className="border-t border-zinc-200 p-4">
          <h2 className="text-base font-semibold">Official source approvals</h2>
          <p className="mt-1 text-xs leading-5 text-zinc-500">
            Evidence and revocations are retained for pilot audit. Revoking a domain pauses its monitors.
          </p>
        </div>
        <div className="max-h-[820px] divide-y divide-zinc-200 overflow-y-auto border-t border-zinc-200">
          {isLoadingSources ? <p className="p-4 text-sm text-zinc-500">Loading approvals...</p> : null}
          {!isLoadingSources && approvedSources.length === 0 ? (
            <p className="p-4 text-sm text-zinc-500">No approved official sources yet.</p>
          ) : null}
          {approvedSources.map((source) => (
            <div key={source.registrableDomain} className="p-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-900">{source.vendorName}</p>
                  <p className="break-all text-zinc-500">{source.registrableDomain}</p>
                </div>
                <span
                  className={`border px-2 py-0.5 font-semibold ${
                    source.status === "APPROVED"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  {source.status === "APPROVED" ? "Approved" : "Revoked"}
                </span>
              </div>
              <p className="mt-2 text-zinc-500">
                {source.sourceKind === "PILOT_REGISTRY" ? "Pilot registry source" : "Operator approved source"}
              </p>
              <a
                href={source.evidenceUrl}
                className="mt-1 block break-all font-medium text-teal-700 hover:text-teal-900"
                target="_blank"
                rel="noreferrer"
              >
                Evidence: {source.evidenceUrl}
              </a>
              {source.monitors.length > 0 ? (
                <div className="mt-2 border border-zinc-200 bg-zinc-50 p-2 text-zinc-600">
                  {source.monitors.map((monitor) => (
                    <p key={monitor.id}>
                      {monitor.name}: {monitor.status}
                      {monitor.pauseReason === "SOURCE_REVOKED" ? " (source revoked)" : ""}
                      {monitor.isPilot ? " - pilot source" : ""}
                    </p>
                  ))}
                </div>
              ) : null}
              {source.events.length > 0 ? (
                <div className="mt-2 border-l-2 border-zinc-200 pl-2 text-zinc-500">
                  {source.events.slice(0, 3).map((sourceEvent) => (
                    <p key={sourceEvent.id} className="mt-1">
                      {sourceEvent.action} - {formatDate(sourceEvent.createdAt)}
                      {sourceEvent.reason ? ` - ${sourceEvent.reason}` : ""}
                      {sourceEvent.affectedMonitorCount > 0
                        ? ` - ${sourceEvent.affectedMonitorCount} monitor(s) paused`
                        : ""}
                    </p>
                  ))}
                </div>
              ) : null}
              {source.status === "REVOKED" && source.revokeReason ? (
                <p className="mt-2 text-rose-700">Reason: {source.revokeReason}</p>
              ) : null}
              {source.status === "APPROVED" ? (
                <form className="mt-3 grid gap-2" onSubmit={(event) => revokeOfficialSource(event, source)}>
                  <label className="flex flex-col gap-1 font-medium text-zinc-600">
                    Revoke reason
                    <input
                      value={revocationDrafts[source.registrableDomain]?.reason ?? ""}
                      onChange={(event) =>
                        updateRevocationDraft(source.registrableDomain, { reason: event.target.value })
                      }
                      className="h-9 border border-zinc-300 bg-white px-2 text-sm text-zinc-900 outline-none focus:border-rose-500"
                      placeholder="Wrong official source or obsolete approval"
                      required
                    />
                  </label>
                  <label className="flex items-start gap-2 leading-5 text-zinc-600">
                    <input
                      type="checkbox"
                      checked={revocationDrafts[source.registrableDomain]?.confirmed ?? false}
                      onChange={(event) =>
                        updateRevocationDraft(source.registrableDomain, { confirmed: event.target.checked })
                      }
                      className="mt-0.5 size-4"
                    />
                    Pause monitoring for this domain and retain the audit record.
                  </label>
                  <button
                    type="submit"
                    disabled={
                      revokingDomain === source.registrableDomain ||
                      !(revocationDrafts[source.registrableDomain]?.confirmed ?? false)
                    }
                    className="h-9 border border-rose-300 px-3 font-medium text-rose-700 hover:border-rose-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {revokingDomain === source.registrableDomain ? "Revoking..." : "Revoke and pause"}
                  </button>
                </form>
              ) : null}
            </div>
          ))}
        </div>
      </aside>
    </section>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function emptyRevocationDraft(): RevocationDraft {
  return { reason: "", confirmed: false };
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function emptyApprovalDraft(): ApprovalDraft {
  return {
    vendorName: "",
    evidenceUrl: "",
    evidenceNote: "",
    confirmed: false,
  };
}
