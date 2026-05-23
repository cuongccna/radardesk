import { type SummarizeChangeInput } from "../aiClient";

/**
 * Builds the fixed prompt sent to the AI model.
 * Truncates diff to 3000 characters to stay within token limits.
 */
export function buildSummarizeChangePrompt(input: SummarizeChangeInput): string {
  const truncatedDiff = input.diffText.length > 3000
    ? `${input.diffText.slice(0, 3000)}\n...(truncated)`
    : input.diffText;

  return `You are an analyst for website change monitoring.

Your task:
1. Summarize what changed.
2. Classify business importance.
3. Ignore layout/menu/footer/noise changes.
4. Focus on price, product, policy, promotion, hiring, availability, and important announcements.
5. Explain the business impact, who should care, and the next action.

Importance guidance:
- LOW: cosmetic, wording, navigation, footer, SEO, or low-signal content updates.
- MEDIUM: meaningful content update, new post, minor product or hiring signal.
- HIGH: price, package, product, legal, availability, or competitor move that can affect revenue or roadmap.
- CRITICAL: urgent outage, shutdown, compliance risk, major policy reversal, or immediate customer-impacting change.

Context:
- Website: ${input.monitorName} (${input.url})
- Change type: ${input.changeType.replace(/_/g, " ")}
- Diff:
${truncatedDiff}

Return strict JSON only — no markdown, no explanation:
{
  "summary": "...",
  "importance": "LOW|MEDIUM|HIGH|CRITICAL",
  "reason": "...",
  "businessImpact": "...",
  "recommendedAction": "...",
  "audience": "sales|marketing|product|legal|founder"
}`;
}
