import { normalizePublicHttpUrl } from "@/lib/discovery/validation";
import { type DiscoveryCandidate, type UrlDiscoveryInput, type UrlDiscoveryProvider } from "@/lib/discovery/types";

export type SearchResult = {
  url: string;
  title: string;
  snippet: string;
  sourceRank: number;
  query: string;
};

type ScoredResult = SearchResult & {
  category: DiscoveryCategory;
  confidence: number;
  isOfficialSource: boolean;
};

export type DiscoveryCategory = "pricing" | "product" | "blog" | "changelog" | "landing" | "other";
type MarketProfile = {
  officialDomains: string[];
  contentDomains: string[];
};

const categoryLabels: Record<DiscoveryCategory, string> = {
  pricing: "Pricing",
  product: "Product",
  blog: "Blog or news",
  changelog: "Changelog",
  landing: "Landing page",
  other: "Public page",
};

const blockedHostnames = new Set([
  "duckduckgo.com",
  "www.duckduckgo.com",
  "google.com",
  "www.google.com",
  "bing.com",
  "www.bing.com",
  "facebook.com",
  "www.facebook.com",
  "linkedin.com",
  "www.linkedin.com",
  "youtube.com",
  "www.youtube.com",
  "scribd.com",
  "www.scribd.com",
  "wordpress.com",
  "www.wordpress.com",
  "blogspot.com",
  "www.blogspot.com",
]);

export class SearchDiscoveryProvider implements UrlDiscoveryProvider {
  name = "search";

  async discover(input: UrlDiscoveryInput): Promise<DiscoveryCandidate[]> {
    const maxResults = input.maxResults ?? 8;
    const queries = buildSearchQueries(input.query);
    const rawResults = [
      ...buildKnownMarketSeedResults(input.query),
      ...(await collectSearchResults(queries)),
    ];
    const scoredResults = await validateAndScoreResults(input.query, rawResults, maxResults * 8);
    const selectedResults = selectDiverseResults(scoredResults, maxResults);

    return selectedResults.map((result, index) => ({
      url: result.url,
      title: buildTitle(result),
      description: buildDescription(result),
      reason: buildReason(input.query, result),
      confidence: result.confidence,
      sourceProvider: this.name,
      sourceRank: index + 1,
    }));
  }
}

export function buildSearchQueries(query: string) {
  const normalized = query.trim().replace(/\s+/g, " ");
  const lower = normalized.toLowerCase();
  const queries = [
    `${normalized} pricing bảng giá`,
    `${normalized} product features tính năng sản phẩm`,
    `${normalized} blog tin tức cập nhật`,
    `${normalized} changelog release notes`,
    `${normalized} official website trang chủ`,
  ];

  if (lower.includes("crm") && (lower.includes("việt nam") || lower.includes("viet nam"))) {
    queries.unshift(
      "bảng giá phần mềm CRM Việt Nam",
      "MISA AMIS CRM báo giá",
      "MISA AMIS CRM tính năng",
      "MISA AMIS CRM blog",
      "Getfly CRM bảng giá",
      "Getfly CRM tính năng",
      "Getfly CRM blog",
      "SlimCRM bảng giá",
      "SlimCRM tính năng",
      "SlimCRM blog",
      "CRMOnline bảng giá",
      "CloudGO CRM bảng giá",
    );
  }

  return Array.from(new Set(queries)).slice(0, 18);
}

