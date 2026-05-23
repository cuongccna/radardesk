import { NextResponse } from "next/server";

import { getUrlDiscoveryProvider } from "@/lib/discovery/client";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { discoveryPromptSuggestions } from "@/lib/discovery/suggestions";
import { discoverySessionSelect, discoverySuggestionSelect } from "@/lib/discovery/types";
import {
  normalizeDiscoveryCandidates,
  normalizeDiscoveryQuery,
  normalizeMaxResults,
} from "@/lib/discovery/validation";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const sessions = await prisma.discoverySession.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      ...discoverySessionSelect,
      suggestions: {
        orderBy: { sourceRank: "asc" },
        select: discoverySuggestionSelect,
      },
    },
  });

  return NextResponse.json({
    sessions: sessions.map(withCurrentVerification),
    promptSuggestions: discoveryPromptSuggestions,
  });
}

function withCurrentVerification<T extends { suggestions: Array<{ url: string }> }>(session: T) {
  return {
    ...session,
    suggestions: session.suggestions.map((suggestion) => ({
      ...suggestion,
      ...verifyOfficialDiscoverySource(suggestion.url),
    })),
  };
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const normalizedQuery = normalizeDiscoveryQuery((payload as { query?: unknown }).query);
  if ("error" in normalizedQuery) {
    return NextResponse.json({ error: normalizedQuery.error }, { status: 400 });
  }

  const maxResults = normalizeMaxResults((payload as { maxResults?: unknown }).maxResults);

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const providerName = process.env.DISCOVERY_PROVIDER ?? "console";
  const session = await prisma.discoverySession.create({
    data: {
      userId: user.id,
      query: normalizedQuery.query,
      provider: providerName,
      status: "PENDING",
    },
    select: discoverySessionSelect,
  });

  try {
    const provider = getUrlDiscoveryProvider();
    const candidates = await provider.discover({ query: normalizedQuery.query, maxResults });
    const suggestions = normalizeDiscoveryCandidates(candidates, maxResults);

    if (suggestions.length > 0) {
      await prisma.discoverySuggestion.createMany({
        data: suggestions.map((suggestion, index) => {
          const verification = verifyOfficialDiscoverySource(suggestion.url);

          return {
            sessionId: session.id,
            url: suggestion.url,
            title: suggestion.title,
            description: suggestion.description,
            reason: suggestion.reason,
            confidence: suggestion.confidence,
            sourceProvider: suggestion.sourceProvider,
            sourceRank: suggestion.sourceRank || index + 1,
            ...verification,
          };
        }),
        skipDuplicates: true,
      });
    }

    const completed = await prisma.discoverySession.update({
      where: { id: session.id },
      data: { status: "COMPLETED", provider: provider.name },
      select: {
        ...discoverySessionSelect,
        suggestions: {
          orderBy: { sourceRank: "asc" },
          select: discoverySuggestionSelect,
        },
      },
    });

    return NextResponse.json({ session: completed });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Could not discover URLs.";
    const failed = await prisma.discoverySession.update({
      where: { id: session.id },
      data: { status: "FAILED", errorMessage },
      select: discoverySessionSelect,
    });

    return NextResponse.json({ error: errorMessage, session: failed }, { status: 502 });
  }
}
