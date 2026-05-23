import { getDomain } from "tldts";

export type DiscoveryVerificationStatus = "UNVERIFIED" | "OFFICIAL_VERIFIED";

type OfficialVendorSource = {
  vendorName: string;
  registrableDomains: string[];
  evidenceUrl: string;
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

export function verifyOfficialDiscoverySource(url: string): DiscoverySourceVerification {
  const hostname = new URL(url).hostname.toLowerCase();
  const registrableDomain = getDomain(hostname) ?? hostname;
  const vendor = officialVendorSources.find((item) =>
    item.registrableDomains.includes(registrableDomain),
  );

  if (!vendor) {
    return {
      vendorName: null,
      registrableDomain,
      verificationStatus: "UNVERIFIED",
      verificationEvidence:
        "This domain is not in the approved official vendor registry. Review its ownership before monitoring.",
      verificationEvidenceUrl: null,
      verifiedAt: null,
    };
  }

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
