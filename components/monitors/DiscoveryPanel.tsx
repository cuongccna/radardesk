"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Monitor = {
  id: string;
  name: string;
  url: string;
  frequency: "DAILY" | "EVERY_6_HOURS" | "WEEKLY" | "MANUAL";
  status: "ACTIVE" | "PAUSED" | "ERROR";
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
};

export function DiscoveryPanel({ onMonitorsCreated }: DiscoveryPanelProps) {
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
          : "This URL is not in the approved official source registry and cannot be monitored in the pilot.",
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
          : `Created ${createdMonitors.length} monitor(s).`,
      );
    } catch (createError) {
      setError(getErrorMessage(createError));
    } finally {
      setIsCreating(false);
    }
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
            each one matters, and let you choose what becomes a monitor.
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
                <label
                  key={suggestion.id}
                  className={`grid gap-3 border p-4 sm:grid-cols-[auto_minmax(0,1fr)_120px] ${
                    suggestion.verificationStatus === "OFFICIAL_VERIFIED"
                      ? "cursor-pointer border-zinc-200 hover:border-teal-300"
                      : "cursor-not-allowed border-zinc-200 bg-zinc-50"
                  }`}
                >
                  <input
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
                          Unverified source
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
                </label>
              ))}

              {activeSession.suggestions.length > 0 ? (
                <div className="sticky bottom-0 border border-zinc-200 bg-white p-3 shadow-sm">
                  <p className="mb-2 text-xs text-zinc-500">
                    Pilot monitoring accepts only verified official vendor pages. Selecting a page confirms it for tracking.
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

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
