export type DiscoveryCandidate = {
  url: string;
  title: string;
  description: string;
  reason: string;
  confidence: number;
  sourceProvider: string;
  sourceRank: number;
};

export type UrlDiscoveryInput = {
  query: string;
  maxResults?: number;
};

export interface UrlDiscoveryProvider {
  name: string;
  discover(input: UrlDiscoveryInput): Promise<DiscoveryCandidate[]>;
}

export const discoverySuggestionSelect = {
  id: true,
  sessionId: true,
  monitorId: true,
  url: true,
  title: true,
  description: true,
  reason: true,
  confidence: true,
  sourceProvider: true,
  sourceRank: true,
  vendorName: true,
  registrableDomain: true,
  verificationStatus: true,
  verificationEvidence: true,
  verificationEvidenceUrl: true,
  verifiedAt: true,
  selected: true,
  rejected: true,
  createdAt: true,
  updatedAt: true,
};

export const discoverySessionSelect = {
  id: true,
  userId: true,
  query: true,
  status: true,
  provider: true,
  errorMessage: true,
  createdAt: true,
  updatedAt: true,
};
