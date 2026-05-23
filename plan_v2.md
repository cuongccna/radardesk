# RadarDesk Plan v2

## Mission

RadarDesk is an AI market radar for public web intelligence.

The product should help customers know early, understand correctly, and act quickly when important public websites change. The value is not crawling by itself. The value is turning public website changes into trusted business signals for sales, marketing, product, legal, and founders.

## Rules From AGENTS.md

Every task must follow:

Plan -> Review -> Code -> Test -> Report

Before marking a task as PASS, run:

- `npm run lint`
- `npm run build`
- `npm test` when tests exist
- `npx prisma validate` when Prisma schema changes

Scope limits:

- Do not build billing, team management, mobile app, marketplace, private website scraping, login/captcha scraping, or a complex SaaS admin panel.
- Only build public URL monitoring, snapshot storage, diff detection, AI summary, email alert, and a basic dashboard.

MVP constraint:

Add URL -> Run scan -> Store snapshot -> Detect change -> AI summary -> Email alert -> View report

## Strategy

RadarDesk should not spend most engineering effort rebuilding crawler infrastructure. The fastest path to a live product is to keep RadarDesk as the AI intelligence and workflow layer while using proven change-detection infrastructure where it helps.

Recommended approach:

1. Keep the current internal RadarDesk flow as the stable fallback.
2. Add `changedetection.io` as an optional sidecar engine.
3. Do not replace the existing crawler immediately.
4. Use RadarDesk-owned Gemini prompts, reports, and alert policy as the monetizable layer.
5. Use browser-based crawling only for public URLs and only when the simple crawler is insufficient.

## External Engine Choice

### Primary Candidate: changedetection.io

Use `changedetection.io` as the first external engine because it already supports:

- Watch management through API v1.
- API authentication via `x-api-key`.
- Watch create, list, update, delete.
- Diff/history endpoints.
- Browser-based fetching through Playwright/WebDriver backends.
- Selector/filter concepts.
- Optional LLM intent fields.

RadarDesk should not depend on changedetection.io LLM fields for the main product value. Gemini analysis should stay inside RadarDesk so summaries, importance, actions, and email reports remain consistent.

### Secondary Candidate: invisible_playwright

Use later as a specialized crawler worker for difficult public pages.

Reason to delay:

- It is Python 3.11+.
- It requires a patched Firefox binary.
- It is not a Node/Next drop-in.
- It adds runtime and deployment complexity.

It should not be used for login, captcha, or private website scraping.

## Task 1 Review Findings

### Current RadarDesk Flow

Important files:

- `app/api/monitors/route.ts`
- `app/api/monitors/[id]/route.ts`
- `app/api/monitors/[id]/run/route.ts`
- `app/api/cron/run-due-monitors/route.ts`
- `lib/scheduler/runMonitor.ts`
- `lib/scheduler/runDueMonitors.ts`
- `lib/crawler/fetchPage.ts`
- `prisma/schema.prisma`
- `docker-compose.yml`

Current flow:

1. User creates a monitor through `POST /api/monitors`.
2. Manual scan calls `POST /api/monitors/[id]/run`.
3. `runMonitor` fetches the URL through `getPageCrawler()`.
4. The page is normalized and hashed.
5. If first run, RadarDesk stores a baseline snapshot.
6. If content is unchanged, RadarDesk updates `lastRunAt`.
7. If content changed above `MIN_CHANGE_RATIO`, RadarDesk creates a new snapshot and `ChangeEvent`.
8. Gemini summarizes the diff.
9. Resend sends email if importance meets threshold.
10. Reports page reads `ChangeEvent` data from RadarDesk DB.

Current Docker setup:

- Only `postgres` exists.
- No external crawler service exists yet.

Current Prisma shape:

- `Monitor` has no external provider mapping.
- `Snapshot` and `ChangeEvent` are RadarDesk-owned.
- This is good because RadarDesk can preserve audit history even if the external engine changes later.

## Architecture Decision

Use `changedetection.io` as an optional sidecar, not as an immediate replacement.

The first integration should be additive:

- Add Docker service.
- Add env config.
- Add TypeScript API client.
- Add external watch mapping to RadarDesk monitor.
- Create/delete external watch when monitor is created/deleted.
- Keep manual `Run Now` on the current internal crawler until the sidecar path is verified.

This preserves the currently working MVP while preparing a faster path to stronger crawling.

## Proposed Environment Variables

```env
# External change detection engine
CHANGEDETECTION_ENABLED="false"
CHANGEDETECTION_URL="http://localhost:5000"
CHANGEDETECTION_API_KEY=""
CHANGEDETECTION_DEFAULT_FETCH_BACKEND="html_requests"
```

Optional later:

```env
CHANGEDETECTION_BROWSER_FETCH_BACKEND="html_webdriver"
CHANGEDETECTION_SYNC_ON_CREATE="true"
CHANGEDETECTION_RUN_SOURCE="snapshot"
```

## Proposed Prisma Change

Add external provider mapping to `Monitor`:

```prisma
externalProvider String?
externalWatchId  String?
```

Indexes:

```prisma
@@index([externalProvider])
@@index([externalWatchId])
```

Reason:

- Maps RadarDesk monitors to external watches.
- Allows changedetection.io to be optional.
- Keeps RadarDesk snapshots and reports independent.

This schema change requires:

