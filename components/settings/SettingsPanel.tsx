"use client";

import { FormEvent, useEffect, useState } from "react";

type Settings = {
  alertEmail: string | null;
  minImportance: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  defaultFrequency: "DAILY" | "EVERY_6_HOURS" | "WEEKLY" | "MANUAL";
};

type ResetPreview = {
  monitors: number;
  snapshots: number;
  changeEvents: number;
  notifications: number;
  monitorRuns: number;
  discoverySessions: number;
  approvedOfficialSources: number;
  cronInvocations: number;
};

const importanceLevels: Array<{ value: Settings["minImportance"]; label: string }> = [
  { value: "HIGH", label: "High (pilot default)" },
  { value: "CRITICAL", label: "Critical only" },
  { value: "MEDIUM", label: "Medium (testing)" },
  { value: "LOW", label: "Low (testing)" },
];
const frequencyOptions: { value: Settings["defaultFrequency"]; label: string }[] = [
  { value: "DAILY", label: "Daily" },
  { value: "EVERY_6_HOURS", label: "Every 6 hours" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MANUAL", label: "Manual only" },
];

export function SettingsPanel() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<{ alertEmail: string; minImportance: string; defaultFrequency: string }>({
    alertEmail: "",
    minImportance: "HIGH",
    defaultFrequency: "DAILY",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadSettings() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not load settings.");
        setSettings(body.settings);
        setForm({
          alertEmail: body.settings.alertEmail ?? "",
          minImportance: body.settings.minImportance,
          defaultFrequency: body.settings.defaultFrequency,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
      } finally {
        setIsLoading(false);
      }
    }
    void loadSettings();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertEmail: form.alertEmail.trim() || null,
          minImportance: form.minImportance,
          defaultFrequency: form.defaultFrequency,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Failed to save settings.");
      setSettings(body.settings);
      setMessage("Settings saved successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-zinc-500">Loading settings…</p>;
  }

  return (
    <div className="flex max-w-lg flex-col gap-10">
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        {message && (
          <div className="border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {message}
          </div>
        )}
        {error && (
          <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="alertEmail">
            Alert email
          </label>
          <p className="mb-2 text-xs text-zinc-500">
            Where to send email alerts. Defaults to your account email ({settings?.alertEmail ?? "demo@radardesk.local"}).
          </p>
          <input
            id="alertEmail"
            type="email"
            value={form.alertEmail}
            onChange={(e) => setForm((f) => ({ ...f, alertEmail: e.target.value }))}
            placeholder="alerts@example.com"
            className="w-full border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="minImportance">
            Immediate alert threshold
          </label>
          <p className="mb-2 text-xs text-zinc-500">
            Email and Telegram send immediately at or above this level. Pilot default: High and Critical only.
          </p>
          <select
            id="minImportance"
            value={form.minImportance}
            onChange={(e) => setForm((f) => ({ ...f, minImportance: e.target.value }))}
            className="w-full border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
          >
            {importanceLevels.map((level) => (
              <option key={level.value} value={level.value}>
                {level.label}
              </option>
            ))}
          </select>
          {form.minImportance === "LOW" || form.minImportance === "MEDIUM" ? (
            <p className="mt-2 border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Testing mode: lower-signal changes can send immediate alerts.
            </p>
          ) : null}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="defaultFrequency">
            Default check frequency
          </label>
          <p className="mb-2 text-xs text-zinc-500">
            Used when adding new monitors without specifying a frequency.
          </p>
          <select
            id="defaultFrequency"
            value={form.defaultFrequency}
            onChange={(e) => setForm((f) => ({ ...f, defaultFrequency: e.target.value }))}
            className="w-full border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
          >
            {frequencyOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="border border-zinc-900 bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {isSaving ? "Saving..." : "Save settings"}
        </button>
      </form>

      <PilotSetupReset />
    </div>
  );
}

function PilotSetupReset() {
  const [token, setToken] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [preview, setPreview] = useState<ResetPreview | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(action: "preview" | "reset") {
    setIsWorking(true);
    setMessage(null);
    setError(null);

    try {
      const response = await fetch("/api/maintenance/reset", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-setup-token": token,
        },
        body: JSON.stringify({ action, confirmation }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not reset pilot setup data.");

      if (action === "preview") {
        setPreview(body.preview);
        setMessage("Reset preview ready.");
      } else {
        setPreview(null);
        setConfirmation("");
        setMessage("Pilot setup data erased. Start a new verified campaign from the dashboard.");
      }
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Could not reset pilot setup data.");
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <section className="border border-rose-200 bg-white p-4">
      <h2 className="text-base font-semibold text-zinc-900">New pilot setup</h2>
      <p className="mt-1 text-sm leading-6 text-zinc-600">
        Erase initial demo, QA, discovery, scan and delivery data before starting a clean VPS campaign.
      </p>
      {message ? (
        <div className="mt-3 border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="mt-3 border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
      ) : null}
      <label className="mt-4 block text-sm font-medium text-zinc-700" htmlFor="reset-token">
        Setup reset token
      </label>
      <input
        id="reset-token"
        type="password"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        className="mt-1 h-10 w-full border border-zinc-300 px-3 text-sm outline-none focus:border-teal-700"
        autoComplete="off"
      />
      {preview ? (
        <dl className="mt-4 grid grid-cols-2 gap-px border border-zinc-200 bg-zinc-200 text-sm">
          {Object.entries(preview).map(([label, count]) => (
            <div key={label} className="bg-zinc-50 px-3 py-2">
              <dt className="text-xs text-zinc-500">{label}</dt>
              <dd className="mt-1 font-semibold text-zinc-900">{count}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <label className="mt-4 block text-sm font-medium text-zinc-700" htmlFor="reset-confirmation">
        Confirmation phrase
      </label>
      <input
        id="reset-confirmation"
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        placeholder="RESET PILOT DATA"
        className="mt-1 h-10 w-full border border-zinc-300 px-3 text-sm outline-none focus:border-rose-500"
      />
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isWorking || !token}
          className="h-10 border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-700 hover:border-zinc-500 disabled:opacity-50"
          onClick={() => void submit("preview")}
        >
          Preview erase
        </button>
        <button
          type="button"
          disabled={isWorking || !token || confirmation !== "RESET PILOT DATA"}
          className="h-10 border border-rose-700 bg-rose-700 px-4 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50"
          onClick={() => void submit("reset")}
        >
          {isWorking ? "Working..." : "Erase setup data"}
        </button>
      </div>
    </section>
  );
}
