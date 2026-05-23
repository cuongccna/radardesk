import { NextResponse } from "next/server";

import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { discoverySessionSelect, discoverySuggestionSelect } from "@/lib/discovery/types";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type DiscoverySessionRouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: DiscoverySessionRouteContext) {
  const { id } = await context.params;
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const session = await prisma.discoverySession.findFirst({
    where: { id, userId: user.id },
    select: {
      ...discoverySessionSelect,
      suggestions: {
        orderBy: { sourceRank: "asc" },
        select: discoverySuggestionSelect,
      },
    },
  });

  if (!session) {
    return NextResponse.json({ error: "Discovery session not found." }, { status: 404 });
  }

  return NextResponse.json({
    session: {
      ...session,
      suggestions: session.suggestions.map((suggestion) => ({
        ...suggestion,
        ...verifyOfficialDiscoverySource(suggestion.url),
      })),
    },
  });
}
