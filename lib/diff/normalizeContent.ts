export function normalizeContent(input: string): string {
  return stripHtmlNoise(input)
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    // Decode numeric HTML entities before the # character is stripped below
    .replace(/&#x([0-9a-fA-F]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/[#>*_`~[\](){}|\\]/g, " ")
    // Strip relative timestamps that change every minute but carry no business signal.
    // Examples: "2 hours ago", "18 minutes ago", "3 days ago", "just now"
    .replace(/\b(?:just now|\d+\s+(?:second|seconds|minute|minutes|hour|hours|day|days|week|weeks|month|months|year|years)\s+ago)\b/gi, " ")
    // Strip dynamic counters that fluctuate without indicating meaningful change.
    // Examples: "361 points", "208 comments", "5 votes", "12 likes", "47 upvotes"
    .replace(/\b\d+\s+(?:point|points|vote|votes|comment|comments|like|likes|upvote|upvotes|reply|replies|reaction|reactions|view|views)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlNoise(input: string) {
  return input
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<time\b[^>]*>[\s\S]*?<\/time>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}
