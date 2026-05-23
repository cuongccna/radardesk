import { type SummarizeChangeOutput } from "./aiClient";

const validImportances = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
const validAudiences = ["sales", "marketing", "product", "legal", "founder"] as const;

/**
 * Safely parses an AI response string into a structured output.
 * Returns null if parsing fails or required fields are missing/invalid.
 * Strips markdown code fences before parsing.
 */
export function parseAIResponse(raw: string): SummarizeChangeOutput | null {
  try {
    // Strip ```json ... ``` or ``` ... ``` wrappers
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/, "")
      .trim();

    const parsed: unknown = JSON.parse(cleaned);

    if (!parsed || typeof parsed !== "object") return null;

    const obj = parsed as Record<string, unknown>;

    if (typeof obj.summary !== "string" || obj.summary.trim() === "") return null;
    if (typeof obj.importance !== "string") return null;
    if (typeof obj.reason !== "string" || obj.reason.trim() === "") return null;
    if (typeof obj.businessImpact !== "string" || obj.businessImpact.trim() === "") return null;
    if (typeof obj.recommendedAction !== "string" || obj.recommendedAction.trim() === "") return null;
    if (typeof obj.audience !== "string") return null;

    const importance = obj.importance as string;
    if (!(validImportances as readonly string[]).includes(importance)) return null;

    const audience = obj.audience as string;
    if (!(validAudiences as readonly string[]).includes(audience)) return null;

    return {
      summary: obj.summary.trim(),
      importance: importance as SummarizeChangeOutput["importance"],
      reason: obj.reason.trim(),
      businessImpact: obj.businessImpact.trim(),
      recommendedAction: obj.recommendedAction.trim(),
      audience: audience as SummarizeChangeOutput["audience"],
    };
  } catch {
    return null;
  }
}