export function buildKnownMarketSeedResults(query: string): SearchResult[] {
  const lower = query.toLowerCase();
  if (!lower.includes("crm") || (!lower.includes("việt nam") && !lower.includes("viet nam"))) {
    return [];
  }

  const seedUrls = [
    {
      url: "https://amis.misa.vn/bang-gia-phan-mem-misa-amis-crm/",
      title: "Bảng giá phần mềm MISA AMIS CRM",
      snippet: "Official pricing page for MISA AMIS CRM.",
    },
    {
      url: "https://amis.misa.vn/crm-ai/",
      title: "Tính năng MISA AMIS CRM AI",
      snippet: "Official product page for MISA AMIS CRM.",
    },
    {
      url: "https://amis.misa.vn/tinh-nang-moi-amis-crm/",
      title: "Tính năng mới AMIS CRM",
      snippet: "Official AMIS CRM product update page.",
    },
    {
      url: "https://getfly.vn/bang-gia.html",
      title: "Bảng giá phần mềm CRM Getfly",
      snippet: "Official pricing page for Getfly CRM.",
    },
    {
      url: "https://getfly.vn/tinh-nang-crm.html",
      title: "Tính năng CRM Getfly",
      snippet: "Official product feature page for Getfly CRM.",
    },
    {
      url: "https://getfly.vn/en/blog.html",
      title: "Getfly CRM Blog",
      snippet: "Official blog and updates page for Getfly CRM.",
    },
    {
      url: "https://slimcrm.vn/bang-gia.html",
      title: "Bảng giá SlimCRM",
      snippet: "Official pricing page for SlimCRM.",
    },
    {
      url: "https://blog.slimcrm.vn/",
      title: "SlimCRM Blog",
      snippet: "Official SlimCRM blog and resources page.",
    },
    {
      url: "https://crmonline.vn/bang-gia-crm",
      title: "Bảng giá CRMOnline",
      snippet: "Official pricing page for CRMOnline.",
    },
    {
      url: "https://cloudgo.vn/bang-gia-phan-mem-chuyen-doi-so",
      title: "Bảng giá phần mềm CRM CloudGO",
      snippet: "Official pricing page for CloudGO CRM.",
    },
  ];

  return seedUrls.map((seed, index) => ({
    ...seed,
    sourceRank: index + 1,
    query: "Known CRM Vietnam official source",
  }));
}

export function parseDuckDuckGoResults(html: string, query: string): SearchResult[] {
  const results: SearchResult[] = [];
  const resultPattern = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;

  let match: RegExpExecArray | null;
  while ((match = resultPattern.exec(html)) && results.length < 12) {
    const url = normalizeSearchResultUrl(match[1]);
    if (!url || isBlockedUrl(url)) {
      continue;
    }

    results.push({
      url,
      title: cleanHtml(match[2]),
      snippet: extractDuckDuckGoSnippet(html, resultPattern.lastIndex),
      sourceRank: results.length + 1,
      query,
    });
  }

  return results;
}

function extractDuckDuckGoSnippet(html: string, startIndex: number) {
  const nextResultIndex = html.indexOf("result__a", startIndex);
  const resultBlock = html.slice(startIndex, nextResultIndex === -1 ? startIndex + 2500 : nextResultIndex);
  const snippetMatch = resultBlock.match(
    /<(?:a|div)[^>]+class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div)>/,
  );

  return cleanHtml(snippetMatch?.[1] ?? "");
}

async function collectSearchResults(queries: string[]) {
  const seen = new Set<string>();
  const results: SearchResult[] = [];

  for (const query of queries) {
    const searchResults = (await fetchDuckDuckGoResults(query)).slice(0, 4);
    for (const result of searchResults) {
      const normalizedUrl = normalizePublicHttpUrl(result.url);
      if (!normalizedUrl || seen.has(normalizedUrl) || isBlockedUrl(normalizedUrl)) {
        continue;
      }

      seen.add(normalizedUrl);
      results.push({ ...result, url: normalizedUrl });
    }
  }

  return results;
}

