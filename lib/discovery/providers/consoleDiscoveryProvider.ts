import { type DiscoveryCandidate, type UrlDiscoveryInput, type UrlDiscoveryProvider } from "@/lib/discovery/types";

const templates = [
  {
    title: "Pricing page",
    path: "/pricing",
    description: "A public pricing page that is useful for tracking packaging, plan, and price changes.",
    reason: "The request asks RadarDesk to watch market or competitor movement where pricing is often a high-signal URL.",
    confidence: 84,
  },
  {
    title: "Changelog page",
    path: "/changelog",
    description: "A public changelog or release notes page for product updates.",
    reason: "Product changelogs often reveal roadmap movement, launches, and feature changes before sales teams hear about them.",
    confidence: 78,
  },
  {
    title: "Careers page",
    path: "/careers",
    description: "A public careers page that can signal hiring plans and team investment.",
    reason: "Hiring pages are useful market signals for sales, product, and founder monitoring.",
    confidence: 70,
  },
];

export class ConsoleDiscoveryProvider implements UrlDiscoveryProvider {
  name = "console";

  async discover(input: UrlDiscoveryInput): Promise<DiscoveryCandidate[]> {
    const slug = input.query
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36) || "market-radar";
    const maxResults = input.maxResults ?? 5;

    return templates.slice(0, maxResults).map((template, index) => ({
      url: `https://${slug}.example.com${template.path}`,
      title: `${template.title}: ${input.query}`,
      description: template.description,
      reason: template.reason,
      confidence: template.confidence,
      sourceProvider: this.name,
      sourceRank: index + 1,
    }));
  }
}
