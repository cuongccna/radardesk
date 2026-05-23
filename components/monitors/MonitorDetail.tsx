"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { HumanReadableDiff } from "@/components/diff/HumanReadableDiff";

type MonitorFrequency = "DAILY" | "EVERY_6_HOURS" | "WEEKLY" | "MANUAL";
type MonitorStatus = "ACTIVE" | "PAUSED" | "ERROR";
type ChangeType =
  | "PRICE_CHANGE"
  | "PRODUCT_CHANGE"
  | "POLICY_CHANGE"
  | "JOB_POSTING"
  | "CONTENT_CHANGE"
  | "PROMOTION"
  | "UNKNOWN"
  | "NO_IMPORTANT_CHANGE";
type Importance = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

type Snapshot = {
  id: string;
  contentHash: string;
  title: string | null;
  normalizedContent: string;
  createdAt: string;
};

type ChangeEvent = {
  id: string;
  changeType: ChangeType;
  importance: Importance;
  summary: string | null;
  diffText: string;
  aiReason: string | null;
  createdAt: string;
};

type Monitor = {
  id: string;
  name: string;
  url: string;
  frequency: MonitorFrequency;
  status: MonitorStatus;
  lastRunAt: string | null;
  latestSnapshot: Snapshot | null;
};

const frequencyLabels: Record<MonitorFrequency, string> = {
  DAILY: "Daily",
  EVERY_6_HOURS: "Every 6 hours",
  WEEKLY: "Weekly",
  MANUAL: "Manual",
};

const statusStyles: Record<MonitorStatus, string> = {
  ACTIVE: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PAUSED: "border-zinc-200 bg-zinc-100 text-zinc-700",
  ERROR: "border-rose-200 bg-rose-50 text-rose-700",
};

const changeTypeLabels: Record<ChangeType, string> = {
  PRICE_CHANGE: "Price Change",
  PRODUCT_CHANGE: "Product Change",
  POLICY_CHANGE: "Policy Change",
  JOB_POSTING: "Job Posting",
  CONTENT_CHANGE: "Content Change",
  PROMOTION: "Promotion",
  UNKNOWN: "Unknown",
  NO_IMPORTANT_CHANGE: "No Important Change",
};

const importanceStyles: Record<Importance, string> = {
  LOW: "border-zinc-200 bg-zinc-100 text-zinc-700",
  MEDIUM: "border-blue-200 bg-blue-50 text-blue-700",
  HIGH: "border-amber-200 bg-amber-50 text-amber-700",
  CRITICAL: "border-rose-200 bg-rose-50 text-rose-700",
};