async function fetchDuckDuckGoResults(query: string) {
  const url = `https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      accept: "text/html",
      "user-agent": "RadarDesk/0.1 public-url-discovery",
    },
    signal: AbortSignal.timeout(getSearchTimeoutMs()),
  });

  if (!response.ok) {
    return [];
  }

  return parseDuckDuckGoResults(await response.text(), query);
}

async function validateAndScoreResults(userQuery: string, results: SearchResult[], limit: number) {
  const scored: ScoredResult[] = [];
  const marketProfile = getMarketProfile(userQuery);

  for (const result of results) {
    if (scored.length >= limit) {
      break;
    }

    if (!isRelevantToQuery(userQuery, result, marketProfile)) {
      continue;
    }

    const reachableUrl = await preflightResultUrl(result.url);
    if (!reachableUrl) {
      continue;
    }

    const reachableResult = { ...result, url: reachableUrl };
    const category = categorizeResult(reachableResult);
    const isOfficialSource = isOfficialHost(reachableUrl, marketProfile) &&
      !isReviewOrComparisonPage(reachableResult);
    scored.push({
      ...result,
      url: reachableUrl,
      category,
      confidence: scoreResult({ ...result, url: reachableUrl }, category, marketProfile),
      isOfficialSource,
    });
  }

  return scored.sort((a, b) => b.confidence - a.confidence || a.sourceRank - b.sourceRank);
}

function selectDiverseResults(results: ScoredResult[], maxResults: number) {
  const selected: ScoredResult[] = [];
  const selectedUrls = new Set<string>();
  const selectedHostCounts = new Map<string, number>();
  const categoryOrder: DiscoveryCategory[] = ["pricing", "product", "changelog", "blog", "landing"];

  for (const category of categoryOrder) {
    const perCategoryTarget = category === "pricing" ? 3 : 2;
    for (const result of results.filter((item) => item.category === category)) {
      if (selected.length >= maxResults || selected.filter((item) => item.category === category).length >= perCategoryTarget) {
        break;
      }
      if (canSelectResult(result, selectedUrls, selectedHostCounts)) {
        markSelectedResult(result, selectedUrls, selectedHostCounts);
        selected.push(result);
      }
    }
  }

  for (const result of results) {
    if (selected.length >= maxResults) {
      break;
    }
    if (canSelectResult(result, selectedUrls, selectedHostCounts)) {
      markSelectedResult(result, selectedUrls, selectedHostCounts);
      selected.push(result);
    }
  }

  return selected;
}

function canSelectResult(
  result: ScoredResult,
  selectedUrls: Set<string>,
  selectedHostCounts: Map<string, number>,
) {
  const hostname = hostnameFromUrl(result.url);
  const maxPerHost = result.isOfficialSource ? 3 : 1;
  return !selectedUrls.has(result.url) && (selectedHostCounts.get(hostname) ?? 0) < maxPerHost;
}

function markSelectedResult(
  result: ScoredResult,
  selectedUrls: Set<string>,
  selectedHostCounts: Map<string, number>,
) {
  const hostname = hostnameFromUrl(result.url);
  selectedUrls.add(result.url);
  selectedHostCounts.set(hostname, (selectedHostCounts.get(hostname) ?? 0) + 1);
}

async function preflightResultUrl(url: string) {
  let currentUrl = url;

  try {
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      const response = await fetch(currentUrl, {
        method: "GET",
        headers: {
          accept: "text/html, text/plain, application/xhtml+xml",
          "user-agent": "RadarDesk/0.1 public-url-discovery",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(getPreflightTimeoutMs()),
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) return null;

        const redirectedUrl = normalizePublicHttpUrl(new URL(location, currentUrl).toString());
        if (!redirectedUrl || isBlockedUrl(redirectedUrl)) return null;
        currentUrl = redirectedUrl;
        continue;
      }

      if (!response.ok) return null;

      const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (contentType && !["text/html", "text/plain", "application/xhtml+xml", "text/markdown"].includes(contentType)) {
        return null;
      }

      return currentUrl;
    }
  } catch {
    return null;
  }

  return null;
}

function normalizeSearchResultUrl(value: string) {
  const htmlDecoded = decodeHtmlEntities(value).trim();
  const absoluteUrl = htmlDecoded.startsWith("//") ? `https:${htmlDecoded}` : htmlDecoded;

  try {
    const url = new URL(absoluteUrl);
    if (url.hostname.endsWith("duckduckgo.com") && url.pathname === "/l/") {
      return url.searchParams.get("uddg");
    }

    return absoluteUrl;
  } catch {
    return null;
  }
}

function isBlockedUrl(value: string) {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return blockedHostnames.has(hostname) || hostname.endsWith(".blogspot.com") || hostname.endsWith(".wordpress.com");
  } catch {
    return true;
  }
}

function isRelevantToQuery(userQuery: string, result: SearchResult, marketProfile: MarketProfile) {
  const query = userQuery.toLowerCase();
  const haystack = `${result.url} ${result.title} ${result.snippet}`.toLowerCase();

  if (query.includes("crm") && !haystack.includes("crm")) {
    return false;
  }

  if (
    (query.includes("việt nam") || query.includes("viet nam")) &&
    !matchesAny(haystack, [".vn", "viet", "việt", "misa", "getfly", "slimcrm", "cloudgo", "cogover"])
  ) {
    return false;
  }

  return isOfficialHost(result.url, marketProfile) || !isReviewOrComparisonPage(result);
}

function categorizeResult(result: SearchResult): DiscoveryCategory {
  const strongHaystack = `${result.url} ${result.title}`.toLowerCase();
  const fullHaystack = `${strongHaystack} ${result.snippet}`.toLowerCase();
  if (matchesAny(strongHaystack, ["pricing", "price", "bảng giá", "bao-gia", "bang-gia"])) {
    return "pricing";
  }
  if (matchesAny(strongHaystack, ["changelog", "release notes", "release-notes", "cập nhật", "cap-nhat", "tính năng mới", "tinh-nang-moi"])) {
    return "changelog";
  }
  if (matchesAny(strongHaystack, ["features", "feature", "tính năng", "tinh-nang", "sản phẩm", "san-pham", "product"])) {
    return "product";
  }
  if (matchesAny(fullHaystack, ["blog", "news", "tin tức", "tin-tuc", "bài viết", "bai-viet"])) {
    return "blog";
  }

  return likelyLandingPage(result.url) ? "landing" : "other";
}

export function scoreSearchResultForDiscovery(
  result: SearchResult,
  category: DiscoveryCategory,
  marketProfile = getMarketProfile(""),
) {
  const host = new URL(result.url).hostname.toLowerCase();
  const path = new URL(result.url).pathname.toLowerCase();
  const rankScore = Math.max(0, 28 - result.sourceRank * 2);
  const categoryScore: Record<DiscoveryCategory, number> = {
    pricing: 34,
    product: 26,
    changelog: 25,
    landing: 22,
    blog: 18,
    other: 10,
  };
  const localeScore = host.endsWith(".vn") || result.url.toLowerCase().includes("viet") ? 8 : 0;
  const officialBoost = isOfficialHost(result.url, marketProfile) && !isReviewOrComparisonPage(result) ? 18 : 0;
  const contentPenalty = isContentHost(host, marketProfile) ? -18 : 0;
  const lowSignalPenalty = isReviewOrComparisonPage(result) ? -24 : 0;
  const articlePenalty = !isOfficialHost(result.url, marketProfile) && isArticlePath(result.url) ? -8 : 0;
  const categoryPathBoost = pathLooksLikeCategory(path, category) ? 8 : 0;

  return clamp(
    45 +
      rankScore +
      categoryScore[category] +
      localeScore +
      officialBoost +
      categoryPathBoost +
      contentPenalty +
      lowSignalPenalty +
      articlePenalty,
    35,
    98,
  );
}

function scoreResult(result: SearchResult, category: DiscoveryCategory, marketProfile: MarketProfile) {
  return scoreSearchResultForDiscovery(result, category, marketProfile);
}

function buildTitle(result: ScoredResult) {
  return `${categoryLabels[result.category]} - ${stripCategoryPrefix(result.title) || new URL(result.url).hostname}`;
}

function buildDescription(result: ScoredResult) {
  const snippet = result.snippet ? ` Search snippet: ${result.snippet}` : "";
  return `${categoryLabels[result.category]} page found through public web search and verified as reachable.${snippet}`.slice(0, 420);
}

function buildReason(query: string, result: ScoredResult) {
  return `Matched the request "${query}" via query "${result.query}". RadarDesk can assess this page for ${categoryLabels[result.category].toLowerCase()} changes after its source is verified.`;
}

function likelyLandingPage(url: string) {
  try {
    const pathname = new URL(url).pathname.replace(/\/+$/, "");
    return pathname === "";
  } catch {
    return false;
  }
}

function matchesAny(value: string, needles: string[]) {
  return needles.some((needle) => value.includes(needle));
}

function getMarketProfile(query: string): MarketProfile {
  const lower = query.toLowerCase();
  if (lower.includes("crm") && (lower.includes("việt nam") || lower.includes("viet nam"))) {
    return {
      officialDomains: [
        "misa.vn",
        "amis.misa.vn",
        "helpcrm.misa.vn",
        "getfly.vn",
        "slimcrm.vn",
        "crmonline.vn",
        "cloudgo.vn",
      ],
      contentDomains: [
        "bizfly.vn",
        "sheet.com.vn",
        "salekit.io",
        "brandsvietnam.com",
        "softmaster.vn",
        "accnet.vn",
        "mytour.vn",
        "topcv.vn",
        "wikipedia.org",
      ],
    };
  }

  return {
    officialDomains: [],
    contentDomains: ["brandsvietnam.com", "topcv.vn", "wikipedia.org"],
  };
}

function isOfficialHost(url: string, marketProfile: MarketProfile) {
  const hostname = hostnameFromUrl(url);
  return marketProfile.officialDomains.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

function isContentHost(hostname: string, marketProfile: MarketProfile) {
  return marketProfile.contentDomains.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

function isReviewOrComparisonPage(result: SearchResult) {
  const url = new URL(result.url);
  const haystack = `${url.pathname} ${result.title} ${result.snippet}`.toLowerCase();
  return matchesAny(haystack, [
    "/review",
    "review",
    "/so-sanh",
    "so sánh",
    "so sanh",
    "/top-",
    " top ",
  ]);
}

function isArticlePath(url: string) {
  const path = new URL(url).pathname.toLowerCase();
  return matchesAny(path, ["/blog/", "/techblog/", "/tin-tuc/", "/news/"]);
}

function stripCategoryPrefix(title: string) {
  return title.replace(/^(official\s+)?(pricing|product|blog or news|blog|changelog|landing page|public page)\s+-\s+/i, "");
}

function pathLooksLikeCategory(path: string, category: DiscoveryCategory) {
  const categoryNeedles: Record<DiscoveryCategory, string[]> = {
    pricing: ["bang-gia", "bao-gia", "pricing", "price"],
    product: ["tinh-nang", "features", "product", "san-pham"],
    changelog: ["tinh-nang-moi", "changelog", "release"],
    blog: ["blog", "tin-tuc", "news"],
    landing: ["/"],
    other: [],
  };
  return categoryNeedles[category].some((needle) => path.includes(needle));
}

function hostnameFromUrl(url: string) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function cleanHtml(value: string) {
  return decodeHtmlEntities(value)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(value: string) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#39;", "'")
    .replace(/&#(x?[0-9a-f]+);/gi, (_, code: string) => {
      const parsed = code.toLowerCase().startsWith("x")
        ? Number.parseInt(code.slice(1), 16)
        : Number.parseInt(code, 10);
      return Number.isFinite(parsed) ? String.fromCodePoint(parsed) : "";
    });
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.floor(value), min), max);
}

function getSearchTimeoutMs() {
  const configured = Number(process.env.DISCOVERY_SEARCH_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : 12_000;
}

function getPreflightTimeoutMs() {
  const configured = Number(process.env.DISCOVERY_PREFLIGHT_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : 8_000;
}
