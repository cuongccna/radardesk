import { NextResponse } from "next/server";

import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";
import { runMonitor } from "@/lib/scheduler/runMonitor";

type RunMonitorRouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function POST(_request: Request, context: RunMonitorRouteContext) {
  const { id } = await context.params;

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true, email: true, alertEmail: true, minImportance: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const monitor = await prisma.monitor.findFirst({
    where: { id, userId: user.id },
  });

  if (!monitor) {
    return NextResponse.json({ error: "Monitor not found." }, { status: 404 });
  }
  if (!monitor.isTest && monitor.pauseReason === "SOURCE_REVOKED") {
    return NextResponse.json(
      { error: "Scan blocked because this monitor's official-source approval was revoked." },
      { status: 409 },
    );
  }

  const result = await runMonitor(
    {
      id: monitor.id,
      name: monitor.name,
      url: monitor.url,
      externalProvider: monitor.externalProvider,
      externalWatchId: monitor.externalWatchId,
    },
    { id: user.id, email: user.email, alertEmail: user.alertEmail, minImportance: user.minImportance },
  );

  if (result.errorMessage) {
    return NextResponse.json({ error: result.errorMessage }, { status: 502 });
  }

  return NextResponse.json({
    monitor: result.monitorUpdate,
    snapshot: result.snapshot,
    changeEvent: result.changeEvent,
    ...(result.unchanged ? { unchanged: true } : {}),
  });
}
