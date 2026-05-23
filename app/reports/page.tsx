"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";

import { HumanReadableDiff } from "@/components/diff/HumanReadableDiff";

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
type NotificationChannel = "EMAIL" | "TELEGRAM";
type NotificationStatus = "PENDING" | "SENT" | "FAILED";
type FeedbackVerdict = "USEFUL" | "NOT_USEFUL" | "TOO_NOISY" | "WRONG_SOURCE";
type ReportView = "pilot" | "qa";

type Notification = {
  id: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  sentAt: string | null;
  errorMessage: string | null;
  createdAt: string;
};

type EvidenceSnapshot = {
  id: string;
  contentHash: string;
  createdAt: string;
};

type ChangeEvent = {
  id: string;
  monitorId: string;
  changeType: ChangeType;
  importance: Importance;
  summary: string | null;
  diffText: string;
  aiReason: string | null;
  businessImpact: string | null;
  recommendedAction: string | null;
  audience: string | null;
  feedbackVerdict: FeedbackVerdict | null;
  feedbackActionTaken: boolean;
  feedbackNote: string | null;
  feedbackAt: string | null;
  createdAt: string;
  previousSnapshot: EvidenceSnapshot;
  currentSnapshot: EvidenceSnapshot;
  notifications: Notification[];
  monitor: {
    id: string;
    name: string;
    url: string;
    isTest: boolean;
    isPilot: boolean;
  };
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

const changeTypeStyles: Record<ChangeType, string> = {
  PRICE_CHANGE: "border-amber-200 bg-amber-50 text-amber-700",
  PRODUCT_CHANGE: "border-violet-200 bg-violet-50 text-violet-700",
  POLICY_CHANGE: "border-orange-200 bg-orange-50 text-orange-700",
  JOB_POSTING: "border-teal-200 bg-teal-50 text-teal-700",
  CONTENT_CHANGE: "border-zinc-200 bg-zinc-100 text-zinc-700",
  PROMOTION: "border-emerald-200 bg-emerald-50 text-emerald-700",
  UNKNOWN: "border-zinc-200 bg-zinc-100 text-zinc-600",
  NO_IMPORTANT_CHANGE: "border-zinc-200 bg-zinc-100 text-zinc-500",
};

const notificationStatusStyles: Record<NotificationStatus, string> = {
  SENT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
};

const notificationChannelLabels: Record<NotificationChannel, string> = {
  EMAIL: "Email",
  TELEGRAM: "Telegram",
};

const feedbackOptions: Array<{ value: FeedbackVerdict; label: string }> = [
  { value: "USEFUL", label: "Useful" },
  { value: "NOT_USEFUL", label: "Not useful" },
  { value: "TOO_NOISY", label: "Too noisy" },
  { value: "WRONG_SOURCE", label: "Wrong source" },
];

export default function ReportsPage() {
  const [changeEvents, setChangeEvents] = useState<ChangeEvent[]>([]);
  const [view, setView] = useState<ReportView>("pilot");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; failed: boolean } | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/reports?view=${view}`, { cache: "no-store" });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not load reports.");
        setChangeEvents(body.changeEvents);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [view]);

  async function retryNotification(changeEventId: string, notification: Notification) {
    setRetryingId(notification.id);
    setError(null);
    setRetryMessage(null);

    try {
      const response = await fetch(`/api/notifications/${notification.id}/retry`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not retry alert.");

      const updatedNotification = body.notification as Notification;
      setChangeEvents((current) =>
        current.map((event) =>
          event.id === changeEventId
            ? {
                ...event,
                notifications: [...event.notifications, updatedNotification],
              }
            : event,
        ),
      );

      const label = notificationChannelLabels[updatedNotification.channel];
      setRetryMessage(
        updatedNotification.status === "SENT"
          ? { text: `${label} alert sent.`, failed: false }
          : {
              text: `${label} alert retry failed: ${updatedNotification.errorMessage ?? "delivery failed."}`,
              failed: true,
            },
      );
    } catch (retryError) {
      setError(retryError instanceof Error ? retryError.message : "Could not retry alert.");
    } finally {
      setRetryingId(null);
    }
  }

  async function saveFeedback(
    changeEventId: string,
    input: { verdict: FeedbackVerdict | null; actionTaken: boolean; note: string },
  ) {
    setSavingFeedbackId(changeEventId);
    setFeedbackMessage(null);
    setError(null);

    try {
      const response = await fetch(`/api/reports/${changeEventId}/feedback`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save feedback.");

      setChangeEvents((current) =>
        current.map((event) =>
          event.id === changeEventId
            ? {
                ...event,
                feedbackVerdict: body.feedback.feedbackVerdict,
                feedbackActionTaken: body.feedback.feedbackActionTaken,
                feedbackNote: body.feedback.feedbackNote,
                feedbackAt: body.feedback.feedbackAt,
              }
            : event,
        ),
      );
      setFeedbackMessage({
        text: input.verdict === null ? "Alert review cleared." : "Alert review saved.",
        failed: false,
      });
    } catch (feedbackError) {
      setFeedbackMessage({
        text: feedbackError instanceof Error ? feedbackError.message : "Could not save feedback.",
        failed: true,
      });
    } finally {
      setSavingFeedbackId(null);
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
          <p className="mt-4 text-sm font-medium text-teal-700">RadarDesk</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-normal">Change Reports</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {view === "pilot"
              ? "Verified pilot alerts only. Controlled QA evidence is kept separate."
              : "Controlled QA evidence. These alerts do not count toward pilot value metrics."}
          </p>
        </header>

        <div className="flex w-fit border border-zinc-200 bg-white p-1 text-sm">
          <button
            type="button"
            aria-pressed={view === "pilot"}
            className={`h-9 px-4 font-medium ${view === "pilot" ? "bg-teal-700 text-white" : "text-zinc-700"}`}
            onClick={() => setView("pilot")}
          >
            Pilot reports
          </button>
          <button
            type="button"
            aria-pressed={view === "qa"}
            className={`h-9 px-4 font-medium ${view === "qa" ? "bg-zinc-800 text-white" : "text-zinc-700"}`}
            onClick={() => setView("qa")}
          >
            Controlled QA
          </button>
        </div>

        {error ? (
          <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        ) : null}
        {retryMessage ? (
          <div
            className={`border px-4 py-3 text-sm ${
              retryMessage.failed
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {retryMessage.text}
          </div>
        ) : null}
        {feedbackMessage ? (
          <div
            className={`border px-4 py-3 text-sm ${
              feedbackMessage.failed
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {feedbackMessage.text}
          </div>
        ) : null}

        {isLoading ? (
          <div className="border border-zinc-200 bg-white p-6 text-sm text-zinc-500">Loading reports...</div>
        ) : null}

        {!isLoading && changeEvents.length === 0 ? (
          <div className="border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
            {view === "pilot"
              ? "No verified pilot alerts yet."
              : "No controlled QA alerts yet."}
          </div>
        ) : null}

        {!isLoading && changeEvents.length > 0 ? (
          <div className="flex flex-col gap-3">
            {view === "pilot" ? <FeedbackSummary events={changeEvents} /> : null}
            {changeEvents.map((event) => (
              <section key={event.id} className="border border-zinc-200 bg-white">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex border px-2 py-0.5 text-xs font-semibold ${changeTypeStyles[event.changeType]}`}
                      >
                        {changeTypeLabels[event.changeType]}
                      </span>
                      <span
                        className={`inline-flex border px-2 py-0.5 text-xs font-semibold ${importanceStyles[event.importance]}`}
                      >
                        {event.importance}
                      </span>
                      {event.monitor.isTest ? (
                        <span className="inline-flex border border-zinc-300 bg-zinc-50 px-2 py-0.5 text-xs font-semibold text-zinc-600">
                          Controlled QA
                        </span>
                      ) : null}
                      {event.monitor.isPilot ? (
                        <span className="inline-flex border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800">
                          Pilot
                        </span>
                      ) : null}
                    </div>
                    <Link
                      href={`/monitors/${event.monitor.id}`}
                      className="text-sm font-medium text-zinc-900 hover:text-teal-700"
                    >
                      {event.monitor.name}
                    </Link>
                    {event.summary || event.businessImpact || event.recommendedAction ? (
                      <div className="mt-2 border-l-2 border-teal-600 pl-3">
                        <div className="text-xs font-medium uppercase text-zinc-500">AI assessment</div>
                        {event.summary ? (
                          <p className="mt-1 text-sm text-zinc-700">{event.summary}</p>
                        ) : null}
                        {event.businessImpact ? (
                          <p className="mt-2 text-sm text-zinc-800">
                            <span className="font-medium text-zinc-950">Impact:</span>{" "}
                            {event.businessImpact}
                          </p>
                        ) : null}
                        {event.recommendedAction ? (
                          <p className="text-sm text-zinc-700">
                            <span className="font-medium text-zinc-950">Action:</span>{" "}
                            {event.recommendedAction}
                          </p>
                        ) : null}
                        {event.audience ? (
                          <p className="mt-1 text-xs uppercase tracking-normal text-zinc-500">
                            Suggested owner: {event.audience}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <NotificationDeliveryStatus
                      notifications={event.notifications}
                      retryingId={retryingId}
                      onRetry={(notification) => retryNotification(event.id, notification)}
                    />
                  </div>
                  <div className="shrink-0 text-right text-xs text-zinc-400">
                    {formatDate(event.createdAt)}
                  </div>
                </div>

                <EvidencePanel event={event} />
                <FeedbackPanel
                  key={`${event.id}-${event.feedbackAt ?? "unreviewed"}`}
                  event={event}
                  isSaving={savingFeedbackId === event.id}
                  onSave={(input) => saveFeedback(event.id, input)}
                />
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </main>
  );
}

function FeedbackSummary({ events }: { events: ChangeEvent[] }) {
  const pilotEvents = events.filter((event) => event.monitor.isPilot && !event.monitor.isTest);
  const excludedCount = events.length - pilotEvents.length;
  const reviewed = pilotEvents.filter((event) => event.feedbackVerdict !== null);
  const useful = reviewed.filter((event) => event.feedbackVerdict === "USEFUL").length;
  const noisy = reviewed.filter((event) => event.feedbackVerdict === "TOO_NOISY").length;
  const wrongSource = reviewed.filter((event) => event.feedbackVerdict === "WRONG_SOURCE").length;
  const actions = reviewed.filter((event) => event.feedbackActionTaken).length;
  const usefulRate = reviewed.length === 0 ? "--" : `${Math.round((useful / reviewed.length) * 100)}%`;

  return (
    <section className="border border-zinc-200 bg-white px-4 py-3">
      <h2 className="text-xs font-medium uppercase text-zinc-500">Pilot signal quality</h2>
      {excludedCount > 0 ? (
        <p className="mt-1 text-xs text-zinc-500">
          {excludedCount} non-pilot or controlled QA alert(s) excluded from metrics.
        </p>
      ) : null}
      <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden border border-zinc-200 bg-zinc-200 sm:grid-cols-5">
        <Metric label="Reviewed" value={`${reviewed.length} / ${pilotEvents.length}`} />
        <Metric label="Useful rate" value={usefulRate} />
        <Metric label="Too noisy" value={String(noisy)} />
        <Metric label="Wrong source" value={String(wrongSource)} />
        <Metric label="Actions confirmed" value={String(actions)} />
      </dl>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-zinc-50 px-3 py-2.5">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-1 text-lg font-semibold text-zinc-900">{value}</dd>
    </div>
  );
}

function EvidencePanel({ event }: { event: ChangeEvent }) {
  return (
    <div className="border-t border-zinc-200 px-4 pb-4 pt-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-xs font-medium uppercase text-zinc-500">Verified evidence</h2>
        <p className="text-sm text-zinc-700">Stored normalized before/after comparison.</p>
      </div>
      <dl className="mt-3 grid gap-px overflow-hidden border border-zinc-200 bg-zinc-200 text-sm sm:grid-cols-2">
        <EvidenceValue label="Source URL">
          <a
            href={event.monitor.url}
            className="break-all font-medium text-teal-700 hover:text-teal-900"
            target="_blank"
            rel="noreferrer"
          >
            {event.monitor.url}
          </a>
        </EvidenceValue>
        <EvidenceValue label="Evidence store">RadarDesk stored snapshot record</EvidenceValue>
        <EvidenceValue label="Baseline scan stored">
          <div>{formatDate(event.previousSnapshot.createdAt)}</div>
          <Fingerprint snapshot={event.previousSnapshot} />
        </EvidenceValue>
        <EvidenceValue label="Changed scan stored">
          <div>{formatDate(event.currentSnapshot.createdAt)}</div>
          <Fingerprint snapshot={event.currentSnapshot} />
        </EvidenceValue>
      </dl>
      <HumanReadableDiff diffText={event.diffText} />
    </div>
  );
}

function FeedbackPanel({
  event,
  isSaving,
  onSave,
}: {
  event: ChangeEvent;
  isSaving: boolean;
  onSave: (input: { verdict: FeedbackVerdict | null; actionTaken: boolean; note: string }) => Promise<void>;
}) {
  const [verdict, setVerdict] = useState<FeedbackVerdict | null>(event.feedbackVerdict);
  const [actionTaken, setActionTaken] = useState(event.feedbackActionTaken);
  const [note, setNote] = useState(event.feedbackNote ?? "");

  async function submitFeedback(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    if (!verdict) return;
    await onSave({ verdict, actionTaken, note });
  }

  return (
    <form className="border-t border-zinc-200 px-4 pb-4 pt-3" onSubmit={(submitEvent) => void submitFeedback(submitEvent)}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xs font-medium uppercase text-zinc-500">Your alert review</h2>
          {event.feedbackAt ? (
            <p className="mt-1 text-xs text-zinc-500">Last saved {formatDate(event.feedbackAt)}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Alert review verdict">
        {feedbackOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={verdict === option.value}
            className={`min-h-9 border px-3 text-sm font-medium ${
              verdict === option.value
                ? "border-teal-700 bg-teal-50 text-teal-900"
                : "border-zinc-300 bg-white text-zinc-700 hover:border-teal-400"
            }`}
            onClick={() => setVerdict(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm text-zinc-700">
        <input
          type="checkbox"
          checked={actionTaken}
          disabled={!verdict}
          onChange={(event) => setActionTaken(event.target.checked)}
          className="h-4 w-4 accent-teal-700 disabled:opacity-50"
        />
        This alert led to a business action
      </label>
      <label className="mt-3 block text-xs font-medium text-zinc-500" htmlFor={`feedback-note-${event.id}`}>
        Review note
      </label>
      <textarea
        id={`feedback-note-${event.id}`}
        value={note}
        disabled={!verdict}
        maxLength={500}
        rows={2}
        onChange={(noteEvent) => setNote(noteEvent.target.value)}
        className="mt-1 w-full resize-y border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-800 disabled:bg-zinc-50 disabled:text-zinc-400"
        placeholder="Decision, follow-up, or reason for rating"
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={!verdict || isSaving}
          className="min-h-9 border border-teal-700 bg-teal-700 px-3 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:border-zinc-300 disabled:bg-zinc-200 disabled:text-zinc-500"
        >
          {isSaving ? "Saving..." : "Save review"}
        </button>
        {event.feedbackVerdict ? (
          <button
            type="button"
            disabled={isSaving}
            className="min-h-9 border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 hover:border-zinc-500 disabled:opacity-60"
            onClick={() => void onSave({ verdict: null, actionTaken: false, note: "" })}
          >
            Clear review
          </button>
        ) : null}
      </div>
    </form>
  );
}

function EvidenceValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 bg-zinc-50 px-3 py-2.5">
      <dt className="text-xs font-medium text-zinc-500">{label}</dt>
      <dd className="mt-1 text-zinc-800">{children}</dd>
    </div>
  );
}

function Fingerprint({ snapshot }: { snapshot: EvidenceSnapshot }) {
  return (
    <div className="mt-1 break-all font-mono text-xs text-zinc-500" title={snapshot.contentHash}>
      SHA-256: {snapshot.contentHash} | ID: {snapshot.id}
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function NotificationDeliveryStatus({
  notifications,
  retryingId,
  onRetry,
}: {
  notifications: Notification[];
  retryingId: string | null;
  onRetry: (notification: Notification) => void;
}) {
  const latestByChannel = new Map<NotificationChannel, Notification>();
  const attemptCountByChannel = new Map<NotificationChannel, number>();
  const attempts = notifications.map((notification) => {
    const attemptNumber = (attemptCountByChannel.get(notification.channel) ?? 0) + 1;
    attemptCountByChannel.set(notification.channel, attemptNumber);
    latestByChannel.set(notification.channel, notification);
    return { notification, attemptNumber };
  });

  return (
    <div className="mt-3 border-t border-zinc-100 pt-3">
      <div className="text-xs font-medium uppercase text-zinc-500">Alert delivery</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {(["EMAIL", "TELEGRAM"] as const).map((channel) => {
          const notification = latestByChannel.get(channel);

          return (
            <div
              key={channel}
              className="flex min-h-9 items-center gap-2 border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs"
              title={notification?.errorMessage ?? undefined}
            >
              <span className="font-medium text-zinc-700">{notificationChannelLabels[channel]}</span>
              {notification ? (
                <>
                  <span
                    className={`inline-flex border px-1.5 py-0.5 font-semibold ${notificationStatusStyles[notification.status]}`}
                  >
                    {formatNotificationStatus(notification.status)}
                  </span>
                  {notification.status === "SENT" && notification.sentAt ? (
                    <span className="text-zinc-500">{formatDate(notification.sentAt)}</span>
                  ) : null}
                  {notification.status === "FAILED" && notification.errorMessage ? (
                    <span className="max-w-64 truncate text-rose-700">{notification.errorMessage}</span>
                  ) : null}
                  {notification.status === "FAILED" ? (
                    <button
                      type="button"
                      disabled={retryingId === notification.id}
                      className="ml-1 border border-zinc-300 bg-white px-2 py-0.5 font-medium text-zinc-700 hover:border-teal-400 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                      onClick={() => onRetry(notification)}
                    >
                      {retryingId === notification.id ? "Retrying..." : "Retry"}
                    </button>
                  ) : null}
                </>
              ) : (
                <span className="text-zinc-400">Not sent</span>
              )}
            </div>
          );
        })}
      </div>
      {attempts.length > 0 ? (
        <div className="mt-3 border-t border-zinc-100 pt-3">
          <div className="text-xs font-medium uppercase text-zinc-500">Delivery attempt history</div>
          <div className="mt-2 divide-y divide-zinc-100 border border-zinc-200">
            {attempts.map(({ notification, attemptNumber }) => (
              <div
                key={notification.id}
                className="flex flex-col gap-1 bg-white px-3 py-2 text-xs sm:flex-row sm:items-center sm:gap-3"
              >
                <span className="w-20 font-medium text-zinc-700">
                  {notificationChannelLabels[notification.channel]}
                </span>
                <span className="w-20 text-zinc-500">
                  {attemptNumber === 1 ? "Initial send" : `Retry ${attemptNumber - 1}`}
                </span>
                <span
                  className={`inline-flex w-fit border px-1.5 py-0.5 font-semibold ${notificationStatusStyles[notification.status]}`}
                >
                  {formatNotificationStatus(notification.status)}
                </span>
                <span className="text-zinc-500">Started {formatDate(notification.createdAt)}</span>
                {notification.status === "SENT" && notification.sentAt ? (
                  <span className="text-emerald-700">Sent {formatDate(notification.sentAt)}</span>
                ) : null}
                {notification.status === "FAILED" && notification.errorMessage ? (
                  <span className="break-words text-rose-700">{notification.errorMessage}</span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function formatNotificationStatus(status: NotificationStatus) {
  if (status === "SENT") return "Sent";
  if (status === "FAILED") return "Failed";
  return "Pending";
}
