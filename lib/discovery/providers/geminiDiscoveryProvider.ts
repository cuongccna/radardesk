import { type DiscoveryCandidate, type UrlDiscoveryInput, type UrlDiscoveryProvider } from "@/lib/discovery/types";

const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

type GeminiDiscoveryResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
};

type GeminiDiscoveryPayload = {
  suggestions?: Array<{
    url?: unknown;
    title?: unknown;
    description?: unknown;
    reason?: unknown;
    confidence?: unknown;
  }>;
};

export class GeminiDiscoveryProvider implements UrlDiscoveryProvider {
  name = "gemini";

  private readonly apiKey: string;
  private readonly model: string;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is required when DISCOVERY_PROVIDER=gemini.");
    }

    this.apiKey = apiKey;
    this.model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  }

  async discover(input: UrlDiscoveryInput): Promise<DiscoveryCandidate[]> {
    const maxResults = input.maxResults ?? 8;
    const response = await fetch(this.buildGenerateContentUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": this.apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: buildDiscoveryPrompt(input.query, maxResults) }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini discovery returned ${response.status}: ${response.statusText}`);
    }

    const body = (await response.json()) as GeminiDiscoveryResponse;
    const rawContent = body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";
    const payload = parseDiscoveryPayload(rawContent);

    return (payload.suggestions ?? []).map((suggestion, index) => ({
      url: String(suggestion.url ?? ""),
      title: String(suggestion.title ?? ""),
      description: String(suggestion.description ?? ""),
      reason: String(suggestion.reason ?? ""),
      confidence: Number(suggestion.confidence ?? 60),
      sourceProvider: this.name,
      sourceRank: index + 1,
    }));
  }

  private buildGenerateContentUrl() {
    const modelName = this.model.startsWith("models/") ? this.model : `models/${this.model}`;
    return `${GEMINI_API_BASE_URL}/${modelName}:generateContent`;
  }
}

function buildDiscoveryPrompt(query: string, maxResults: number) {
  return `You are RadarDesk's public URL discovery analyst.

User monitoring request:
${query}

Find up to ${maxResults} real, public, monitor-worthy web pages that match this request.

Rules:
- Return only public http/https URLs.
- Prefer official pricing, changelog, blog/news, policy, status, careers, docs, or product pages.
- Do not invent URLs.
- Do not include login, private dashboard, CAPTCHA, checkout, or account pages.
- Each suggestion must explain what the page is and why it is useful to monitor.
- Confidence is 1-100 and should be conservative.

Return ONLY a JSON object in this exact format:
{
  "suggestions": [
    {
      "url": "https://example.com/pricing",
      "title": "Example Pricing",
      "description": "Public pricing page for Example product.",
      "reason": "Matches the request because...",
      "confidence": 85
    }
  ]
}`;
}

function parseDiscoveryPayload(rawContent: string): GeminiDiscoveryPayload {
  try {
    const cleaned = rawContent
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```\s*$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as GeminiDiscoveryPayload;
    return parsed && typeof parsed === "object" ? parsed : { suggestions: [] };
  } catch {
    throw new Error("Gemini discovery response could not be parsed as valid JSON.");
  }
}