export function MonitorDetail({ monitorId }: { monitorId: string }) {
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [changeEvents, setChangeEvents] = useState<ChangeEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedDiffId, setExpandedDiffId] = useState<string | null>(null);

  useEffect(() => {
    async function loadMonitor() {
      setIsLoading(true);
      setError(null);

      try {
        const [monitorResponse, changesResponse] = await Promise.all([
          fetch(`/api/monitors/${monitorId}`, { cache: "no-store" }),
          fetch(`/api/monitors/${monitorId}/changes`, { cache: "no-store" }),
        ]);

        const monitorBody = await monitorResponse.json();
        if (!monitorResponse.ok) throw new Error(monitorBody.error ?? "Could not load monitor.");
        setMonitor(monitorBody.monitor);

        if (changesResponse.ok) {
          const changesBody = await changesResponse.json();
          setChangeEvents(changesBody.changeEvents ?? []);
        }
      } catch (loadError) {
        setError(getErrorMessage(loadError));
      } finally {
        setIsLoading(false);
      }
    }

    void loadMonitor();
  }, [monitorId]);

  async function runMonitor() {
    setIsRunning(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/monitors/${monitorId}/run`, {
        method: "POST",
      });
      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error ?? "Could not run monitor.");
      }

      setMonitor((current) =>
        current
          ? {
              ...current,
              status: body.monitor.status,
              lastRunAt: body.monitor.lastRunAt,
              latestSnapshot: body.snapshot ?? current.latestSnapshot,
            }
          : current,
      );

      if (body.unchanged) {
        setMessage("No changes detected.");
      } else if (body.changeEvent) {
        setMessage(`Change detected: ${body.changeEvent.changeType.replace(/_/g, " ")}.`);
        setChangeEvents((prev) => [body.changeEvent, ...prev]);
      } else {
        setMessage("Snapshot created.");
      }
    } catch (runError) {
      setError(getErrorMessage(runError));
      setMonitor((current) =>
        current ? { ...current, status: "ERROR", lastRunAt: new Date().toISOString() } : current,
      );
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f7f4] text-zinc-950">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="border-b border-zinc-200 pb-5">
          <Link
            href="/dashboard"
            className="inline-flex h-9 items-center border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 hover:border-teal-500 hover:text-teal-800"
          >
            Back to dashboard
          </Link>
          <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-medium text-teal-700">RadarDesk</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-normal">
                {monitor?.name ?? "Monitor detail"}
              </h1>
              {monitor ? (
                <a
                  href={monitor.url}
                  className="mt-2 block break-all text-sm text-zinc-600 hover:text-teal-700"
                  target="_blank"
                  rel="noreferrer"
                >
                  {monitor.url}
                </a>
              ) : null}
            </div>
            <button
              type="button"
              onClick={runMonitor}
              disabled={isRunning || isLoading || !monitor}
              className="h-10 border border-teal-700 bg-teal-700 px-4 text-sm font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isRunning ? "Running..." : "Run Now"}
            </button>
          </div>
        </header>

        {error ? (
          <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        ) : null}
        {message ? (
          <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        ) : null}

        {isLoading ? (
          <section className="border border-zinc-200 bg-white p-6 text-sm text-zinc-500">Loading monitor...</section>
        ) : null}

        {!isLoading && monitor ? (
          <>
            <section className="grid gap-4 md:grid-cols-3">
              <div className="border border-zinc-200 bg-white p-4">
                <div className="text-sm text-zinc-500">Status</div>
                <span
                  className={`mt-2 inline-flex border px-2 py-1 text-xs font-semibold ${statusStyles[monitor.status]}`}
                >
                  {monitor.status}
                </span>
              </div>
              <div className="border border-zinc-200 bg-white p-4">
                <div className="text-sm text-zinc-500">Frequency</div>
                <div className="mt-2 font-medium">{frequencyLabels[monitor.frequency]}</div>
              </div>
              <div className="border border-zinc-200 bg-white p-4">
                <div className="text-sm text-zinc-500">Last run</div>
                <div className="mt-2 font-medium">{formatDate(monitor.lastRunAt)}</div>
              </div>
            </section>

            <section className="border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-4 py-3">
                <h2 className="text-lg font-semibold">Latest snapshot</h2>
              </div>
              {monitor.latestSnapshot ? (
                <div className="grid gap-4 p-4">
                  <div>
                    <div className="text-sm font-medium text-zinc-500">Title</div>
                    <div className="mt-1">{monitor.latestSnapshot.title ?? "Untitled"}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-500">Hash</div>
                    <div className="mt-1 break-all font-mono text-sm">{monitor.latestSnapshot.contentHash}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-500">Created</div>
                    <div className="mt-1">{formatDate(monitor.latestSnapshot.createdAt)}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium text-zinc-500">Content preview</div>
                    <p className="mt-2 max-w-none whitespace-pre-wrap border border-zinc-200 bg-zinc-50 p-3 text-sm leading-6 text-zinc-700">
                      {monitor.latestSnapshot.normalizedContent.slice(0, 500)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 text-sm text-zinc-500">No snapshot has been created yet.</div>
              )}
            </section>

            <section className="border border-zinc-200 bg-white">
              <div className="border-b border-zinc-200 px-4 py-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Change history</h2>
                <Link href="/reports" className="text-sm font-medium text-teal-700 hover:text-teal-900">
                  View all reports →
                </Link>
              </div>
              {changeEvents.length === 0 ? (
                <div className="p-4 text-sm text-zinc-500">No changes detected yet.</div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {changeEvents.map((event) => (
                    <div key={event.id} className="p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex border px-2 py-0.5 text-xs font-semibold border-zinc-200 bg-zinc-100 text-zinc-700`}>
                          {changeTypeLabels[event.changeType]}
                        </span>
                        <span className={`inline-flex border px-2 py-0.5 text-xs font-semibold ${importanceStyles[event.importance]}`}>
                          {event.importance}
                        </span>
                        <span className="text-xs text-zinc-400">{formatDate(event.createdAt)}</span>
                      </div>
                      {event.summary ? (
                        <p className="mt-2 text-sm text-zinc-700">{event.summary}</p>
                      ) : null}
                      <div className="mt-2">
                        <button
                          type="button"
                          className="text-xs font-medium text-teal-700 hover:text-teal-900"
                          onClick={() => setExpandedDiffId(expandedDiffId === event.id ? null : event.id)}
                        >
                          {expandedDiffId === event.id ? "Hide details" : "Show details"}
                        </button>
                        {expandedDiffId === event.id ? (
                          <HumanReadableDiff diffText={event.diffText} />
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
    </main>
  );
}

function formatDate(value: string | null) {
  if (!value) {
    return "Never";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}
