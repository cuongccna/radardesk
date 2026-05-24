import { NextResponse } from "next/server";

import { assertPublicHttpUrl } from "@/lib/crawler/publicUrl";
import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { discoverySessionSelect, discoverySuggestionSelect } from "@/lib/discovery/types";
import { normalizePublicHttpUrl } from "@/lib/discovery/validation";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = payload as { url?: unknown; title?: unknown };
  const url = normalizePublicHttpUrl(input.url);
  if (!url) {
    return NextResponse.json({ error: "URL must be a public http or https URL." }, { status: 400 });
  }

  try {
    await assertPublicHttpUrl(url);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Only public website URLs can be monitored." },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Demo user not found." }, { status: 500 });
  }

  const approvedSources = await listApprovedOfficialSources(user.id);
  const verification = verifyOfficialDiscoverySource(url, approvedSources);
  const title = cleanTitle(input.title) ?? `${verification.vendorName ?? new URL(url).hostname} - Official page`;
  const session = await prisma.discoverySession.create({
    data: {
      userId: user.id,
      query: `Known official URL: ${url}`,
      provider: "manual",
      status: "COMPLETED",
      suggestions: {
        create: {
          url,
          title,
          description: "Public URL submitted directly for official-source verification.",
          reason: "The pilot operator already knows this page and wants to confirm it before monitoring.",
          confidence: verification.verificationStatus === "OFFICIAL_VERIFIED" ? 100 : 40,
          sourceProvider: "manual",
          sourceRank: 1,
          ...verification,
        },
      },
    },
    select: {
      ...discoverySessionSelect,
      suggestions: {
        orderBy: { sourceRank: "asc" },
        select: discoverySuggestionSelect,
      },
    },
  });

  return NextResponse.json({ session });
}

function cleanTitle(value: unknown) {
  if (typeof value !== "string") return null;

  const title = value.trim().replace(/\s+/g, " ");
  return title ? title.slice(0, 160) : null;
}
