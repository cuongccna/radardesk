import { NextResponse } from "next/server";

import { changeEventSelect, DEMO_USER_EMAIL, monitorSelect } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type ReportView = "pilot" | "qa";

export async function GET(request?: Request) {
  const view = getReportView(request);
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const changeEvents = await prisma.changeEvent.findMany({
    where: {
      monitor:
        view === "qa"
          ? { userId: user.id, isTest: true }
          : { userId: user.id, isPilot: true, isTest: false },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      ...changeEventSelect,
      monitor: {
        select: {
          id: monitorSelect.id,
          name: monitorSelect.name,
          url: monitorSelect.url,
          isTest: monitorSelect.isTest,
          isPilot: monitorSelect.isPilot,
        },
      },
      previousSnapshot: {
        select: {
          id: true,
          contentHash: true,
          createdAt: true,
        },
      },
      currentSnapshot: {
        select: {
          id: true,
          contentHash: true,
          createdAt: true,
        },
      },
      notifications: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          errorMessage: true,
          createdAt: true,
        },
      },
    },
  });

  return NextResponse.json({ changeEvents, view });
}

function getReportView(request?: Request): ReportView {
  if (!request) return "pilot";

  const view = new URL(request.url).searchParams.get("view");
  return view === "qa" ? "qa" : "pilot";
}
