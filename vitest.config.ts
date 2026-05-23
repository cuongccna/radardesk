import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    environment: "node",
    fileParallelism: false,
    env: {
      DATABASE_URL:
        "postgresql://radardesk:radardesk@localhost:5434/radardesk_test?schema=public",
      TELEGRAM_ENABLED: "false",
    },
  },
});
