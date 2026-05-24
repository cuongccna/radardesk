"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { DiscoveryPanel } from "@/components/monitors/DiscoveryPanel";
import { PilotPanel } from "@/components/monitors/PilotPanel";

type MonitorFrequency = "DAILY" | "EVERY_6_HOURS" | "WEEKLY" | "MANUAL";
type MonitorStatus = "ACTIVE" | "PAUSED" | "ERROR";

type Monitor = {
  id: string;
  name: string;
  url: string;
  frequency: MonitorFrequency;
  status: MonitorStatus;
  pauseReason: "MANUAL" | "PILOT_ISOLATION" | "SOURCE_REVOKED" | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type MonitorFormState = {
  name: string;
  frequency: MonitorFrequency;
};

const emptyForm: MonitorFormState = {
  name: "",
  frequency: "DAILY",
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

export function MonitorDashboard({ title }: { title: string }) {
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<MonitorFormState>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasMonitors = monitors.length > 0;
  const activeCount = useMemo(
    () => monitors.filter((monitor) => monitor.status === "ACTIVE").length,
    [monitors],
  );

  useEffect(() => {
    async function loadInitialMonitors() {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/monitors", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) {
          throw new Error(body.error ?? "Could not load monitors.");
        }
        setMonitors(body.monitors);
      } catch (loadError) {
        setError(getErrorMessage(loadError));
      } finally {
        setIsLoading(false);
      }
    }

    void loadInitialMonitors();
  }, []);

  async function reloadMonitors() {
    try {
      const response = await fetch("/api/monitors", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Could not load monitors.");
      }
      setMonitors(body.monitors);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }

  function beginEdit(monitor: Monitor) {
    setEditingId(monitor.id);
    setEditForm({
      name: monitor.name,
      frequency: monitor.frequency,
    });
    setMessage(null);
    setError(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, monitorId: string) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    setMessage(null);

    try {
      const monitor = await updateMonitor(monitorId, editForm);
      replaceMonitor(monitor);
      setEditingId(null);
      setMessage("Monitor updated.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setIsSaving(false);
    }
  }

  async function togglePause(monitor: Monitor) {
    const status = monitor.status === "PAUSED" ? "ACTIVE" : "PAUSED";
    setIsSaving(true);
    setError(null);
    setMessage(null);

    try {
      const updatedMonitor = await updateMonitor(monitor.id, { status });
      replaceMonitor(updatedMonitor);
      setMessage(status === "PAUSED" ? "Monitor paused." : "Monitor resumed.");
    } catch (updateError) {
      setError(getErrorMessage(updateError));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteMonitor(monitorId: string) {
    setIsSaving(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(`/api/monitors/${monitorId}`, {
        method: "DELETE",
      });
      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.error ?? "Could not delete monitor.");
      }

      setMonitors((current) => current.filter((monitor) => monitor.id !== monitorId));
      setMessage("Monitor deleted.");
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setIsSaving(false);
    }
  }

  async function updateMonitor(monitorId: string, payload: Partial<MonitorFormState> | { status: MonitorStatus }) {
    const response = await fetch(`/api/monitors/${monitorId}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const body = await response.json();

    if (!response.ok) {
      throw new Error(body.error ?? "Could not update monitor.");
    }

    return body.monitor as Monitor;
  }

  function replaceMonitor(updatedMonitor: Monitor) {
    setMonitors((current) =>
      current.map((monitor) => (monitor.id === updatedMonitor.id ? updatedMonitor : monitor)),
    );
  }

  function addDiscoveredMonitors(createdMonitors: Monitor[]) {
    if (createdMonitors.length === 0) {
      return;
    }

    setMonitors((current) => {
      const existingIds = new Set(current.map((monitor) => monitor.id));
      const fresh = createdMonitors.filter((monitor) => !existingIds.has(monitor.id));
      return [...fresh, ...current];
    });
    setMessage(`Added ${createdMonitors.length} monitor(s) from discovery.`);
  }

  return (
    <main className="min-h-screen bg-[#f7f7f4] text-zinc-950">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium text-teal-700">RadarDesk</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-normal">{title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
              Describe any public market. RadarDesk suggests URLs, then you approve official sources before monitoring.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:flex">
            <div className="border border-zinc-200 bg-white px-4 py-3">
              <div className="text-2xl font-semibold">{monitors.length}</div>
              <div className="text-zinc-500">Total</div>
            </div>
            <div className="border border-zinc-200 bg-white px-4 py-3">
              <div className="text-2xl font-semibold">{activeCount}</div>
              <div className="text-zinc-500">Active</div>
            </div>
          </div>
        </header>

        <section className="flex flex-col gap-4">
          <PilotPanel />

          <DiscoveryPanel onMonitorsCreated={addDiscoveredMonitors} onSourceStatusChanged={() => void reloadMonitors()} />

          <h2 className="text-lg font-semibold">Monitors</h2>

          {error ? (
            <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
          ) : null}
          {message ? (
            <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {message}
            </div>
          ) : null}

          <div className="overflow-x-auto border border-zinc-200 bg-white">
            <table className="w-full min-w-[800px] border-collapse text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="w-[180px] px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">URL</th>
                  <th className="w-[130px] px-4 py-3 font-semibold">Frequency</th>
                  <th className="w-[100px] px-4 py-3 font-semibold">Status</th>
                  <th className="w-[140px] px-4 py-3 font-semibold">Last run</th>
                  <th className="w-[240px] px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {isLoading ? (
                  <tr>
                    <td className="px-4 py-8 text-center text-zinc-500" colSpan={6}>
                      Loading monitors...
                    </td>
                  </tr>
                ) : null}

                {!isLoading && !hasMonitors ? (
                  <tr>
                    <td className="px-4 py-8 text-center text-zinc-500" colSpan={6}>
                      No monitors yet.
                    </td>
                  </tr>
                ) : null}

                {!isLoading
                  ? monitors.map((monitor) => (
                      <tr key={monitor.id} className="align-top">
                        {editingId === monitor.id ? (
                          <td colSpan={6} className="px-4 py-4">
                            <form
                              onSubmit={(event) => saveEdit(event, monitor.id)}
                              className="grid gap-3 md:grid-cols-[1fr_1.4fr_180px_auto_auto]"
                            >
                              <input
                                value={editForm.name}
                                onChange={(event) =>
                                  setEditForm({ ...editForm, name: event.target.value })
                                }
                                className="h-10 border border-zinc-300 px-3 outline-none transition focus:border-teal-700"
                              />
                              <div className="flex h-10 min-w-0 items-center border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-500">
                                <span className="truncate" title={monitor.url}>{monitor.url}</span>
                              </div>
                              <select
                                value={editForm.frequency}
                                onChange={(event) =>
                                  setEditForm({
                                    ...editForm,
                                    frequency: event.target.value as MonitorFrequency,
                                  })
                                }
                                className="h-10 border border-zinc-300 px-3 outline-none transition focus:border-teal-700"
                              >
                                {Object.entries(frequencyLabels).map(([value, label]) => (
                                  <option key={value} value={value}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="submit"
                                disabled={isSaving}
                                className="h-10 border border-teal-700 bg-teal-700 px-4 font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="h-10 border border-zinc-300 px-4 font-medium text-zinc-700"
                              >
                                Cancel
                              </button>
                            </form>
                          </td>
                        ) : (
                          <>
                            <td className="px-4 py-4 font-medium text-zinc-950">{monitor.name}</td>
                            <td className="max-w-[220px] px-4 py-4">
                              <a
                                href={monitor.url}
                                className="block truncate text-teal-700 hover:text-teal-900"
                                title={monitor.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {monitor.url}
                              </a>
                            </td>
                            <td className="px-4 py-4 text-zinc-600">
                              {frequencyLabels[monitor.frequency]}
                            </td>
                            <td className="px-4 py-4">
                              <span
                                className={`inline-flex border px-2 py-1 text-xs font-semibold ${statusStyles[monitor.status]}`}
                              >
                                {monitor.status}
                              </span>
                              {monitor.pauseReason === "SOURCE_REVOKED" ? (
                                <p className="mt-1 text-xs text-rose-700">Official source revoked</p>
                              ) : null}
                            </td>
                            <td className="px-4 py-4 text-zinc-600">{formatLastRun(monitor.lastRunAt)}</td>
                            <td className="px-4 py-4">
                              <div className="flex items-center gap-1">
                                <Link
                                  href={`/monitors/${monitor.id}`}
                                  className="flex h-8 items-center border border-zinc-300 px-2 text-sm font-medium text-zinc-700 hover:border-zinc-500"
                                >
                                  Open
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => beginEdit(monitor)}
                                  className="h-8 border border-zinc-300 px-2 text-sm font-medium text-zinc-700 hover:border-zinc-500"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => togglePause(monitor)}
                                  className="h-8 border border-zinc-300 px-2 text-sm font-medium text-zinc-700 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {monitor.status === "PAUSED" ? "Resume" : "Pause"}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => deleteMonitor(monitor.id)}
                                  className="h-8 border border-rose-200 px-2 text-sm font-medium text-rose-700 hover:border-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  Del
                                </button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    ))
                  : null}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

function formatLastRun(value: string | null) {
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
