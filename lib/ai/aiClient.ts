import { ConsoleAIClient } from "./providers/consoleClient";
import { GeminiClient } from "./providers/geminiClient";

export type SummarizeChangeInput = {
  url: string;
  monitorName: string;
  changeType: string;
  diffText: string;
};

export type SummarizeChangeOutput = {
  summary: string;
  importance: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  reason: string;
  businessImpact: string;
  recommendedAction: string;
  audience: "sales" | "marketing" | "product" | "legal" | "founder";
};

export interface AIClient {
  summarizeChange(input: SummarizeChangeInput): Promise<SummarizeChangeOutput>;
}

export type AIClientInstance = ConsoleAIClient | GeminiClient;

/**
 * Returns the AI client based on the AI_PROVIDER env variable.
 * Defaults to the console (mock) client if no provider is configured.
 */
export function getAIClient(): AIClient {
  const provider = process.env.AI_PROVIDER ?? "console";

  if (provider === "gemini") {
    return new GeminiClient();
  }

  return new ConsoleAIClient();
}
