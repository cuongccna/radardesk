import { getDomain } from "tldts";

export type DiscoveryVerificationStatus = "UNVERIFIED" | "OFFICIAL_VERIFIED";

type OfficialVendorSource = {
  vendorName: string;
  registrableDomains: string[];
  evidenceUrl: string;
};

export type ApprovedOfficialSourceRecord = {
  vendorName: string;
  registrableDomain: string;
  evidenceUrl: string;
  approvedAt: Date;
  status: "APPROVED" | "REVOKED";
};

export type DiscoverySourceVerification = {
  vendorName: string | null;
  registrableDomain: string | null;
  verificationStatus: DiscoveryVerificationStatus;
  verificationEvidence: string;
  verificationEvidenceUrl: string | null;
  verifiedAt: Date | null;
};

const officialVendorSources: OfficialVendorSource[] = [
  {
    vendorName: "MISA AMIS CRM",
    registrableDomains: ["misa.vn"],
    evidenceUrl: "https://amis.misa.vn/crm-ai/",
  },
  {
    vendorName: "Getfly CRM",
    registrableDomains: ["getfly.vn"],
    evidenceUrl: "https://getfly.vn/tinh-nang-crm.html",
  },
  {
    vendorName: "SlimCRM",
    registrableDomains: ["slimcrm.vn"],
    evidenceUrl: "https://slimcrm.vn/bang-gia.html",
  },
  {
    vendorName: "CRMOnline",
    registrableDomains: ["crmonline.vn"],
    evidenceUrl: "https://crmonline.vn/bang-gia-crm",
  },
  {
    vendorName: "CloudGO CRM",
    registrableDomains: ["cloudgo.vn"],
    evidenceUrl: "https://cloudgo.vn/bang-gia-phan-mem-chuyen-doi-so",
  },
  {
    vendorName: "Base CRM",
    registrableDomains: ["base.vn"],
    evidenceUrl: "https://base.vn/crm",
  },
  {
    vendorName: "Viindoo CRM",
    registrableDomains: ["viindoo.com"],
    evidenceUrl: "https://viindoo.com/vi/intro/crm-vi",
  },
];

export function verifyOfficialDiscoverySource(
  url: string,
  approvedSources: readonly ApprovedOfficialSourceRecord[] = [],
): DiscoverySourceVerification {
  const registrableDomain = getRegistrableDomainForUrl(url);
  const sourceDecision = approvedSources.find((item) => item.registrableDomain === registrableDomain);

  if (sourceDecision?.status === "REVOKED") {
    return {
      vendorName: sourceDecision.vendorName,
      registrableDomain,
      verificationStatus: "UNVERIFIED",
      verificationEvidence:
        `Approval for ${registrableDomain} was revoked. Monitoring is paused until official-source evidence is reviewed and approved again.`,
      verificationEvidenceUrl: sourceDecision.evidenceUrl,
      verifiedAt: null,
    };
  }

  const vendor = officialVendorSources.find((item) =>
    item.registrableDomains.includes(registrableDomain),
  );

  if (vendor) {
    return {
      vendorName: vendor.vendorName,
      registrableDomain,
      verificationStatus: "OFFICIAL_VERIFIED",
      verificationEvidence:
        `The domain ${registrableDomain} is registered in the pilot source registry for ${vendor.vendorName}. ` +
        "Selecting this page confirms it as an approved official source for monitoring.",
      verificationEvidenceUrl: vendor.evidenceUrl,
      verifiedAt: new Date(),
    };
  }

  const approvedSource = sourceDecision?.status === "APPROVED" ? sourceDecision : null;
  if (approvedSource) {
    return {
      vendorName: approvedSource.vendorName,
      registrableDomain,
      verificationStatus: "OFFICIAL_VERIFIED",
      verificationEvidence:
        `The domain ${registrableDomain} was approved as an official public source for ${approvedSource.vendorName} ` +
        `on ${approvedSource.approvedAt.toISOString().slice(0, 10)} using recorded evidence.`,
      verificationEvidenceUrl: approvedSource.evidenceUrl,
      verifiedAt: approvedSource.approvedAt,
    };
  }

  return {
    vendorName: null,
    registrableDomain,
    verificationStatus: "UNVERIFIED",
    verificationEvidence:
      "This domain has not been approved as an official source. Review vendor-owned evidence and approve it before monitoring.",
    verificationEvidenceUrl: null,
    verifiedAt: null,
  };
}

export function getRegistrableDomainForUrl(url: string) {
  const hostname = new URL(url).hostname.toLowerCase();
  return getDomain(hostname) ?? hostname;
}

export function getOfficialRegistrySources() {
  return officialVendorSources.flatMap((source) =>
    source.registrableDomains.map((registrableDomain) => ({
      vendorName: source.vendorName,
      registrableDomain,
      evidenceUrl: source.evidenceUrl,
    })),
  );
}
