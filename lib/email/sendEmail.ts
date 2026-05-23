import { ConsoleEmailClient } from "./providers/consoleEmailClient";
import { ResendEmailClient } from "./providers/resendEmailClient";

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type SendEmailResult = {
  success: boolean;
  errorMessage?: string;
};

export interface EmailClient {
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

export type EmailClientInstance = ConsoleEmailClient | ResendEmailClient;

/**
 * Returns the email client based on the EMAIL_PROVIDER env variable.
 * Defaults to the console (mock) client if no provider is configured.
 *
 * EMAIL_PROVIDER=console  (default) — logs to stdout, no real email
 * EMAIL_PROVIDER=resend   — sends via Resend API (requires RESEND_API_KEY)
 */
export function getEmailClient(): EmailClient {
  const provider = process.env.EMAIL_PROVIDER ?? "console";

  if (provider === "resend") {
    return new ResendEmailClient();
  }

  return new ConsoleEmailClient();
}
