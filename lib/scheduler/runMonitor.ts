import { getAIClient } from "@/lib/ai/aiClient";
import { getPageCrawler } from "@/lib/crawler/fetchPage";
import {
  fetchChangedetectionSnapshotPage,
  shouldUseChangedetectionSnapshotSource,
} from "@/lib/changedetection/source";
import { classifyRuleBased } from "@/lib/diff/classifyRuleBased";
import { compareSnapshot } from "@/lib/diff/compareSnapshot";
import { hashContent } from "@/lib/diff/hashContent";
import { normalizeContent } from "@/lib/diff/normalizeContent";
import { getEmailClient } from "@/lib/email/sendEmail";
import { buildChangeAlertEmail } from "@/lib/email/templates/changeAlertTemplate";
import { changeEventSelect, MIN_CHANGE_RATIO, snapshotSelect } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";
import {
  getTelegramChatId,
  getTelegramClient,
  isTelegramEnabled,
} from "@/lib/telegram/sendTelegram";
import { buildChangeAlertTelegramMessage } from "@/lib/telegram/templates/changeAlertTelegramTemplate";

/** Minimal monitor shape needed to execute a run. */
export type MonitorInput = {
  id: string;
  name: string;
  url: string;
  externalProvider?: string | null;
  externalWatchId?: string | null;
};

/** User info needed for notification logging and email targeting. */
export type UserInput = {
  id: string;
  email: string;
  /** Optional override destination for email alerts (falls back to ALERT_EMAIL env, then user.email). */
  alertEmail: string | null;
  /** Minimum importance level that triggers an email alert (default: HIGH). */
  minImportance: string;
};

/** Numeric rank for importance levels — higher is more important. */
const IMPORTANCE_RANK: Record<string, number> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
};

function meetsThreshold(importance: string, minImportance: string): boolean {
  return (IMPORTANCE_RANK[importance] ?? 0) >= (IMPORTANCE_RANK[minImportance] ?? 2);
}

type MonitorUpdate = {
  id: string;
  status: string;
  lastRunAt: Date | null;
};

type SnapshotResult = {
  id: string;
  monitorId: string;
  contentHash: string;
  title: string | null;
  normalizedContent: string;
  createdAt: Date;
};

type ChangeEventResult = {
  id: string;
  monitorId: string;
  previousSnapshotId: string;
  currentSnapshotId: string;
  changeType: string;
  importance: string;
  summary: string | null;
  diffText: string;
  aiReason: string | null;
  businessImpact: string | null;
  recommendedAction: string | null;
  audience: string | null;
  createdAt: Date;
};

export type RunMonitorResult = {
  monitorUpdate: MonitorUpdate;
  snapshot: SnapshotResult | null;
  changeEvent: ChangeEventResult | null;
  /** true when content was identical to the previous snapshot */
  unchanged: boolean;
  /** set when the crawl itself failed */
  errorMessage: string | null;
};

/**
 * Core monitor execution logic shared by both the manual run API route and
 * the automated scheduler.
 *
 * Flow:
 *   Crawl → Normalize → Hash → Compare → Diff → AI → Email → Notification
 */
