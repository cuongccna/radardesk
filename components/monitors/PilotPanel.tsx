"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type PilotSource = {
  id: string;
  url: string;
  status: "ACTIVE" | "PAUSED" | "ERROR";
  lastRunAt: string | null;
  pilotVendorName: string | null;
  pilotEvidenceUrl: string | null;
};

type Pilot = {
  status: "RUNNING" | "NOT_STARTED";
  durationDays: number;
  startedAt: string | null;
  targetEndAt: string | null;
  currentDay: number;
  alertPolicy: string;
  defaultFrequency: string;
  sourceApprovalIncident: boolean;
  sources: PilotSource[];
  operation: {
    triggerSchedule: string;
    nextScanDueAt: string | null;
    cronInvocations: Array<{
      id: string;
      triggerSource: string;
      isVerification: boolean;
      status: "PENDING" | "SUCCESS" | "FAILED";
      ran: number;
      succeeded: number;
      failed: number;
      skipped: number;
      errorMessage: string | null;
      startedAt: string;
      monitorRuns: Array<{
        id: string;
        status: "PENDING" | "SUCCESS" | "FAILED";
        errorMessage: string | null;
        monitor: { pilotVendorName: string | null };
      }>;
    }>;
    deliveryAttempts: Array<{
      id: string;
      channel: "EMAIL" | "TELEGRAM";
      status: "PENDING" | "SENT" | "FAILED";
      sentAt: string | null;
      errorMessage: string | null;
      createdAt: string;
      changeEvent: {
        importance: string;
        monitor: { pilotVendorName: string | null };
      };
    }>;
  };
  metrics: {
    reviewed: number;
    actionsConfirmed: number;
  };
};

