import prisma from '../lib/db';
import { resolveEmbedUrl } from './embed';
import type { AnimeDetail, AnimeListResult, EpisodeDetail, PlayerSource } from '../types';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

const animeSummarySelect = { id: true, name: true, image: true } as const;
const episodeOrder = [{ createdAt: 'asc' as const }, { id: 'asc' as const }];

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
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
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
      episodes: { select: { id: true, episodeTitle: true }, orderBy: episodeOrder },
    },
  });
}

export async function getEpisodeDetail(id: number): Promise<EpisodeDetail | null> {
  const episode = await prisma.episode.findUnique({
    where: { id },
    select: {
      id: true,
      episodeTitle: true,
      streamUrl: true,
      animeId: true,
      anime: { select: animeSummarySelect },
      sources: { select: { id: true, value: true, label: true }, orderBy: { id: 'asc' } },
    },
  });
  if (!episode) return null;

  const siblings = await prisma.episode.findMany({
    where: { animeId: episode.animeId },
    select: { id: true, episodeTitle: true },
    orderBy: episodeOrder,
  });
  const index = siblings.findIndex((e) => e.id === episode.id);

  const sources: PlayerSource[] = [];
  const seen = new Set<string>();
  episode.sources.forEach((s, i) => {
    const url = resolveEmbedUrl(s.value);
    if (!url || seen.has(url)) return;
    seen.add(url);
    const label = s.label?.trim() || `Mirror ${i + 1}`;
    sources.push({ key: label.toLowerCase(), label, url });
  });
  const original = resolveEmbedUrl(episode.streamUrl);
  if (original && !seen.has(original)) {
    sources.push({ key: 'original', label: 'Original page', url: original });
  }

  return {
    id: episode.id,
    episodeTitle: episode.episodeTitle,
    anime: episode.anime,
    sources,
    prev: index > 0 ? siblings[index - 1] : null,
    next: index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null,
    position: index + 1,
    totalEpisodes: siblings.length,
  };
}
