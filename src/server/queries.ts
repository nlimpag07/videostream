import prisma from '../lib/db';
import { syncEpisode } from './scraper';
import type { AnimeDetail, AnimeListResult, EpisodeDetail, PlayerSource } from '../types';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
/** How long a page view waits for an un-scraped episode's mirrors. */
const ON_DEMAND_SCRAPE_MS = 9_000;

const animeSummarySelect = { id: true, name: true, image: true } as const;
const episodeSummarySelect = { id: true, episodeTitle: true, episodeNumber: true } as const;
const episodeOrder = [
  { episodeNumber: { sort: 'asc' as const, nulls: 'last' as const } },
  { releasedAt: { sort: 'asc' as const, nulls: 'last' as const } },
  { id: 'asc' as const },
];

/** Parse a positive integer from a query value, or return null. */
export function parsePositiveInt(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && Number.isSafeInteger(n) ? n : null;
}

export async function listAnimes(opts: {
  page?: number;
  pageSize?: number;
  q?: string;
}): Promise<AnimeListResult> {
  const page = opts.page && opts.page >= 1 ? opts.page : 1;
  const pageSize = Math.min(Math.max(opts.pageSize ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const q = opts.q?.trim();
  const where = q ? { name: { contains: q, mode: 'insensitive' as const } } : {};

  const [items, total] = await Promise.all([
    prisma.anime.findMany({
      where,
      select: animeSummarySelect,
      skip: (page - 1) * pageSize,
      take: pageSize,
      // Series with the newest episodes first.
      orderBy: [
        { latestEpisodeAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
    }),
    prisma.anime.count({ where }),
  ]);

  return {
    items,
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function getAnimeDetail(id: number): Promise<AnimeDetail | null> {
  return prisma.anime.findUnique({
    where: { id },
    select: {
      ...animeSummarySelect,
      description: true,
      status: true,
      genres: true,
      episodes: { select: episodeSummarySelect, orderBy: episodeOrder },
    },
  });
}

function playerKey(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^(www|geo|player|embed)\./, '');
  } catch {
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), ms)),
  ]);
}

const loadEpisode = (id: number) =>
  prisma.episode.findUnique({
    where: { id },
    select: {
      id: true,
      episodeTitle: true,
      episodeNumber: true,
      sourceUrl: true,
      scrapedAt: true,
      animeId: true,
      anime: { select: animeSummarySelect },
      sources: {
        select: { id: true, label: true, embedUrl: true },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      },
    },
  });

export async function getEpisodeDetail(id: number): Promise<EpisodeDetail | null> {
  let episode = await loadEpisode(id);
  if (!episode) return null;

  // Episodes known only from a series' episode list haven't had their mirrors
  // scraped yet. Do it now, once, so every listed episode is playable.
  if (!episode.scrapedAt) {
    try {
      await withTimeout(syncEpisode(episode.sourceUrl), ON_DEMAND_SCRAPE_MS);
      episode = (await loadEpisode(id)) ?? episode;
    } catch (err) {
      console.error('[scraper] on-demand scrape failed', episode.sourceUrl, err);
    }
  }

  const siblings = await prisma.episode.findMany({
    where: { animeId: episode.animeId },
    select: episodeSummarySelect,
    orderBy: episodeOrder,
  });
  const index = siblings.findIndex((e) => e.id === episode.id);

  const sources: PlayerSource[] = [];
  const seen = new Set<string>();
  episode.sources.forEach((s, i) => {
    if (!s.embedUrl || seen.has(s.embedUrl)) return;
    seen.add(s.embedUrl);
    const label = s.label?.trim() || `Server ${i + 1}`;
    // Key by player host (e.g. "dailymotion.com") so the viewer's preferred
    // server carries across episodes even when labels differ slightly.
    let key = playerKey(s.embedUrl) ?? `server-${i + 1}`;
    if (sources.some((x) => x.key === key)) key = `${key}-${i + 1}`;
    sources.push({ key, label, url: s.embedUrl });
  });

  return {
    id: episode.id,
    episodeTitle: episode.episodeTitle,
    episodeNumber: episode.episodeNumber,
    anime: episode.anime,
    sources,
    prev: index > 0 ? siblings[index - 1] : null,
    next: index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null,
    position: index + 1,
    totalEpisodes: siblings.length,
  };
}
