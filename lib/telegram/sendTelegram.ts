export type SendTelegramInput = {
  chatId: string;
  text: string;
};

export type SendTelegramResult = {
  success: boolean;
  errorMessage?: string;
};

export interface TelegramClient {
  send(input: SendTelegramInput): Promise<SendTelegramResult>;
}

type TelegramSendMessageResponse = {
  ok: boolean;
  description?: string;
};

export class TelegramBotClient implements TelegramClient {
  private readonly botToken: string;

  constructor(botToken = process.env.TELEGRAM_BOT_TOKEN ?? "") {
    if (!botToken) {
      throw new Error("TELEGRAM_BOT_TOKEN is required when TELEGRAM_ENABLED=true.");
    }

    this.botToken = botToken;
  }

  async send(input: SendTelegramInput): Promise<SendTelegramResult> {
    const response = await fetch(`https://api.telegram.org/bot${this.botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: input.chatId,
        text: input.text,
        disable_web_page_preview: false,
      }),
    });

    const body = (await response.json().catch(() => null)) as TelegramSendMessageResponse | null;
    if (!response.ok || !body?.ok) {
      return {
        success: false,
        errorMessage: body?.description ?? `Telegram API returned ${response.status}.`,
      };
    }

    return { success: true };
  }
}

export function isTelegramEnabled() {
  return process.env.TELEGRAM_ENABLED === "true";
}

export function getTelegramChatId() {
  return process.env.TELEGRAM_CHAT_ID ?? "";
}

export function getTelegramClient(): TelegramClient {
  return new TelegramBotClient();
}
