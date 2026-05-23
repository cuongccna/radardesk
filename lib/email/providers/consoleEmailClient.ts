import type { EmailClient, SendEmailInput, SendEmailResult } from "../sendEmail";

export class ConsoleEmailClient implements EmailClient {
  async send(input: SendEmailInput): Promise<SendEmailResult> {
    console.log("[Email Console] ──────────────────────────────");
    console.log(`[Email Console] To:      ${input.to}`);
    console.log(`[Email Console] Subject: ${input.subject}`);
    console.log(`[Email Console] Text:\n${input.text}`);
    console.log("[Email Console] ──────────────────────────────");
    return { success: true };
  }
}
