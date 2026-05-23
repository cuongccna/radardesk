import dns from "node:dns";

import { Agent } from "undici";

import { FirecrawlCrawler } from "./firecrawlClient";
import { assertPublicHttpUrl, isPublicIp } from "./publicUrl";

export type CrawledPage = {
  url: string;
  title?: string;
  rawContent: string;
  markdownContent?: string;
  fetchedAt: Date;
};

export interface PageCrawler {
  fetch(url: string): Promise<CrawledPage>;
}

export const maxRedirects = 5;
/** 5 MB default — override with MAX_RESPONSE_BYTES env variable. */
export function getMaxResponseBytes(): number {
  const configured = Number(process.env.MAX_RESPONSE_BYTES);
  return Number.isFinite(configured) && configured > 0 ? configured : 5_000_000;
}
const allowedContentTypes = ["text/html", "text/plain", "application/xhtml+xml", "text/markdown"];
const publicLookupAgent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      lookupPublicAddress(hostname, options, callback);
    },
  },
});

type PublicLookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | dns.LookupAddress[],
  family?: number,
) => void;

export class SimpleFetchCrawler implements PageCrawler {
  async fetch(url: string): Promise<CrawledPage> {
    let currentUrl = (await assertPublicHttpUrl(url)).toString();
    let response: Response | null = null;

    for (let redirectCount = 0; redirectCount <= maxRedirects; redirectCount += 1) {
      response = await fetch(currentUrl, {
        headers: {
          accept: "text/html, text/plain, application/xhtml+xml",
          "user-agent": "RadarDesk/0.1 public-url-monitor",
        },
        redirect: "manual",
        signal: AbortSignal.timeout(getFetchTimeoutMs()),
        ...dispatcherInit(),
      } as RequestInit);

      if (!isRedirect(response.status)) {
        break;
      }

      const location = response.headers.get("location");
      if (!location) {
        throw new Error("Redirect response did not include a location.");
      }

      currentUrl = (await assertPublicHttpUrl(new URL(location, currentUrl).toString())).toString();
    }

    if (!response) {
      throw new Error("Fetch failed.");
    }

    if (!response.ok) {
      throw new Error(`Fetch failed with status ${response.status}.`);
    }

    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (!contentType) {
      throw new Error("Fetched page did not include a content type.");
    }

    if (contentType && !allowedContentTypes.includes(contentType)) {
      throw new Error(`Unsupported content type: ${contentType}.`);
    }

    await assertPublicHttpUrl(response.url || currentUrl);

    const rawContent = await readLimitedText(response);

    return {
      url: response.url || currentUrl,
      title: extractTitle(rawContent),
      rawContent,
      fetchedAt: new Date(),
    };
  }
}

export function getPageCrawler(provider = process.env.CRAWLER_PROVIDER ?? "simple"): PageCrawler {
  if (provider === "firecrawl") {
    return new FirecrawlCrawler();
  }

  return new SimpleFetchCrawler();
}

function isRedirect(status: number) {
  return status >= 300 && status < 400;
}

async function readLimitedText(response: Response) {
  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    totalBytes += value.byteLength;
    if (totalBytes > getMaxResponseBytes()) {
      await reader.cancel();
      throw new Error("Fetched page is too large.");
    }

    chunks.push(value);
  }

  return new TextDecoder().decode(concatChunks(chunks, totalBytes));
}

export async function readLimitedResponseText(response: Response) {
  return readLimitedText(response);
}

export function getFetchTimeoutMs() {
  const configuredTimeout = Number(process.env.CRAWLER_FETCH_TIMEOUT_MS);
  return Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : 10_000;
}

function dispatcherInit() {
  return {
    dispatcher: publicLookupAgent,
  };
}

function lookupPublicAddress(hostname: string, options: unknown, callback: PublicLookupCallback) {
  dns.lookup(
    hostname,
    options as import("node:dns").LookupAllOptions,
    (error: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => {
      if (error) {
        callback(error, "");
        return;
      }

      if (Array.isArray(address)) {
        const publicAddresses = address.filter((entry) => isPublicIp(entry.address));
        if (publicAddresses.length === 0) {
          callback(new Error("Only public website URLs can be crawled."), "");
          return;
        }
        callback(null, publicAddresses);
        return;
      }

      if (!isPublicIp(address)) {
        callback(new Error("Only public website URLs can be crawled."), "");
        return;
      }

      callback(null, address, family);
    },
  );
}

function concatChunks(chunks: Uint8Array[], totalBytes: number) {
  const buffer = new Uint8Array(totalBytes);
  let offset = 0;

  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return buffer;
}

function extractTitle(html: string) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeHtmlEntities(match[1]).trim() : undefined;
}

function decodeHtmlEntities(value: string) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#39;", "'");
}
