import { NextResponse } from "next/server";

import { changeEventSelect, DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type ChangesRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: ChangesRouteContext) {
  const { id } = await context.params;

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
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

  const changeEvents = await prisma.changeEvent.findMany({
    where: { monitorId: monitor.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: changeEventSelect,
  });

  return NextResponse.json({ changeEvents });
}
