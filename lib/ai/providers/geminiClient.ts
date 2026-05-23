import { type AIClient, type SummarizeChangeInput, type SummarizeChangeOutput } from "../aiClient";
import { parseAIResponse } from "../parseAIResponse";
import { buildSummarizeChangePrompt } from "../prompts/summarizeChangePrompt";

const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

type GeminiGenerateContentResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

const responseJsonSchema = {
  type: "object",
  properties: {
    summary: {
      type: "string",
      description: "Short human-readable summary of the meaningful website change.",
    },
    importance: {
      type: "string",
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      description: "Business importance of the detected change.",
    },
    reason: {
      type: "string",
      description: "Brief explanation for the selected importance level.",
    },
    businessImpact: {
      type: "string",
      description: "Customer-facing explanation of why this change matters for the business.",
    },
    recommendedAction: {
      type: "string",
      description: "Specific next step the customer should take after reading the alert.",
    },
    audience: {
      type: "string",
      enum: ["sales", "marketing", "product", "legal", "founder"],
      description: "Primary business audience that should own the follow-up.",
    },
  },
  required: ["summary", "importance", "reason", "businessImpact", "recommendedAction", "audience"],
};

/**
 * Gemini-backed AI client.
 * Requires GEMINI_API_KEY in the environment.
 * Uses GEMINI_MODEL (default: gemini-2.5-flash) to keep latency and cost low.
 */
export class GeminiClient implements AIClient {
  private readonly apiKey: string;
  private readonly model: string;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is required when AI_PROVIDER=gemini.");
    }

    this.apiKey = apiKey;
    this.model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  }

  async summarizeChange(input: SummarizeChangeInput): Promise<SummarizeChangeOutput> {
    const prompt = buildSummarizeChangePrompt(input);
    const response = await fetch(this.buildGenerateContentUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 512,
          responseMimeType: "application/json",
          responseJsonSchema: responseJsonSchema,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API returned ${response.status}: ${response.statusText}`);
    }

    const body = (await response.json()) as GeminiGenerateContentResponse;
    const rawContent = body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";

    const parsed = parseAIResponse(rawContent);
    if (!parsed) {
      throw new Error("Gemini response could not be parsed as valid JSON.");
    }

    return parsed;
  }

  private buildGenerateContentUrl() {
    const modelName = this.model.startsWith("models/") ? this.model : `models/${this.model}`;
    return `${GEMINI_API_BASE_URL}/${modelName}:generateContent`;
  }
}