- Prisma migration.
- `npx prisma validate`.
- Full required commands.

## Task Roadmap

### Task 1: Review Codebase And Integration Points

Status: completed in this plan.

Deliverable:

- `plan_v2.md`
- Integration decision
- File impact map

No app logic changes.

### Task 2: Add changedetection.io Docker Service And Env

Goal:

Run changedetection.io locally next to Postgres.

Likely files:

- `docker-compose.yml`
- `.env`
- `.env.test` only if tests need new defaults
- `docs/PRODUCTION_CHECKLIST.md`

Acceptance criteria:

- `docker compose up` can start Postgres and changedetection.io.
- RadarDesk still works when `CHANGEDETECTION_ENABLED=false`.
- Required commands pass.

Implementation notes:

- Use `ghcr.io/dgtlmoon/changedetection.io:latest` for the local sidecar.
- Use `dgtlmoon/sockpuppetbrowser:latest` as the Playwright protocol browser helper.
- Keep RadarDesk integration disabled by default with `CHANGEDETECTION_ENABLED="false"`.
- Add `CHANGEDETECTION_*` env defaults now, but do not wire app logic until Task 3 and later.

### Task 3: Add Changedetection Client

Goal:

Create a small typed client for API v1 watch management.

Likely files:

- `lib/changedetection/client.ts`
- `tests/unit/changedetection.test.ts`

Client methods:

- `isEnabled()`
- `createWatch(input)`
- `deleteWatch(watchId)`
- `getWatch(watchId)`
- `triggerWatch(watchId)` if supported by local API

Acceptance criteria:

- Unit tests mock `fetch`.
- Missing config fails clearly only when enabled.
- Required commands pass.

### Task 4: Add External Watch Mapping

Goal:

Store changedetection watch IDs on monitors.

Likely files:

- `prisma/schema.prisma`
- new migration
- `lib/monitors.ts`
- API route selects
- tests that assert mapping is returned or hidden as appropriate

Acceptance criteria:

- Existing monitor CRUD still passes.
- Prisma validation passes.
- Required commands pass.

### Task 5: Sync Create/Delete Monitor With changedetection.io

Goal:

When enabled, RadarDesk creates/deletes changedetection watches alongside local monitors.

Risk handling:

- If external create fails, local create should fail with a clear error before saving local monitor, or save local monitor with status `ERROR`. Prefer fail-before-save for v1 to keep state simple.
- If external delete fails, local delete should still be considered carefully. Prefer best-effort external delete and local delete success, with log, because user requested deletion.

Acceptance criteria:

- `CHANGEDETECTION_ENABLED=false` path unchanged.
- Enabled path tested with mocked client/fetch.
- Existing browser flow still passes.

### Task 6: Pull Diff/History From changedetection.io

Status: completed.

Goal:

Experiment with using changedetection history/diff endpoint as a source for RadarDesk `Snapshot` and `ChangeEvent`.

Decision gate:

Only switch manual `Run Now` to changedetection.io after proving:

- It returns stable text snapshots.
- It exposes enough diff/history for RadarDesk audit.
- It can be tested deterministically.

Acceptance criteria:

- Internal crawler remains fallback.
- A feature flag controls the changedetection run path.

Implementation notes:

- Use `CHANGEDETECTION_RUN_SOURCE="internal"` as the default.
- Use `CHANGEDETECTION_RUN_SOURCE="snapshot"` only when `CHANGEDETECTION_ENABLED=true` and the monitor has `externalProvider="changedetection"` plus `externalWatchId`.
- Pull the latest text snapshot through `/api/v1/watch/{uuid}/history/latest`.
- Keep this path experimental until it is tested against a live sidecar with real history timing.

### Task 7: Improve Business Intelligence Output

Status: completed.

Goal:

Make Gemini produce customer-facing insight, not just summary.

Proposed output:

```json
{
  "summary": "...",
  "importance": "LOW|MEDIUM|HIGH|CRITICAL",
  "reason": "...",
  "businessImpact": "...",
  "recommendedAction": "...",
  "audience": "sales|marketing|product|legal|founder"
}
```

Acceptance criteria:

- Email includes recommended action.
- Report page includes business impact.
- Existing low-signal changes are correctly classified as LOW.

Implementation notes:

- `ChangeEvent` stores `businessImpact`, `recommendedAction`, and `audience`.
- Gemini is prompted to return strict JSON with business impact, recommended action, and owner audience.
- Email alerts include business impact and recommended action.
- Reports list shows impact, action, and suggested owner for each event.

## Why Customers Would Pay

Customers will not pay because RadarDesk crawls websites.

Customers may pay if RadarDesk reliably answers:

- What changed?
- Why does it matter?
- Who should know?
- What should we do next?
- What is the evidence?

RadarDesk must beat Claude/Codex for repeated operational monitoring:

- Scheduled checks.
- Persistent snapshots.
- Diff history.
- Automated alerts.
- Business-specific filtering.
- Audit trail.
- Team workflow handoff through email/report.

## Current Critical Risk

RadarDesk is technically working, but commercial value still depends on signal quality.

The biggest risk is false positives and generic summaries. A stronger crawler helps, but the product wins or loses on whether alerts are important enough to act on.

## Next Task

Task 2: Add `changedetection.io` Docker service and environment configuration while keeping RadarDesk's current crawler as default.
