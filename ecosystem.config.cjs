module.exports = {
  apps: [
    {
      name: "radardesk-web",
      cwd: "/opt/radardesk",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3006",
      interpreter: "node",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "750M",
      env_production: {
        NODE_ENV: "production",
      },
    },
    {
      name: "radardesk-scheduler",
      cwd: "/opt/radardesk",
      script: "scripts/start-pilot-scheduler.mjs",
      interpreter: "node",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      env_production: {
        NODE_ENV: "production",
        RADARDESK_CRON_URL: "http://127.0.0.1:3006",
        SUPERCRONIC_BIN: "/opt/radardesk/bin/radardesk-supercronic-v0.2.45",
      },
    },
  ],
};
