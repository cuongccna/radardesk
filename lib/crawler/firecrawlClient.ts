import { getFetchTimeoutMs, getMaxResponseBytes, readLimitedResponseText, type CrawledPage, type PageCrawler } from "./fetchPage";
import { assertPublicHttpUrl } from "./publicUrl";

type FirecrawlResponse = {
  success?: boolean;
  data?: {
    url?: string;
    metadata?: {
      title?: string;
      contentType?: string;
    };
    html?: string;
    markdown?: string;
  };
  error?: string;
};

const allowedTargetContentTypes = ["text/html", "text/plain", "application/xhtml+xml", "text/markdown"];

export class FirecrawlCrawler implements PageCrawler {
  async fetch(url: string): Promise<CrawledPage> {
    const publicUrl = (await assertPublicHttpUrl(url)).toString();
    const apiKey = process.env.FIRECRAWL_API_KEY;

    if (!apiKey) {
      throw new Error("FIRECRAWL_API_KEY is required when CRAWLER_PROVIDER=firecrawl.");
    }

    const response = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        url: publicUrl,
        formats: ["html", "markdown"],
      }),
      signal: AbortSignal.timeout(getFetchTimeoutMs()),
    });

    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType && contentType !== "application/json") {
      throw new Error(`Unsupported crawler response type: ${contentType}.`);
    }

    const responseText = await readLimitedResponseText(response);
    const body = parseFirecrawlResponse(responseText);

    if (!response.ok || !body?.data) {
      throw new Error(body?.error ?? `Firecrawl failed with status ${response.status}.`);
    }

    if (!body.data.url) {
      throw new Error("Firecrawl response did not include a final URL.");
    }

    await assertPublicHttpUrl(body.data.url);

    const targetContentType = body.data.metadata?.contentType?.split(";")[0]?.trim().toLowerCase();
    if (!targetContentType) {
      throw new Error("Firecrawl response did not include target content type.");
    }

    if (!allowedTargetContentTypes.includes(targetContentType)) {
      throw new Error(`Unsupported content type: ${targetContentType}.`);
    }

    const rawContent = body.data.html ?? body.data.markdown ?? "";
    const markdownContent = body.data.markdown;
    if (byteLength(rawContent) > getMaxResponseBytes() || byteLength(markdownContent ?? "") > getMaxResponseBytes()) {
      throw new Error("Fetched page is too large.");
    }

    return {
      url: body.data.url ?? publicUrl,
      title: body.data.metadata?.title,
      rawContent,
      markdownContent,
      fetchedAt: new Date(),
    };
  }
}

function parseFirecrawlResponse(responseText: string) {
  try {
    return JSON.parse(responseText) as FirecrawlResponse;
  } catch {
    return null;
  }
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).byteLength;
}
