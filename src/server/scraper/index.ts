/**
 * Scraper service: turns source-site pages into Anime (series), Episode and
 * Source (mirror) rows.
 *
 *   latest episodes (RSS feed + homepage)
 *     └─ episode page  → episode metadata, series URL, mirror page URLs
 *          ├─ series page → series details + full episode list
 *          └─ mirror pages → embeddable player URLs
 */
import prisma from '../../lib/db';
import { fetchSourcePage, mapLimit } from './http';
import {
  SOURCE_ORIGIN,
  isSourceUrl,
  parseEpisodePage,
  parseFeed,
  parseHomePage,
  parseMirrorPage,
  parseSeriesPage,
  type EpisodeLink,
} from './parse';

/** Re-scrape an episode's mirrors if they are older than this. */
const EPISODE_STALE_MS = 12 * 60 * 60 * 1000;
/** Parallel row updates; small, to stay well within the connection pool. */
const DB_CONCURRENCY = 4;

/** Series URL → Anime id, so each series is fetched at most once per run. */
export type SeriesCache = Map<string, number>;

const log = (...args: unknown[]) => console.log('[scraper]', ...args);

/** Await mapLimit results and rethrow the first failure, if any. */
async function settleAll<T>(results: Promise<PromiseSettledResult<T>[]>) {
  const failed = (await results).find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) throw failed.reason;
}

/** Fetch a series page, upsert the Anime and every episode it lists. Returns the Anime id. */
export async function syncSeries(seriesUrl: string, cache: SeriesCache = new Map()): Promise<number> {
  const cached = cache.get(seriesUrl);
  if (cached) return cached;

  const series = parseSeriesPage(await fetchSourcePage(seriesUrl), seriesUrl);
  if (!series.name) throw new Error(`No series title found at ${seriesUrl}`);

  const latest = series.episodes.reduce<Date | null>(
    (max, ep) => (ep.releasedAt && (!max || ep.releasedAt > max) ? ep.releasedAt : max),
    null
  );
  const data = {
    name: series.name,
    image: series.image,
    description: series.description,
    status: series.status,
    genres: series.genres,
    latestEpisodeAt: latest,
    lastScrapedAt: new Date(),
  };
  const anime = await prisma.anime.upsert({
    where: { sourceUrl: series.url },
    update: data,
    create: { ...data, sourceUrl: series.url },
    select: { id: true },
  });

  // Bulk write: one read, one insert for new episodes, and updates only for
  // episodes whose details changed. (Per-row upserts inside a transaction
  // exceeded Prisma's 5s transaction limit over the pooled Supabase connection.)
  const wanted = series.episodes.map((ep) => ({
    sourceUrl: ep.url,
    animeId: anime.id,
    episodeTitle: ep.title,
    episodeNumber: ep.number ?? null,
    releasedAt: ep.releasedAt ?? null,
  }));
  const existing = new Map(
    (
      await prisma.episode.findMany({
        where: { sourceUrl: { in: wanted.map((e) => e.sourceUrl) } },
        select: { id: true, sourceUrl: true, animeId: true, episodeTitle: true, episodeNumber: true, releasedAt: true },
      })
    ).map((e) => [e.sourceUrl, e])
  );

  const toCreate = wanted.filter((e) => !existing.has(e.sourceUrl));
  if (toCreate.length) {
    await prisma.episode.createMany({ data: toCreate, skipDuplicates: true });
  }

  const toUpdate = wanted.flatMap((e) => {
    const cur = existing.get(e.sourceUrl);
    if (!cur) return [];
    const changed =
      cur.animeId !== e.animeId ||
      cur.episodeTitle !== e.episodeTitle ||
      cur.episodeNumber !== e.episodeNumber ||
      (cur.releasedAt?.getTime() ?? null) !== (e.releasedAt?.getTime() ?? null);
    return changed ? [{ id: cur.id, ...e }] : [];
  });
  await settleAll(
    mapLimit(toUpdate, DB_CONCURRENCY, ({ id, sourceUrl: _url, ...data }) =>
      prisma.episode.update({ where: { id }, data })
    )
  );

  cache.set(seriesUrl, anime.id);
  cache.set(series.url, anime.id);
  log(`series "${series.name}": ${series.episodes.length} episodes`);
  return anime.id;
}

/**
 * Scrape one episode page and its mirrors. Makes sure its series exists first
 * (fetching the series page only when needed). Returns the Episode id.
 */
