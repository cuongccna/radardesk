import { NextResponse } from "next/server";

import { getEmailClient } from "@/lib/email/sendEmail";
import { buildChangeAlertEmail } from "@/lib/email/templates/changeAlertTemplate";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";
import { getTelegramChatId, getTelegramClient, isTelegramEnabled } from "@/lib/telegram/sendTelegram";
import { buildChangeAlertTelegramMessage } from "@/lib/telegram/templates/changeAlertTelegramTemplate";

type RetryNotificationRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RetryNotificationRouteContext) {
  const { id } = await context.params;
  const notification = await prisma.notification.findFirst({
    where: {
      id,
      user: { email: DEMO_USER_EMAIL },
    },
    select: {
      id: true,
      userId: true,
      changeEventId: true,
      channel: true,
      status: true,
      user: {
        select: {
          email: true,
          alertEmail: true,
        },
      },
      changeEvent: {
        select: {
          changeType: true,
          importance: true,
          summary: true,
          aiReason: true,
          businessImpact: true,
          recommendedAction: true,
          audience: true,
          monitor: {
            select: {
              name: true,
              url: true,
            },
          },
        },
      },
    },
  });

  if (!notification) {
    return NextResponse.json({ error: "Notification not found." }, { status: 404 });
  }

  if (notification.status !== "FAILED") {
    return NextResponse.json({ error: "Only failed notifications can be retried." }, { status: 409 });
  }

  const latestAttempt = await prisma.notification.findFirst({
    where: {
      changeEventId: notification.changeEventId,
      channel: notification.channel,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });

  if (latestAttempt?.id !== notification.id) {
    return NextResponse.json(
      { error: "A newer delivery attempt already exists for this channel." },
      { status: 409 },
    );
  }

  const retryAttempt = await prisma.notification.create({
    data: {
      userId: notification.userId,
      changeEventId: notification.changeEventId,
      channel: notification.channel,
      status: "PENDING",
    },
    select: { id: true },
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const reportUrl = `${appUrl}/reports`;
  const content = {
    monitorName: notification.changeEvent.monitor.name,
    url: notification.changeEvent.monitor.url,
    changeType: notification.changeEvent.changeType,
    importance: notification.changeEvent.importance,
    summary: notification.changeEvent.summary ?? "A monitored page changed.",
    reason: notification.changeEvent.aiReason ?? "RadarDesk detected a meaningful change.",
    businessImpact:
      notification.changeEvent.businessImpact ?? "Review the detected change for potential business impact.",
    recommendedAction:
      notification.changeEvent.recommendedAction ?? "Review the report and determine whether follow-up is required.",
    audience: notification.changeEvent.audience ?? "founder",
    reportUrl,
  };

  try {
    if (notification.channel === "EMAIL") {
      const email = buildChangeAlertEmail(content);
      const result = await getEmailClient().send({
        to: notification.user.alertEmail ?? process.env.ALERT_EMAIL ?? notification.user.email,
        subject: email.subject,
        html: email.html,
        text: email.text,
      });

      return NextResponse.json({
        notification: await storeRetryResult(retryAttempt.id, result.success, result.errorMessage),
      });
    }

    if (!isTelegramEnabled()) {
      return NextResponse.json({
        notification: await storeRetryResult(retryAttempt.id, false, "Telegram alerts are not enabled."),
      });
    }

    const chatId = getTelegramChatId();
    if (!chatId) {
      return NextResponse.json({
        notification: await storeRetryResult(retryAttempt.id, false, "TELEGRAM_CHAT_ID is required."),
      });
    }

    const result = await getTelegramClient().send({
      chatId,
      text: buildChangeAlertTelegramMessage(content),
    });

    return NextResponse.json({
      notification: await storeRetryResult(retryAttempt.id, result.success, result.errorMessage),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown notification retry error";
    return NextResponse.json({
      notification: await storeRetryResult(retryAttempt.id, false, message),
    });
  }
}

function storeRetryResult(id: string, success: boolean, errorMessage?: string) {
  return prisma.notification.update({
    where: { id },
    data: {
      status: success ? "SENT" : "FAILED",
      sentAt: success ? new Date() : null,
      errorMessage: success ? null : (errorMessage ?? "Notification delivery failed."),
    },
    select: {
      id: true,
      channel: true,
      status: true,
      sentAt: true,
      errorMessage: true,
      createdAt: true,
    },
  });
}
