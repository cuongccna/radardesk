import { NextResponse } from "next/server";

import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

const importanceLevels = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const frequencyValues = ["DAILY", "EVERY_6_HOURS", "WEEKLY", "MANUAL"] as const;

type Importance = (typeof importanceLevels)[number];
type Frequency = (typeof frequencyValues)[number];

function isImportance(v: unknown): v is Importance {
  return importanceLevels.includes(v as Importance);
}

function isFrequency(v: unknown): v is Frequency {
  return frequencyValues.includes(v as Frequency);
}

/**
 * GET /api/settings
 * Returns the demo user's alert settings.
 */
export async function GET() {
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { alertEmail: true, minImportance: true, defaultFrequency: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  return NextResponse.json({ settings: user });
}

/**
 * PATCH /api/settings
 * Accepts: { alertEmail?, minImportance?, defaultFrequency? }
 * Updates only the fields provided.
 */
export async function PATCH(request: Request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const data: {
    alertEmail?: string | null;
    minImportance?: Importance;
    defaultFrequency?: Frequency;
  } = {};

  if ("alertEmail" in payload) {
    const v = (payload as Record<string, unknown>).alertEmail;
    if (v === null || v === "") {
      data.alertEmail = null;
    } else if (typeof v === "string" && v.includes("@")) {
      data.alertEmail = v.trim();
    } else {
      return NextResponse.json({ error: "alertEmail must be a valid email or null." }, { status: 400 });
    }
  }

  if ("minImportance" in payload) {
    const v = (payload as Record<string, unknown>).minImportance;
    if (!isImportance(v)) {
      return NextResponse.json(
        { error: `minImportance must be one of: ${importanceLevels.join(", ")}.` },
        { status: 400 },
      );
    }
    data.minImportance = v;
  }

  if ("defaultFrequency" in payload) {
    const v = (payload as Record<string, unknown>).defaultFrequency;
    if (!isFrequency(v)) {
      return NextResponse.json(
        { error: `defaultFrequency must be one of: ${frequencyValues.join(", ")}.` },
        { status: 400 },
      );
    }
    data.defaultFrequency = v;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "No valid fields provided." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email: DEMO_USER_EMAIL } });
  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const updated = await prisma.user.update({
    where: { email: DEMO_USER_EMAIL },
    data,
    select: { alertEmail: true, minImportance: true, defaultFrequency: true },
  });

  return NextResponse.json({ settings: updated });
}
