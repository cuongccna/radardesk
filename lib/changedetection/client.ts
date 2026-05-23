export type ChangedetectionConfig = {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  defaultFetchBackend: string;
};

export type ChangedetectionWatch = {
  uuid: string;
  title?: string;
  url?: string;
  paused?: boolean;
  fetch_backend?: string;
  last_checked?: number | string | null;
  last_changed?: number | string | null;
};

export type CreateChangedetectionWatchInput = {
  url: string;
  title: string;
  fetchBackend?: string;
  paused?: boolean;
  tags?: string[];
};

export type ChangedetectionWatchHistory = Record<string, string>;

export type ChangedetectionDiffFormat = "text" | "html" | "htmlcolor" | "markdown";

export type GetChangedetectionDiffInput = {
  fromTimestamp?: string;
  toTimestamp?: string;
  format?: ChangedetectionDiffFormat;
  wordDiff?: boolean;
  noMarkup?: boolean;
};

export class ChangedetectionClient {
  private readonly config: ChangedetectionConfig;

  constructor(config = readChangedetectionConfig()) {
    this.config = config;
  }

  isEnabled() {
    return this.config.enabled;
  }

  async createWatch(input: CreateChangedetectionWatchInput) {
    const response = await this.request<{ uuid?: string } | ChangedetectionWatch>("/watch", {
      method: "POST",
      body: JSON.stringify({
        url: input.url,
        title: input.title,
        paused: input.paused ?? false,
        fetch_backend: input.fetchBackend ?? this.config.defaultFetchBackend,
        tag: input.tags?.join(","),
      }),
    });

    const uuid = "uuid" in response ? response.uuid : undefined;
    if (!uuid) {
      throw new Error("changedetection.io create watch response did not include a uuid.");
    }

    return { ...response, uuid };
  }

  getWatch(watchId: string) {
    return this.request<ChangedetectionWatch>(`/watch/${encodeURIComponent(watchId)}`);
  }

  async deleteWatch(watchId: string) {
    await this.request<void>(`/watch/${encodeURIComponent(watchId)}`, {
      method: "DELETE",
      expectJson: false,
    });
  }

  triggerWatch(watchId: string) {
    return this.request<ChangedetectionWatch>(`/watch/${encodeURIComponent(watchId)}`, {
      method: "GET",
      searchParams: { recheck: "1" },
    });
  }

  getWatchHistory(watchId: string) {
    return this.request<ChangedetectionWatchHistory>(`/watch/${encodeURIComponent(watchId)}/history`);
  }

  getSnapshot(watchId: string, timestamp = "latest", options: { html?: boolean } = {}) {
    return this.requestText(`/watch/${encodeURIComponent(watchId)}/history/${encodeURIComponent(timestamp)}`, {
      searchParams: options.html ? { html: "1" } : undefined,
    });
  }

  getDiff(watchId: string, input: GetChangedetectionDiffInput = {}) {
    const fromTimestamp = encodeURIComponent(input.fromTimestamp ?? "previous");
    const toTimestamp = encodeURIComponent(input.toTimestamp ?? "latest");

    return this.requestText(
      `/watch/${encodeURIComponent(watchId)}/history/${fromTimestamp}/${toTimestamp}`,
      {
        searchParams: {
          format: input.format ?? "text",
          word_diff: input.wordDiff ? "true" : "false",
          ...(input.noMarkup ? { no_markup: "true" } : {}),
        },
      },
    );
  }

  private async request<T>(
    path: string,
    options: {
      method?: string;
      body?: string;
      expectJson?: boolean;
      searchParams?: Record<string, string>;
    } = {},
  ): Promise<T> {
    assertEnabledConfig(this.config);

    const url = buildApiUrl(this.config.baseUrl, path, options.searchParams);
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.config.apiKey,
      },
      body: options.body,
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`changedetection.io API returned ${response.status}: ${body || response.statusText}`);
    }

    if (options.expectJson === false || response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }

  private async requestText(
    path: string,
    options: {
      searchParams?: Record<string, string>;
    } = {},
  ) {
    assertEnabledConfig(this.config);

    const url = buildApiUrl(this.config.baseUrl, path, options.searchParams);
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "x-api-key": this.config.apiKey,
      },
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`changedetection.io API returned ${response.status}: ${body || response.statusText}`);
    }

    return response.text();
  }
}

export function readChangedetectionConfig(): ChangedetectionConfig {
  return {
    enabled: process.env.CHANGEDETECTION_ENABLED === "true",
    baseUrl: process.env.CHANGEDETECTION_URL ?? "",
    apiKey: process.env.CHANGEDETECTION_API_KEY ?? "",
    defaultFetchBackend: process.env.CHANGEDETECTION_DEFAULT_FETCH_BACKEND ?? "html_requests",
  };
}

export function getChangedetectionClient() {
  return new ChangedetectionClient();
}

function assertEnabledConfig(config: ChangedetectionConfig) {
  if (!config.enabled) {
    throw new Error("changedetection.io is disabled. Set CHANGEDETECTION_ENABLED=true before using the client.");
  }

  if (!config.baseUrl) {
    throw new Error("CHANGEDETECTION_URL is required when CHANGEDETECTION_ENABLED=true.");
  }

  if (!config.apiKey) {
    throw new Error("CHANGEDETECTION_API_KEY is required when CHANGEDETECTION_ENABLED=true.");
  }
}

function buildApiUrl(baseUrl: string, path: string, searchParams?: Record<string, string>) {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(`${normalizedBaseUrl}/api/v1${normalizedPath}`);

  for (const [key, value] of Object.entries(searchParams ?? {})) {
    url.searchParams.set(key, value);
  }

  return url.toString();
}
