# RadarDesk VPS Deployment: sl.io.vn

This runbook deploys the controlled single-customer pilot to:

- Domain: `sl.io.vn`
- VPS IP: `72.62.192.50`
- Repository directory: `/opt/radardesk`
- Application listener: `127.0.0.1:3006`
- Process manager: PM2
- Database: PostgreSQL on the VPS default port `5432`

RadarDesk does not yet include application authentication. Keep the pilot
behind HTTPS and Nginx Basic Auth until authentication and tenant isolation are
approved and implemented.

## Architecture

```text
Browser -> HTTPS + Basic Auth at Nginx -> 127.0.0.1:3006 (Next.js via PM2)
                                          |
                                          +-> 127.0.0.1:5432 (PostgreSQL)

PM2 radardesk-scheduler -> http://127.0.0.1:3006/api/cron/run-due-monitors
```

`NEXT_PUBLIC_APP_URL` remains the public report link, `https://sl.io.vn`.
`RADARDESK_CRON_URL` is the private scheduler target,
`http://127.0.0.1:3006`, so scheduled operation does not depend on Nginx,
TLS renewal, DNS, or Basic Auth.

## 1. DNS And Existing Services

At the DNS provider, create or update:

```text
Type: A
Name: sl
Value: 72.62.192.50
```

On the VPS:

```bash
dig +short A sl.io.vn
sudo ss -ltnp | grep -E ':(80|443|3000|3006|5432)\b'
pm2 status
```

The DNS answer should include `72.62.192.50`. Keep the existing service on
port `3000`; RadarDesk uses port `3006` only.

## 2. Packages

These commands assume Debian or Ubuntu and an existing Nginx installation. If
Nginx is already serving another site, add the RadarDesk virtual host; do not
install a second proxy on ports `80` and `443`.

```bash
sudo apt update
sudo apt install -y nginx apache2-utils certbot python3-certbot-nginx postgresql-client
node --version
npm --version
pm2 --version
```

Use a Node.js version supported by Next.js 16, then run all application
commands from `/opt/radardesk`.

## 3. PostgreSQL Database

Create a dedicated local database and login. Choose a strong password and use
its URL-encoded value in `DATABASE_URL`.

```bash
sudo -u postgres psql
```

```sql
CREATE ROLE radardesk LOGIN PASSWORD 'REPLACE_WITH_STRONG_PASSWORD';
CREATE DATABASE radardesk OWNER radardesk;
\q
```

Confirm local access after creating the `.env` file in the next step. Do not
open PostgreSQL port `5432` to the Internet.

## 4. Repository And Environment

After cloning the repository to `/opt/radardesk`:

```bash
cd /opt/radardesk
npm ci
install -m 600 /dev/null .env
nano .env
```

Use this production environment template and fill every secret locally on the
VPS:

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://radardesk:URL_ENCODED_PASSWORD@127.0.0.1:5432/radardesk?schema=public

NEXT_PUBLIC_APP_URL=https://sl.io.vn
RADARDESK_CRON_URL=http://127.0.0.1:3006

CRAWLER_PROVIDER=simple
DISCOVERY_PROVIDER=gemini
AI_PROVIDER=gemini
GEMINI_API_KEY=
GEMINI_MODEL=

EMAIL_PROVIDER=resend
RESEND_API_KEY=
RESEND_FROM_EMAIL=RadarDesk <support@autopostvn.cloud>
ALERT_EMAIL=

TELEGRAM_ENABLED=true
TELEGRAM_BOT_TOKEN=
TELEGRAM_CHAT_ID=

CHANGEDETECTION_ENABLED=false
MIN_CHANGE_RATIO=0.03

CRON_SECRET=
CRON_CONCURRENCY=3
SUPERCRONIC_BIN=/opt/radardesk/bin/radardesk-supercronic-v0.2.45

