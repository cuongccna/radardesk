import { NextResponse } from "next/server";

import { assertPublicHttpUrl } from "@/lib/crawler/publicUrl";
import { listApprovedOfficialSources } from "@/lib/discovery/approvedSources";
import { getRegistrableDomainForUrl, verifyOfficialDiscoverySource } from "@/lib/discovery/sourceVerification";
import { normalizePublicHttpUrl } from "@/lib/discovery/validation";
import { preflightMonitorUrl } from "@/lib/monitorCreation";
import { DEMO_USER_EMAIL } from "@/lib/monitors";
import { prisma } from "@/lib/prisma";

type ApprovalRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: ApprovalRouteContext) {
  const { id } = await context.params;
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const input = payload as {
    vendorName?: unknown;
    evidenceUrl?: unknown;
    evidenceNote?: unknown;
    confirmOfficialSource?: unknown;
  };
  const vendorName = normalizeText(input.vendorName, 120);
  const evidenceUrl = normalizePublicHttpUrl(input.evidenceUrl);
  const evidenceNote = normalizeText(input.evidenceNote, 400);

  if (!vendorName) {
    return NextResponse.json({ error: "Vendor name is required for source approval." }, { status: 400 });
  }
  if (!evidenceUrl) {
    return NextResponse.json({ error: "Evidence URL must be a public http or https URL." }, { status: 400 });
  }
  if (input.confirmOfficialSource !== true) {
    return NextResponse.json(
      { error: "Confirm that this is an official public source before approving it." },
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

  const suggestion = await prisma.discoverySuggestion.findFirst({
    where: { id, session: { userId: user.id } },
    select: { id: true, url: true },
  });
  if (!suggestion) {
    return NextResponse.json({ error: "Discovery suggestion not found." }, { status: 404 });
  }

  const sourceUrl = normalizePublicHttpUrl(suggestion.url);
  if (!sourceUrl) {
    return NextResponse.json({ error: "Suggested URL must be a public http or https URL." }, { status: 400 });
  }

  try {
    await Promise.all([assertPublicHttpUrl(sourceUrl), assertPublicHttpUrl(evidenceUrl)]);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Only public website URLs can be approved." },
      { status: 400 },
    );
  }

  const registrableDomain = getRegistrableDomainForUrl(sourceUrl);
  if (getRegistrableDomainForUrl(evidenceUrl) !== registrableDomain) {
    return NextResponse.json(
      { error: "Evidence URL must be hosted on the same official vendor domain as the selected source." },
      { status: 400 },
    );
  }

  try {
    await preflightMonitorUrl(evidenceUrl);
  } catch (error) {
    return NextResponse.json(
      {
        error: `Evidence URL could not be verified: ${
          error instanceof Error ? error.message : "Selected evidence page could not be reached."
        }`,
      },
      { status: 422 },
    );
  }

  const existingApproval = await prisma.approvedOfficialSource.findUnique({
    where: { userId_registrableDomain: { userId: user.id, registrableDomain } },
    select: { status: true },
  });
  const approvedAt = new Date();

  await prisma.$transaction(async (transaction) => {
    const approval = await transaction.approvedOfficialSource.upsert({
      where: {
        userId_registrableDomain: {
          userId: user.id,
          registrableDomain,
        },
      },
      update: {
        vendorName,
        evidenceUrl,
        evidenceNote,
        status: "APPROVED",
        approvedAt,
        revokedAt: null,
        revokeReason: null,
      },
      create: {
        userId: user.id,
        vendorName,
        registrableDomain,
        evidenceUrl,
        evidenceNote,
        approvedAt,
      },
    });

    await transaction.officialSourceApprovalEvent.create({
      data: {
        sourceId: approval.id,
        action: existingApproval?.status === "REVOKED" ? "REAPPROVED" : "APPROVED",
        evidenceUrl,
        evidenceNote,
      },
    });
  });

  const approvedSources = await listApprovedOfficialSources(user.id);
  const verification = verifyOfficialDiscoverySource(sourceUrl, approvedSources);
  const updatedSuggestion = await prisma.discoverySuggestion.update({
    where: { id: suggestion.id },
    data: verification,
    select: {
      id: true,
      vendorName: true,
      registrableDomain: true,
      verificationStatus: true,
      verificationEvidence: true,
      verificationEvidenceUrl: true,
      verifiedAt: true,
    },
  });

  return NextResponse.json({ suggestion: updatedSuggestion, approval: { vendorName, registrableDomain, evidenceUrl } });
}

function normalizeText(value: unknown, maximumLength: number) {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text ? text.slice(0, maximumLength) : null;
}
