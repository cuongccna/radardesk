import type { EmailClient, SendEmailInput, SendEmailResult } from "../sendEmail";

/**
 * Sends transactional email via the Resend API.
 * Requires:
 *   RESEND_API_KEY  — your Resend API key
 *   RESEND_FROM_EMAIL — sender address (default: "RadarDesk <alerts@radardesk.local>")
 */
export class ResendEmailClient implements EmailClient {
  private readonly apiKey: string;
  private readonly fromEmail: string;

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new Error("RESEND_API_KEY is required for the Resend email provider.");
    }
    this.apiKey = apiKey;
    this.fromEmail = process.env.RESEND_FROM_EMAIL ?? "RadarDesk <alerts@radardesk.local>";
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          from: this.fromEmail,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        return {
          success: false,
          errorMessage: `Resend API error ${response.status}: ${body}`,
        };
      }

      return { success: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return { success: false, errorMessage: message };
    }
  }
}
