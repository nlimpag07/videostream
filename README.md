# VideoStream

An anime streaming web app built with Next.js, React, TypeScript, and PostgreSQL. It scrapes an RSS feed to populate an anime and episode catalogue, then streams episodes via embedded video players.

## Tech Stack

- **Next.js 16** — Full-stack framework (pages router, API routes)
- **React 19** — Frontend UI
- **TypeScript 6** — Type safety
- **Prisma 7** — ORM with PostgreSQL driver adapter
- **Supabase (PostgreSQL 16)** — Cloud database
- **styled-components 6** — CSS-in-JS styling
- **react-player** — Video playback
- **axios / cheerio / fast-xml-parser** — RSS scraper

## Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [Supabase](https://supabase.com/) project (free tier works)

## Setup

### 1. Install dependencies

```powershell
npm install
```

### 2. Configure environment

Create a `.env` file in the project root:

```env
# Runtime connection — transaction pooler (used by the app)
DATABASE_URL="postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true"

# Direct connection — session pooler (used by Prisma Migrate)
DIRECT_URL="postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres"
```

Find both URIs in **Supabase → Project Settings → Database → Connection string**.

### 3. Apply migrations

```powershell
npx prisma migrate deploy
```

### 4. Generate Prisma Client

```powershell
npx prisma generate
```

### 5. Start the dev server

```powershell
npm run dev
```

The app runs at **http://localhost:3000**.

## Populating Data

With the dev server running, trigger the scraper:

```powershell
curl.exe -X POST http://localhost:3000/api/scrape
```

If `CRON_SECRET` is set, add `-H "Authorization: Bearer <CRON_SECRET>"`.

How it works:

1. Reads the newest episode posts from the RSS feed and the homepage (`div.popularslider article`).
2. For each episode page: saves the episode, follows its link to the **series** page (saved as an Anime, with synopsis, status, genres and its full episode list), and resolves every mirror (`…/v/<n>/`) to an embeddable player URL.
3. Episodes that only appear in a series' episode list get their mirrors scraped the first time someone opens them.

A run stops after ~45 s and reports `remaining`; call it again to continue. Episodes scraped in the last 12 hours are skipped (`?force=1` re-scrapes them).

### Scheduled scrape

The `scheduled-scrape` GitHub Actions workflow (`.github/workflows/scheduled-scrape.yml`) calls `/api/scrape` every hour at :17 and repeats while `remaining` > 0 (up to 5 calls). Each run's results show in the workflow summary; failed pages appear as warnings.

To enable it, add two repository secrets (see [Required GitHub Secrets](#required-github-secrets)): `SCRAPE_URL` and `CRON_SECRET`. Until `SCRAPE_URL` is set, scheduled runs are skipped. To scrape on demand, open **Actions → scheduled-scrape → Run workflow** (tick *force* to re-scrape recent episodes).

**Parser tests** run against saved pages in `fixtures/scraper/` (`npm test`). If the source site changes its markup, save fresh copies there and re-run the tests.

### One-off cleanup of legacy rows

The old scraper saved each episode post as an Anime. After the new scraper has populated real series, remove those legacy rows (their episodes cascade):

```powershell
npx prisma db execute --file prisma/cleanup/legacy-episode-anime.sql
```

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/animes` | List all anime (paginated) |
| `GET` | `/api/animes/[id]` | Get a single anime with episodes |
| `GET` | `/api/episodes/[id]` | Get a single episode with sources |
| `POST` | `/api/scrape` | Scrape the latest episodes, their series and mirrors |

## Project Structure

```
prisma/
  schema.prisma       # Database schema (Anime, Episode, Source)
  migrations/         # Migration history
prisma.config.ts      # Prisma 7 config (datasource URL, migration path)
src/
  lib/db.ts           # Prisma Client singleton (pg adapter)
  pages/              # Next.js pages and API routes
  components/         # Reusable UI components
  views/              # Page views rendered by src/pages
  server/queries.ts   # Database reads for pages
  server/scraper/     # Source-site parsers (parse.ts), fetching and DB sync
fixtures/scraper/     # Saved source pages for parser tests
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (scraper parsers against `fixtures/scraper/`) |

## CI/CD Pipeline

Every push to `main` triggers an automated deploy via GitHub Actions:

```
push to main
  └─ migrate   →  npx prisma migrate deploy  (Supabase PostgreSQL)
       └─ deploy  →  vercel deploy --prod
```

A separate `scheduled-scrape` workflow refreshes content hourly (see [Scheduled scrape](#scheduled-scrape)).

PRs targeting `main` must pass two status checks before merge is allowed:
- `ci / test` — ESLint and unit tests
- `ci / build` — Production build

### Required GitHub Secrets

Add these under **Settings → Secrets and Variables → Actions**:

| Secret | Where to find it |
|--------|-----------------|
| `DATABASE_URL` | Supabase → Project Settings → Database → **Transaction pooler** URI (port `6543`, `?pgbouncer=true`) — used by the app at runtime |
| `DIRECT_URL` | Supabase → Project Settings → Database → **Direct connection** URI (port `5432`) — used by Prisma Migrate |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens |
| `VERCEL_ORG_ID` | Vercel → Project Settings → General |
| `VERCEL_PROJECT_ID` | Vercel → Project Settings → General |
| `SCRAPE_URL` | Your deployment's scrape endpoint, e.g. `https://<your-vercel-domain>/api/scrape` — used by the scheduled scrape |
| `CRON_SECRET` | Same value as the `CRON_SECRET` environment variable in Vercel — used by the scheduled scrape |

> **Important:** `DIRECT_URL` (port `5432`) is only used by Prisma Migrate in CI. The app itself always connects via the pooler (`DATABASE_URL`, port `6543`).

Also set both `DATABASE_URL` and `DIRECT_URL` in Vercel's environment variables (Production).

### Branch Protection Setup

In **GitHub → Settings → Branches → Add rule** for `main`:

- ✅ Require a pull request before merging (1 approval)
- ✅ Require status checks: `ci / test` and `ci / build`
- ✅ Dismiss stale reviews when new commits are pushed
- ✅ Require branches to be up to date before merging
- ✅ Do not allow bypassing the above settings