export async function runMonitor(monitor: MonitorInput, user: UserInput): Promise<RunMonitorResult> {
  try {
    const crawledPage = shouldUseChangedetectionSnapshotSource(monitor)
      ? await fetchChangedetectionSnapshotPage(monitor)
      : await getPageCrawler().fetch(monitor.url);
    const rawContent = crawledPage.markdownContent ?? crawledPage.rawContent;
    const normalizedContent = normalizeContent(rawContent);
    const contentHash = hashContent(normalizedContent);
    const fetchedAt = crawledPage.fetchedAt;

    const latestSnapshot = await prisma.snapshot.findFirst({
      where: { monitorId: monitor.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, contentHash: true, normalizedContent: true },
    });

    // ── First run ──────────────────────────────────────────────────────────
    if (!latestSnapshot) {
      const snapshot = await prisma.snapshot.create({
        data: {
          monitorId: monitor.id,
          contentHash,
          rawContent: crawledPage.rawContent,
          normalizedContent,
          title: crawledPage.title,
          createdAt: fetchedAt,
        },
        select: snapshotSelect,
      });

      const monitorUpdate = await prisma.monitor.update({
        where: { id: monitor.id },
        data: { lastRunAt: fetchedAt, status: "ACTIVE" },
        select: { id: true, status: true, lastRunAt: true },
      });

      return { monitorUpdate, snapshot, changeEvent: null, unchanged: false, errorMessage: null };
    }

    // ── Unchanged ─────────────────────────────────────────────────────────
    if (latestSnapshot.contentHash === contentHash) {
      const monitorUpdate = await prisma.monitor.update({
        where: { id: monitor.id },
        data: { lastRunAt: fetchedAt, status: "ACTIVE" },
        select: { id: true, status: true, lastRunAt: true },
      });

      return { monitorUpdate, snapshot: null, changeEvent: null, unchanged: true, errorMessage: null };
    }

    // ── Content changed — create new snapshot ─────────────────────────────
    const snapshot = await prisma.snapshot.create({
      data: {
        monitorId: monitor.id,
        contentHash,
        rawContent: crawledPage.rawContent,
        normalizedContent,
        title: crawledPage.title,
        createdAt: fetchedAt,
      },
      select: snapshotSelect,
    });

    const monitorUpdate = await prisma.monitor.update({
      where: { id: monitor.id },
      data: { lastRunAt: fetchedAt, status: "ACTIVE" },
      select: { id: true, status: true, lastRunAt: true },
    });

    const comparison = compareSnapshot(latestSnapshot.normalizedContent, normalizedContent);

    // ── Below noise threshold ─────────────────────────────────────────────
    if (comparison.changeRatio < MIN_CHANGE_RATIO) {
      return { monitorUpdate, snapshot, changeEvent: null, unchanged: false, errorMessage: null };
    }

    // ── Above threshold — classify and create ChangeEvent ─────────────────
    const changeType = classifyRuleBased(comparison.diffText);

    const changeEvent = await prisma.changeEvent.create({
      data: {
        monitorId: monitor.id,
        previousSnapshotId: latestSnapshot.id,
        currentSnapshotId: snapshot.id,
        changeType,
        importance: "MEDIUM",
        diffText: comparison.diffText,
      },
      select: { id: true },
    });

    // ── AI summarize ──────────────────────────────────────────────────────
    let aiSummary: string;
    let aiImportance: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    let aiReason: string;
    let aiBusinessImpact: string;
    let aiRecommendedAction: string;
    let aiAudience: "sales" | "marketing" | "product" | "legal" | "founder";

    try {
      const aiOutput = await getAIClient().summarizeChange({
        url: monitor.url,
        monitorName: monitor.name,
        changeType,
        diffText: comparison.diffText,
      });
      aiSummary = aiOutput.summary;
      aiImportance = aiOutput.importance;
      aiReason = aiOutput.reason;
      aiBusinessImpact = aiOutput.businessImpact;
      aiRecommendedAction = aiOutput.recommendedAction;
      aiAudience = aiOutput.audience;
    } catch (aiError) {
      console.error("[AI] summarizeChange failed:", aiError);
      const typeLabel = changeType.replace(/_/g, " ").toLowerCase();
      aiSummary = `${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)} detected on ${monitor.name}.`;
      aiImportance = "MEDIUM";
      aiReason = "AI failed, fallback used";
      aiBusinessImpact = "RadarDesk detected a meaningful website change, but AI analysis was unavailable.";
      aiRecommendedAction = "Review the diff manually and decide whether the owning team needs to respond.";
      aiAudience = "founder";
    }

    const updatedChangeEvent = await prisma.changeEvent.update({
      where: { id: changeEvent.id },
      data: {
        summary: aiSummary,
        importance: aiImportance,
        aiReason,
        businessImpact: aiBusinessImpact,
        recommendedAction: aiRecommendedAction,
        audience: aiAudience,
      },
      select: changeEventSelect,
    });

    // ── Immediate alerts — Email/Telegram send only when the threshold is met ──
    if (meetsThreshold(aiImportance, user.minImportance)) {
      const alertTo = user.alertEmail ?? process.env.ALERT_EMAIL ?? user.email;
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const reportUrl = `${appUrl}/reports`;
      const emailContent = buildChangeAlertEmail({
        monitorName: monitor.name,
        url: monitor.url,
        changeType,
        importance: aiImportance,
        summary: aiSummary,
        reason: aiReason,
        businessImpact: aiBusinessImpact,
        recommendedAction: aiRecommendedAction,
        audience: aiAudience,
        reportUrl,
      });

      let notificationStatus: "SENT" | "FAILED" = "SENT";
      let notificationError: string | undefined;
      let sentAt: Date | undefined;

      try {
        const result = await getEmailClient().send({
          to: alertTo,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
        });

        if (result.success) {
          sentAt = new Date();
        } else {
          notificationStatus = "FAILED";
          notificationError = result.errorMessage;
        }
      } catch (emailError) {
        notificationStatus = "FAILED";
        notificationError = emailError instanceof Error ? emailError.message : "Unknown email error";
        console.error("[Email] send failed:", emailError);
      }

      await prisma.notification.create({
        data: {
          userId: user.id,
          changeEventId: updatedChangeEvent.id,
          channel: "EMAIL",
          status: notificationStatus,
          sentAt: sentAt ?? null,
          errorMessage: notificationError ?? null,
        },
      });

      if (isTelegramEnabled()) {
        const telegramChatId = getTelegramChatId();
        const telegramMessage = buildChangeAlertTelegramMessage({
          monitorName: monitor.name,
          url: monitor.url,
          changeType,
          importance: aiImportance,
          summary: aiSummary,
          reason: aiReason,
          businessImpact: aiBusinessImpact,
          recommendedAction: aiRecommendedAction,
          audience: aiAudience,
          reportUrl,
        });

        let telegramStatus: "SENT" | "FAILED" = "SENT";
        let telegramError: string | undefined;
        let telegramSentAt: Date | undefined;

        try {
          if (!telegramChatId) {
            throw new Error("TELEGRAM_CHAT_ID is required when TELEGRAM_ENABLED=true.");
          }

          const result = await getTelegramClient().send({
            chatId: telegramChatId,
            text: telegramMessage,
          });

          if (result.success) {
            telegramSentAt = new Date();
          } else {
            telegramStatus = "FAILED";
            telegramError = result.errorMessage;
          }
        } catch (telegramSendError) {
          telegramStatus = "FAILED";
          telegramError = telegramSendError instanceof Error
            ? telegramSendError.message
            : "Unknown Telegram error";
          console.error("[Telegram] send failed:", telegramSendError);
        }

        await prisma.notification.create({
          data: {
            userId: user.id,
            changeEventId: updatedChangeEvent.id,
            channel: "TELEGRAM",
            status: telegramStatus,
            sentAt: telegramSentAt ?? null,
            errorMessage: telegramError ?? null,
          },
        });
      }
    }

    return {
      monitorUpdate,
      snapshot,
      changeEvent: updatedChangeEvent as ChangeEventResult,
      unchanged: false,
      errorMessage: null,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Could not run monitor.";

    await prisma.monitor.update({
      where: { id: monitor.id },
      data: { status: "ERROR", lastRunAt: new Date() },
    });

    return {
      monitorUpdate: { id: monitor.id, status: "ERROR", lastRunAt: new Date() },
      snapshot: null,
      changeEvent: null,
      unchanged: false,
      errorMessage,
    };
  }
}
