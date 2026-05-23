import { type AIClient, type SummarizeChangeInput, type SummarizeChangeOutput } from "../aiClient";

/**
 * Console mock AI client — used when no AI provider is configured.
 * Returns a deterministic summary so the app works without any API key.
 */
export class ConsoleAIClient implements AIClient {
  summarizeChange(input: SummarizeChangeInput): Promise<SummarizeChangeOutput> {
    const typeLabel = input.changeType.replace(/_/g, " ").toLowerCase();
    console.log(`[AI Console] summarizeChange called for ${input.url} (${typeLabel})`);

    return Promise.resolve({
      summary: `${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)} detected on ${input.monitorName}.`,
      importance: "MEDIUM",
      reason: "AI provider is not configured. Using console mock.",
      businessImpact: "Review this change to decide whether it affects positioning, pricing, or customer messaging.",
      recommendedAction: "Assign the alert to the owner closest to this website and compare it with recent snapshots.",
      audience: "founder",
    });
  }
}
