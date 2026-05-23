import { ConsoleDiscoveryProvider } from "@/lib/discovery/providers/consoleDiscoveryProvider";
import { GeminiDiscoveryProvider } from "@/lib/discovery/providers/geminiDiscoveryProvider";
import { SearchDiscoveryProvider } from "@/lib/discovery/providers/searchDiscoveryProvider";
import { type UrlDiscoveryProvider } from "@/lib/discovery/types";

export function getUrlDiscoveryProvider(): UrlDiscoveryProvider {
  const provider = process.env.DISCOVERY_PROVIDER ?? "console";

  if (provider === "search") {
    return new SearchDiscoveryProvider();
  }

  if (provider === "gemini") {
    return new GeminiDiscoveryProvider();
  }

  return new ConsoleDiscoveryProvider();
}