export function PilotPanel() {
  const [pilot, setPilot] = useState<Pilot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadPilot() {
      try {
        const response = await fetch("/api/pilot", { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load pilot.");
        setPilot(body.pilot);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load pilot.");
      }
    }

    void loadPilot();
  }, []);

  if (error) {
    return <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>;
  }

  if (!pilot || pilot.status === "NOT_STARTED") {
    return null;
  }

  return (
    <section className="border border-zinc-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-zinc-200 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-zinc-950">CRM/SaaS Pilot</h2>
            <span className="inline-flex border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
              Running
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Day {pilot.currentDay} of {pilot.durationDays}. Official pages only. Immediate alerts:{" "}
            <span className="font-medium text-zinc-900">{pilot.alertPolicy} and above</span>.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Observation window: {formatDate(pilot.startedAt)} to {formatDate(pilot.targetEndAt)}. Frequency:{" "}
            {formatFrequency(pilot.defaultFrequency)}.
          </p>
          {pilot.sourceApprovalIncident ? (
            <p className="mt-3 border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              Source approval incident: at least one pilot source was revoked and paused. Review evidence and restart
              the measurement window before treating pilot results as commercial proof.
            </p>
          ) : null}
        </div>
        <dl className="grid grid-cols-3 gap-px overflow-hidden border border-zinc-200 bg-zinc-200 text-center">
          <Metric label="Sources" value={String(pilot.sources.length)} />
          <Metric label="Reviewed" value={String(pilot.metrics.reviewed)} />
          <Metric label="Actions" value={String(pilot.metrics.actionsConfirmed)} />
        </dl>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-semibold">Official competitor</th>
              <th className="px-4 py-3 font-semibold">Tracked source</th>
              <th className="px-4 py-3 font-semibold">Verification</th>
              <th className="px-4 py-3 font-semibold">Last scan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {pilot.sources.map((source) => (
              <tr key={source.id}>
                <td className="px-4 py-3 font-medium text-zinc-900">{source.pilotVendorName}</td>
                <td className="max-w-[320px] px-4 py-3">
                  <a
                    href={source.url}
                    className="block truncate text-teal-700 hover:text-teal-900"
                    title={source.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.url}
                  </a>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                    Official verified
                  </span>
                  {source.pilotEvidenceUrl ? (
                    <a
                      href={source.pilotEvidenceUrl}
                      className="ml-2 text-xs text-teal-700 hover:text-teal-900"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Evidence
                    </a>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-zinc-600">{formatDate(source.lastRunAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid border-t border-zinc-200 lg:grid-cols-2">
        <section className="border-b border-zinc-200 p-4 lg:border-b-0 lg:border-r">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Scheduled scan audit</h3>
              <p className="mt-1 text-xs text-zinc-500">{pilot.operation.triggerSchedule}</p>
            </div>
            <span className="whitespace-nowrap text-xs text-zinc-500">
              Next due: {formatDate(pilot.operation.nextScanDueAt)}
            </span>
          </div>
          {pilot.operation.cronInvocations.length === 0 ? (
            <p className="mt-4 border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm text-zinc-500">
              No automatic scheduler invocation recorded yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-zinc-100 border border-zinc-200">
              {pilot.operation.cronInvocations.slice(0, 6).map((invocation) => (
                <div key={invocation.id} className="bg-white px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-zinc-800">{formatDate(invocation.startedAt)}</span>
                    <Status value={invocation.status} />
                    <span className="text-zinc-500">{formatSource(invocation.triggerSource)}</span>
                    {invocation.isVerification ? (
                      <span className="border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                        Verification scan
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-zinc-500">
                    Ran {invocation.ran}; succeeded {invocation.succeeded}; failed {invocation.failed}; skipped{" "}
                    {invocation.skipped}.
                  </p>
                  {invocation.monitorRuns.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {invocation.monitorRuns.map((run) => (
                        <span key={run.id} className="inline-flex items-center gap-1 border border-zinc-200 px-1.5 py-1">
                          <span className="text-zinc-700">{run.monitor.pilotVendorName}</span>
                          <Status value={run.status} />
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {invocation.monitorRuns.filter((run) => run.status === "FAILED").map((run) => (
                    <p key={`${run.id}-error`} className="mt-1 break-words text-rose-700">
                      {run.monitor.pilotVendorName}: {run.errorMessage ?? "Scan failed."}
                    </p>
                  ))}
                  {invocation.errorMessage ? (
                    <p className="mt-1 break-words text-rose-700">{invocation.errorMessage}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900">Pilot alert delivery audit</h3>
              <p className="mt-1 text-xs text-zinc-500">Email and Telegram attempts for HIGH/CRITICAL pilot alerts.</p>
            </div>
            <Link className="whitespace-nowrap text-xs font-medium text-teal-700 hover:text-teal-900" href="/reports">
              View reports
            </Link>
          </div>
          {pilot.operation.deliveryAttempts.length === 0 ? (
            <p className="mt-4 border border-zinc-200 bg-zinc-50 px-3 py-3 text-sm text-zinc-500">
              No qualifying pilot alert has required delivery yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-zinc-100 border border-zinc-200">
              {pilot.operation.deliveryAttempts.slice(0, 6).map((attempt) => (
                <div key={attempt.id} className="bg-white px-3 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-zinc-800">
                      {attempt.changeEvent.monitor.pilotVendorName}
                    </span>
                    <span className="text-zinc-500">{attempt.channel}</span>
                    <Status value={attempt.status} />
                    <span className="text-zinc-500">{formatDate(attempt.createdAt)}</span>
                  </div>
                  {attempt.errorMessage ? (
                    <p className="mt-1 break-words text-rose-700">{attempt.errorMessage}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-[78px] bg-zinc-50 px-3 py-2">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-zinc-900">{value}</dd>
    </div>
  );
}

function formatDate(value: string | null) {
  if (!value) return "Pending";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatFrequency(value: string) {
  return value === "DAILY" ? "Daily" : value.toLowerCase().replaceAll("_", " ");
}

function Status({ value }: { value: "PENDING" | "SUCCESS" | "FAILED" | "SENT" }) {
  const styles =
    value === "FAILED"
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : value === "PENDING"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : "border-emerald-200 bg-emerald-50 text-emerald-700";
  const label = value === "SENT" ? "Sent" : value.toLowerCase().replace(/^./, (letter) => letter.toUpperCase());

  return <span className={`border px-1.5 py-0.5 font-medium ${styles}`}>{label}</span>;
}

function formatSource(source: string) {
  return source === "SUPERCRONIC" ? "Supercronic" : "API trigger";
}