export async function syncEpisode(
  episodeUrl: string,
  opts: { cache?: SeriesCache; refreshSeries?: boolean } = {}
): Promise<number> {
  const cache = opts.cache ?? new Map();
  const page = parseEpisodePage(await fetchSourcePage(episodeUrl), episodeUrl);
  if (!page.seriesUrl || !isSourceUrl(page.seriesUrl)) {
    throw new Error(`No series link on episode page ${episodeUrl}`);
  }

  const existing = await prisma.episode.findUnique({
    where: { sourceUrl: page.url },
    select: { animeId: true },
  });
  const animeId =
    existing && !opts.refreshSeries ? existing.animeId : await syncSeries(page.seriesUrl, cache);

  // Resolve each mirror page to its player URL.
  const resolved = await mapLimit(page.mirrors, 3, async (m) =>
    parseMirrorPage(await fetchSourcePage(m.url))
  );
  const mirrors = page.mirrors.map((m, i) => {
    const r = resolved[i];
    return { ...m, embedUrl: r.status === 'fulfilled' ? r.value : null };
  });
  // If no mirror resolved, fall back to the player embedded on the episode page.
  if (!mirrors.some((m) => m.embedUrl) && page.defaultEmbedUrl) {
    mirrors.push({ url: `${page.url}#default`, label: 'Default server', position: 0, embedUrl: page.defaultEmbedUrl });
  }

  const episode = await prisma.episode.upsert({
    where: { sourceUrl: page.url },
    update: {
      animeId,
      episodeTitle: page.title,
      episodeNumber: page.number,
      releasedAt: page.releasedAt,
      scrapedAt: new Date(),
    },
    create: {
      animeId,
      sourceUrl: page.url,
      episodeTitle: page.title,
      episodeNumber: page.number,
      releasedAt: page.releasedAt,
      scrapedAt: new Date(),
    },
    select: { id: true },
  });

  // Replace this episode's mirrors with bulk writes (no transaction; see syncSeries).
  await prisma.source.deleteMany({
    where: { episodeId: episode.id, value: { notIn: mirrors.map((m) => m.url) } },
  });
  const currentSources = new Map(
    (
      await prisma.source.findMany({
        where: { episodeId: episode.id },
        select: { id: true, value: true, label: true, position: true, embedUrl: true },
      })
    ).map((s) => [s.value, s])
  );
  const newSources = mirrors.filter((m) => !currentSources.has(m.url));
  if (newSources.length) {
    await prisma.source.createMany({
      data: newSources.map((m) => ({
        episodeId: episode.id,
        value: m.url,
        label: m.label,
        position: m.position,
        embedUrl: m.embedUrl,
      })),
      skipDuplicates: true,
    });
  }
  const changedSources = mirrors.flatMap((m) => {
    const cur = currentSources.get(m.url);
    return cur && (cur.label !== m.label || cur.position !== m.position || cur.embedUrl !== m.embedUrl)
      ? [{ id: cur.id, label: m.label, position: m.position, embedUrl: m.embedUrl }]
      : [];
  });
  await settleAll(
    mapLimit(changedSources, DB_CONCURRENCY, ({ id, ...data }) =>
      prisma.source.update({ where: { id }, data })
    )
  );

  // Keep the series' "latest" ordering current.
  if (page.releasedAt) {
    await prisma.anime.updateMany({
      where: {
        id: animeId,
        OR: [{ latestEpisodeAt: null }, { latestEpisodeAt: { lt: page.releasedAt } }],
      },
      data: { latestEpisodeAt: page.releasedAt },
    });
  }

  log(`episode "${page.title}": ${mirrors.filter((m) => m.embedUrl).length}/${mirrors.length} mirrors`);
  return episode.id;
}

/** Newest episode links from the RSS feed and the homepage, de-duplicated. */
export async function fetchLatestEpisodeLinks(): Promise<EpisodeLink[]> {
  const [feed, home] = await Promise.allSettled([
    fetchSourcePage(`${SOURCE_ORIGIN}/feed/`).then(parseFeed),
    fetchSourcePage(`${SOURCE_ORIGIN}/`).then(parseHomePage),
  ]);
  if (feed.status === 'rejected' && home.status === 'rejected') {
    throw new Error(`Could not load feed or homepage: ${String(feed.reason)}`);
  }
  const links = [
    ...(feed.status === 'fulfilled' ? feed.value : []),
    ...(home.status === 'fulfilled' ? home.value : []),
  ];
  const seen = new Set<string>();
  return links.filter((l) => !seen.has(l.url) && seen.add(l.url));
}

export interface ScrapeSummary {
  found: number;
  scraped: number;
  skipped: number;
  failed: { url: string; error: string }[];
  /** Links not reached before the time budget ran out; run again to continue. */
  remaining: number;
  durationMs: number;
}

/**
 * Scrape the latest episodes within a time budget. Episodes scraped recently are
 * skipped unless `force` is set, so repeated runs pick up where the last stopped.
 */
export async function runScrape(opts: { budgetMs?: number; force?: boolean } = {}): Promise<ScrapeSummary> {
  const started = Date.now();
  const budgetMs = opts.budgetMs ?? 45_000;
  const links = await fetchLatestEpisodeLinks();

  const fresh = opts.force
    ? new Set<string>()
    : new Set(
        (
          await prisma.episode.findMany({
            where: {
              sourceUrl: { in: links.map((l) => l.url) },
              scrapedAt: { gte: new Date(Date.now() - EPISODE_STALE_MS) },
            },
            select: { sourceUrl: true },
          })
        ).map((e) => e.sourceUrl)
      );

  const cache: SeriesCache = new Map();
  const summary: ScrapeSummary = { found: links.length, scraped: 0, skipped: 0, failed: [], remaining: 0, durationMs: 0 };

  for (let i = 0; i < links.length; i++) {
    if (Date.now() - started > budgetMs) {
      summary.remaining = links.length - i;
      break;
    }
    const { url } = links[i];
    if (fresh.has(url)) {
      summary.skipped++;
      continue;
    }
    try {
      // Latest episodes refresh their series so new episodes appear in its list.
      await syncEpisode(url, { cache, refreshSeries: true });
      summary.scraped++;
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      log(`failed ${url}: ${error}`);
      summary.failed.push({ url, error });
    }
  }

  summary.durationMs = Date.now() - started;
  return summary;
}
