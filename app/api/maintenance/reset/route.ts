import { NextResponse } from "next/server";

import { deleteExternalWatchForMonitor } from "@/lib/changedetection/sync";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

const resetConfirmation = "RESET PILOT DATA";

export async function POST(request: Request) {
  const expectedToken = process.env.PILOT_SETUP_RESET_TOKEN;
  if (!expectedToken) {
    return NextResponse.json({ error: "Pilot setup reset is not enabled." }, { status: 503 });
  }

  if (request.headers.get("x-setup-token") !== expectedToken) {
    return NextResponse.json({ error: "Setup token is invalid." }, { status: 401 });
  }

  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const action = (payload as { action?: unknown }).action;
  if (action !== "preview" && action !== "reset") {
    return NextResponse.json({ error: "Action must be preview or reset." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });
  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 404 });
  }

  const preview = await getResetPreview(user.id);
  if (action === "preview") {
    return NextResponse.json({ preview, confirmation: resetConfirmation });
  }

  if ((payload as { confirmation?: unknown }).confirmation !== resetConfirmation) {
    return NextResponse.json(
      { error: `Type ${resetConfirmation} to erase setup and monitoring data.` },
      { status: 400 },
    );
  }

  const monitors = await prisma.monitor.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      name: true,
      externalProvider: true,
      externalWatchId: true,
    },
  });

  for (const monitor of monitors) {
    await deleteExternalWatchForMonitor(monitor);
  }

  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { userId: user.id } }),
    prisma.changeEvent.deleteMany({ where: { monitor: { userId: user.id } } }),
    prisma.snapshot.deleteMany({ where: { monitor: { userId: user.id } } }),
    prisma.monitorRun.deleteMany({ where: { monitor: { userId: user.id } } }),
    prisma.discoverySuggestion.deleteMany({ where: { session: { userId: user.id } } }),
    prisma.discoverySession.deleteMany({ where: { userId: user.id } }),
    prisma.approvedOfficialSource.deleteMany({ where: { userId: user.id } }),
    prisma.monitor.deleteMany({ where: { userId: user.id } }),
    prisma.cronInvocation.deleteMany(),
    prisma.user.update({
      where: { id: user.id },
      data: {
        alertEmail: null,
        minImportance: "HIGH",
        defaultFrequency: "DAILY",
      },
    }),
  ]);

  return NextResponse.json({ ok: true, erased: preview });
}

async function getResetPreview(userId: string) {
  const [monitors, snapshots, changeEvents, notifications, monitorRuns, discoverySessions, approvedOfficialSources, cronInvocations] =
    await Promise.all([
      prisma.monitor.count({ where: { userId } }),
      prisma.snapshot.count({ where: { monitor: { userId } } }),
      prisma.changeEvent.count({ where: { monitor: { userId } } }),
      prisma.notification.count({ where: { userId } }),
      prisma.monitorRun.count({ where: { monitor: { userId } } }),
      prisma.discoverySession.count({ where: { userId } }),
      prisma.approvedOfficialSource.count({ where: { userId } }),
      prisma.cronInvocation.count(),
    ]);

  return {
    monitors,
    snapshots,
    changeEvents,
    notifications,
    monitorRuns,
    discoverySessions,
    approvedOfficialSources,
    cronInvocations,
  };
}
