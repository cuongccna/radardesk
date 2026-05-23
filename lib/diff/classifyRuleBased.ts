import { type ChangeType } from "@/app/generated/prisma/client";

const PROMOTION_KEYWORDS = /promotion|sale|discount|offer|coupon|deal/i;
const PRICE_KEYWORDS = /price|pricing|\$|vnd|đồng/i;
const JOB_KEYWORDS = /job|hiring|career|tuy[eê]n\s*d[uụ]ng|vacancy|recruit/i;
const POLICY_KEYWORDS = /policy|policies|terms|privacy|refund|compliance|gdpr/i;

/**
 * Classifies the type of change based on keywords found in the diff text.
 * Uses rule-based matching only — no AI.
 */
export function classifyRuleBased(diffText: string): ChangeType {
  if (PROMOTION_KEYWORDS.test(diffText)) {
    return "PROMOTION";
  }

  if (PRICE_KEYWORDS.test(diffText)) {
    return "PRICE_CHANGE";
  }

  if (JOB_KEYWORDS.test(diffText)) {
    return "JOB_POSTING";
  }

  if (POLICY_KEYWORDS.test(diffText)) {
    return "POLICY_CHANGE";
  }

  return "CONTENT_CHANGE";
}