# Temporary only while erasing setup/demo data before the pilot starts.
PILOT_SETUP_RESET_TOKEN=
```

Do not set `ALLOW_CONTROLLED_QA=true` on the customer deployment. Do not set
`PORT` in `.env`; PM2 starts Next.js explicitly on `3006`.

## 5. Database Migrations And Build

```bash
cd /opt/radardesk
npm run prisma:validate
node scripts/run-prisma-cli.mjs migrate deploy
npm run seed
npm run build
```

`npm run seed` creates the single pilot operator record and initial setup
data. That setup data will be erased through the protected cleanup workflow
before day 1 of the customer pilot.

## 6. Start The Web Process On Port 3006

Start only the web process first:

```bash
cd /opt/radardesk
pm2 start ecosystem.config.cjs --only radardesk-web --env production
pm2 logs radardesk-web --lines 50
curl -I http://127.0.0.1:3006
```

The port `3000` service is not changed by this configuration.

## 7. Nginx, Basic Auth And HTTPS

Create a password for the pilot operator:

```bash
sudo htpasswd -c /etc/nginx/.htpasswd-radardesk pilot_user
sudo cp /opt/radardesk/ops/nginx/sl.io.vn.conf /etc/nginx/sites-available/sl.io.vn
sudo ln -s /etc/nginx/sites-available/sl.io.vn /etc/nginx/sites-enabled/sl.io.vn
sudo nginx -t
sudo systemctl reload nginx
```

Do not enter the Basic Auth password over plain HTTP. Issue HTTPS first:

```bash
sudo certbot --nginx -d sl.io.vn --redirect
sudo nginx -t
sudo systemctl reload nginx
sudo certbot renew --dry-run
```

If Certbot cannot complete its HTTP challenge because of Basic Auth, temporarily
comment the two `auth_basic` lines in the HTTP virtual host, issue the
certificate, then restore Basic Auth and reload Nginx.

Open `https://sl.io.vn` and confirm the browser prompts for Basic Auth before
displaying RadarDesk.

## 8. Erase Initial Data Before The Pilot

Keep `PILOT_SETUP_RESET_TOKEN` set only during initialization.

1. Open `https://sl.io.vn/settings`.
2. In `New pilot setup`, enter the token.
3. Select `Preview erase` and review the counts.
4. Enter `RESET PILOT DATA`.
5. Select `Erase setup data`.

Then remove `PILOT_SETUP_RESET_TOKEN` from `/opt/radardesk/.env` and restart
the app:

```bash
cd /opt/radardesk
pm2 restart radardesk-web --update-env
```

## 9. Configure A New Verified Campaign

In the dashboard:

1. Describe the CRM/SaaS competitor monitoring need, or use
   `Add a known official URL`.
2. Select only verified official vendor pages.
3. Enroll 3 to 5 official competitor sources in the pilot.
4. Confirm the alert threshold is `HIGH`.
5. Run one baseline scan on each selected source.

Do not count the 14-day pilot until the clean source list, alert delivery
settings and scheduler are verified.

## 10. Start Scheduled Operation

Install the pinned scheduler binary in persistent storage instead of `/tmp`:

```bash
cd /opt/radardesk
SUPERCRONIC_BIN=/opt/radardesk/bin/radardesk-supercronic-v0.2.45 npm run pilot:scheduler:install
pm2 start ecosystem.config.cjs --only radardesk-scheduler --env production
pm2 logs radardesk-scheduler --lines 50
```

The scheduler calls `127.0.0.1:3006` internally and still authenticates every
cron request using `CRON_SECRET`.

Confirm processes survive reboot:

```bash
pm2 save
pm2 startup
```

Run the `sudo` command printed by `pm2 startup`, then:

```bash
pm2 save
pm2 status
```

## 11. Go-Live Checks

```bash
curl -I http://127.0.0.1:3006
pm2 status
pm2 logs radardesk-web --lines 50
pm2 logs radardesk-scheduler --lines 50
sudo nginx -t
```

In the secured UI verify:

- Only 3 to 5 approved official pilot sources appear.
- Reports contains no controlled QA data by default.
- Heartbeat and scan success/failure audit become visible.
- A real qualifying alert records Email and Telegram delivery status.
- Feedback can be entered on a real alert.

The pilot becomes commercially informative only after 14 continuous days, no
wrong-source alerts, at least 80% useful reviewed alerts, and at least one
confirmed customer action from an alert or digest.

## 12. Updating The Deployment

After pulling a reviewed release from GitHub:

```bash
cd /opt/radardesk
git pull --ff-only
npm ci
node scripts/run-prisma-cli.mjs migrate deploy
npm run build
pm2 restart radardesk-web --update-env
pm2 restart radardesk-scheduler --update-env
pm2 save
```

Check the UI and scheduler audit after each update.
