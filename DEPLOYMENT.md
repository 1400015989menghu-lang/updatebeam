# UpdateBeam Local Deployment SOP

This document is the shortest path to a working local UpdateBeam installation on this Mac.

## Vercel full-stack deployment

Vercel deploys this Next.js app as a full-stack application: public pages,
workspace pages, and `app/api/**` route handlers are deployed together. The
local runtime uses SQLite, but Vercel production must use hosted Postgres.

### 1. Import the project

1. Open Vercel Dashboard.
2. Add a new project from the GitHub repo.
3. Use the repository root as the root directory unless Vercel asks for a
   nested app directory.
4. Keep the framework preset as `Next.js`.
5. The committed `vercel.json` sets the build command to:

```bash
npm run build:vercel
```

That command generates Prisma Client from `prisma/schema.vercel.prisma`
before running the Next.js production build.

### 2. Create and bind Postgres

Create a Vercel Postgres database, bind it to the project, and set:

```env
DATABASE_URL=<the Vercel Postgres pooled Prisma URL>
```

If Vercel provides `POSTGRES_PRISMA_URL`, use that value for `DATABASE_URL`.

### 3. Add production environment variables

Set these variables for Production, Preview, and Development as needed:

```env
DATABASE_URL=postgres://...
NEXT_PUBLIC_APP_URL=https://your-vercel-domain.vercel.app
APP_URL=https://your-vercel-domain.vercel.app
NEXTAUTH_URL=https://your-vercel-domain.vercel.app
NEXTAUTH_SECRET=<stable random secret>
AUTH_SECRET=<same value as NEXTAUTH_SECRET>
AUTH_INTERNAL_REVIEW_EMAILS=operator@example.com
AUTH_INTERNAL_REVIEW_PASSWORD=<operator password>
FINANCE_SQL_CREDENTIALS_SECRET=<stable random secret>
FINANCE_MASTER_SYNC_TOKEN=<stable internal automation token>
JMRAI_API_KEY=sk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
JMRAI_BASE_URL=https://jmrai.net
JMRAI_MODEL=gpt-5.5
SQL_API_TIMEOUT_MS=15000
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MAIL_PROVIDER=resend
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
RESEND_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MAIL_FROM=briefing@updates.updatebeam.com
MAIL_FROM_NAME=UpdateBeam
MAIL_TO=you@example.com
HASIL_MAX_LIST_PAGES=4
HASIL_MAX_DETAIL_PAGES=12
HASIL_FETCH_TIMEOUT=8
```

`NEXT_PUBLIC_APP_URL`, `APP_URL`, and `NEXTAUTH_URL` must be changed to the
final production domain after the first deployment if you add a custom domain.

### 4. Initialize the production schema

The committed SQLite migrations are for local development and cannot be applied
directly to Postgres. For first production deployment, initialize the hosted
database with:

```bash
DATABASE_URL="<production postgres url>" npm run db:push:vercel
```

Run this once before or immediately after the first Vercel deployment. Later,
replace this with formal Postgres migrations if the schema needs audited
production change control.

### 5. Deploy and verify

Deploy from Vercel, then verify:

```bash
curl https://your-vercel-domain.vercel.app/api/public/health
```

Expected checks:

- `database: "ok"`
- `mailProviderConfigured: true`
- `appUrlConfigured: true`
- `resendWebhookSecretConfigured: true` when the Resend webhook secret is set

Then open:

- `/login`
- `/app`
- `/app/workspaces`
- `/api/public/health`

### 6. File uploads

Create a Vercel Blob store and bind it to the project. Vercel should inject:

