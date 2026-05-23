import { NextResponse } from "next/server";

import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

const feedbackVerdicts = ["USEFUL", "NOT_USEFUL", "TOO_NOISY", "WRONG_SOURCE"] as const;
type FeedbackVerdict = (typeof feedbackVerdicts)[number];

type FeedbackRouteContext = {
  params: Promise<{ id: string }>;
};

function isFeedbackVerdict(value: unknown): value is FeedbackVerdict {
  return feedbackVerdicts.includes(value as FeedbackVerdict);
}

export async function PATCH(request: Request, context: FeedbackRouteContext) {
  const { id } = await context.params;
  const payload = await request.json().catch(() => null);

  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = payload as Record<string, unknown>;
  const verdict = input.verdict;
  const actionTaken = input.actionTaken ?? false;
  const note = typeof input.note === "string" ? input.note.trim() : "";

  if (verdict !== null && !isFeedbackVerdict(verdict)) {
    return NextResponse.json(
      { error: `verdict must be one of: ${feedbackVerdicts.join(", ")}, or null.` },
      { status: 400 },
    );
  }

  if (typeof actionTaken !== "boolean") {
    return NextResponse.json({ error: "actionTaken must be a boolean." }, { status: 400 });
  }

  if ("note" in input && typeof input.note !== "string" && input.note !== null) {
    return NextResponse.json({ error: "note must be text or null." }, { status: 400 });
  }

  if (note.length > 500) {
    return NextResponse.json({ error: "note must be 500 characters or fewer." }, { status: 400 });
  }

  if (verdict === null && (actionTaken || note)) {
    return NextResponse.json({ error: "Choose a verdict before recording an action or note." }, { status: 400 });
  }

  const event = await prisma.changeEvent.findFirst({
    where: {
      id,
      monitor: { user: { email: DEMO_USER_EMAIL } },
    },
    select: { id: true },
  });

  if (!event) {
    return NextResponse.json({ error: "Change event not found." }, { status: 404 });
  }

  const feedbackAt = verdict === null ? null : new Date();
  const updated = await prisma.changeEvent.update({
    where: { id: event.id },
    data: {
      feedbackVerdict: verdict,
      feedbackActionTaken: verdict === null ? false : actionTaken,
      feedbackNote: verdict === null || note.length === 0 ? null : note,
      feedbackAt,
    },
    select: {
      id: true,
      feedbackVerdict: true,
      feedbackActionTaken: true,
      feedbackNote: true,
      feedbackAt: true,
    },
  });

  return NextResponse.json({ feedback: updated });
}