```env
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

When this variable is present, finance PDF uploads are stored in Vercel Blob.
Without it, local development continues to use `data/finance-uploads`.

## Runtime truth

The formal local runtime lives in:

- `~/.updatebeam/dev.db`
- `~/.updatebeam/scripts/run_monitoring_scheduler.sh`
- `~/.updatebeam/logs/runtime-source-crawl.log`
- `~/.updatebeam/logs/monitoring-scheduler.log`

The repo copy inside `Documents` is the development workspace. The installed local scheduler must point at `~/.updatebeam`, not at repo-local scripts or `prisma/dev.db`.

## 1. Prepare environment

At minimum, set these variables in `.env`:

```env
DATABASE_URL=file:/Users/yourname/.updatebeam/dev.db
NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000
APP_URL=http://127.0.0.1:3000
NEXTAUTH_SECRET=replace-with-a-random-32-byte-secret
AUTH_INTERNAL_REVIEW_EMAILS=operator@example.com
AUTH_INTERNAL_REVIEW_PASSWORD=replace-with-an-internal-password
JMRAI_API_KEY=sk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
JMRAI_BASE_URL=https://jmrai.net
JMRAI_MODEL=gpt-5.5
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MAIL_FROM=briefing@updates.updatebeam.com
MAIL_FROM_NAME=UpdateBeam
HASIL_MAX_LIST_PAGES=4
HASIL_MAX_DETAIL_PAGES=12
HASIL_FETCH_TIMEOUT=8
```

## 2. Install dependencies

```bash
npm install
```

## 3. Prepare the runtime database

```bash
mkdir -p "$HOME/.updatebeam"
./scripts/apply_sqlite_migrations.sh "$HOME/.updatebeam/dev.db"
DATABASE_URL="file:${HOME}/.updatebeam/dev.db" node prisma/seed.mjs
```

On this Mac, Prisma's schema engine is currently failing for `migrate deploy` / `db push` with a blank `Schema engine error`, so the local SOP applies the committed SQLite migration SQL files directly.

## 4. Build the app

```bash
npm run build
```

## 5. Install and reload the local runtime

```bash
./scripts/sync_monitoring_runtime.sh
```

This one command will:

- sync scripts, adapters, manifest, and env files into `~/.updatebeam`
- write `~/Library/LaunchAgents/com.updatebeam.monitoring-scheduler.plist`
- reload and kickstart `launchd`

## 6. Start the web app

For local viewing:

```bash
npm run dev
```

Or for a local production-style run:

```bash
npm run start -- --hostname 0.0.0.0 --port 3000
```

## 7. Check that launchd is running

```bash
launchctl print gui/$(id -u)/com.updatebeam.monitoring-scheduler | sed -n '1,20p'
```

Expected result:

- the job exists
- `state = running`
- the loaded script path points at `~/.updatebeam/scripts/run_monitoring_scheduler.sh`

## 8. Check logs

```bash
tail -n 40 ~/.updatebeam/logs/runtime-source-crawl.log
tail -n 40 ~/.updatebeam/logs/monitoring-scheduler.log
```

What to look for:

- source crawl starts and finishes
- digest scheduler starts after crawl
- no repeated fatal tracebacks

## 9. Run the one-command local self-check

```bash
npm run check:local-runtime -- http://127.0.0.1:3000
```

This verifies:

- `launchd` is loaded and running
- the loaded plist points at the runtime script
- runtime logs were updated recently
- `TrackedSource` count is non-zero
- automatic sources have public updates
- `lom-agc-my` latest status is `success`
- `mida-gov-my` latest status is `empty` and has no open review
- `customs-gov-my`, `kwsp-gov-my`, and `perkeso-gov-my` are `review_required`
- `/sources`, `/updates`, and `/sitemap.xml` respond successfully

## 10. Understand source states

- `Live for subscription`: already has public updates and can enter the automatic digest.
- `Coming soon`: already in the automated monitoring workflow, but no subscriber-ready public updates have been published yet.
- `Manual review only`: already tracked in the monitoring workflow, but current delivery still depends on manual review. These sources stay visible in the catalog and source profiles, but they do not enter the automatic digest.

Operators can process these items at:

- `/login`
- `/internal/review-queue`

## 11. If a source is locked in the UI

Look in the runtime database review queue:

```bash
sqlite3 "$HOME/.updatebeam/dev.db" 'select count(*) from "SourceReviewItem" where status = "open";'
sqlite3 "$HOME/.updatebeam/dev.db" 'select ts.slug, ri.queueReason, ri.summary from "SourceReviewItem" ri join "TrackedSource" ts on ts.id = ri.sourceId where ri.status = "open" order by ts.slug;'
```

That is the formal state source for review-only items and failed source runs.

For actual processing, use the internal review queue UI:

- open `/internal/review-queue`
- start review
- either mark no update / dismiss, or approve and publish a non-public internal `SourceUpdate`

## 12. Daily operator checklist

If you only want to know whether the local deployment is healthy today, run:

```bash
npm run build
npm run check:local-runtime -- http://127.0.0.1:3000
```

If both pass, the local UpdateBeam deployment is in a healthy state.
