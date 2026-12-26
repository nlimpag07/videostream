/**
 * End-to-end scraper sync against a real Postgres, with the network replaced by
 * the saved pages in fixtures/scraper/. Skipped unless TEST_DATABASE_URL is set:
 *
 *   docker run -d --rm --name vs-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=vs -p 55432:5432 postgres:16-alpine
 *   DIRECT_URL=postgresql://postgres:test@localhost:55432/vs npx prisma migrate deploy
 *   TEST_DATABASE_URL=postgresql://postgres:test@localhost:55432/vs npm test
 *
 * To mimic production latency (Vercel → Supabase pooler), start the container with
 * `--cap-add NET_ADMIN` and add a delay before running the tests:
 *   docker exec vs-test sh -c 'apk add iproute2 && tc qdisc add dev eth0 root netem delay 100ms'
 * Slow per-row writes or long transactions show up as failures here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const DB = process.env.TEST_DATABASE_URL;
const fixture = (name: string) =>
  readFileSync(join(process.cwd(), 'fixtures', 'scraper', name), 'utf8');

const EP_URL = 'https://luciferdonghua.in/beyond-the-timescape-episode-54-lucifer-donghua/';
const EP53_URL = 'https://luciferdonghua.in/beyond-the-timescape-episode-53-lucifer-donghua/';
const SERIES_URL = 'https://luciferdonghua.in/anime/beyond-the-timescape-2025/';

const pages = new Map<string, string>([
  ['https://luciferdonghua.in/feed/', fixture('feed.xml')],
  [
    'https://luciferdonghua.in/',
    `<div class="popularslider"><article><a href="${EP_URL}" title="Beyond the Timescape Episode 54 English Sub">x</a></article></div>`,
  ],
  [EP_URL, fixture('episode.html')],
  [SERIES_URL, fixture('series.html')],
  // Episode 53's page: reuse the 54 markup with its own URL and number.
  [
    EP53_URL,
    fixture('episode.html')
      .replaceAll(EP_URL, EP53_URL)
      .replaceAll('Episode 54', 'Episode 53')
      .replace('content="54 [4K]"', 'content="53 [4K]"'),
  ],
]);
const mirrorPage = (url: string) => {
  const n = /\/v\/(\d+)\/$/.exec(url)?.[1];
  if (!n || n === '3') return null; // pretend mirror 3 is broken
  return `<div id="embed_holder"><iframe src="https://player.example/${n}?from=${encodeURIComponent(url)}"></iframe></div>`;
};

vi.mock('./http', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./http')>();
  return {
    ...actual,
    fetchSourcePage: vi.fn(async (url: string) => {
      const html = pages.get(url) ?? mirrorPage(url);
      if (html == null) throw new Error(`404 ${url}`);
      return html;
    }),
  };
});

describe.skipIf(!DB)('scraper sync (integration)', () => {
  let prisma: typeof import('../../lib/db').default;
  let scraper: typeof import('./index');

  beforeAll(async () => {
    process.env.DATABASE_URL = DB;
    prisma = (await import('../../lib/db')).default;
    scraper = await import('./index');
    await prisma.$executeRawUnsafe('TRUNCATE "Source", "Episode", "Anime" RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('runScrape saves the series, its full episode list and the latest episode mirrors', async () => {
    const summary = await scraper.runScrape({ budgetMs: 30_000 });

    // 10 feed items (one is episode 54) + the same episode on the homepage,
    // de-duplicated. Only episode 54 has a saved page; the rest fail to fetch.
    expect(summary.found).toBe(10);
    expect(summary.scraped).toBe(1);
    expect(summary.failed).toHaveLength(9);

    const anime = await prisma.anime.findUniqueOrThrow({
      where: { sourceUrl: SERIES_URL },
      include: { _count: { select: { episodes: true } } },
    });
    expect(anime).toMatchObject({
      name: 'Beyond the Timescape (2025)',
      status: 'Ongoing',
      genres: ['Action', 'Adventure', 'Fantasy', 'Historical', 'Martial Arts'],
    });
    expect(anime.description).toMatch(/^The world was a temporary dwelling/);
    expect(anime._count.episodes).toBe(55);
    expect(anime.latestEpisodeAt?.toISOString()).toBe('2026-12-26T01:25:20.000Z');

    const ep = await prisma.episode.findUniqueOrThrow({
      where: { sourceUrl: EP_URL },
      include: { sources: { orderBy: { position: 'asc' } } },
    });
    expect(ep).toMatchObject({ animeId: anime.id, episodeNumber: 54 });
    expect(ep.scrapedAt).not.toBeNull();
    expect(ep.sources.map((s) => [s.position, s.embedUrl?.split('?')[0] ?? null])).toEqual([
      [1, 'https://player.example/1'],
      [2, 'https://player.example/2'],
      [3, null],
      [4, 'https://player.example/4'],
      [5, 'https://player.example/5'],
    ]);

    // Episodes known only from the series list are saved but not yet scraped.
    const ep1 = await prisma.episode.findFirstOrThrow({ where: { animeId: anime.id, episodeNumber: 1 } });
    expect(ep1.scrapedAt).toBeNull();
  });

  it('a second run skips recently scraped episodes and does not duplicate rows', async () => {
    const summary = await scraper.runScrape({ budgetMs: 30_000 });
    expect(summary.skipped).toBe(1);
    expect(summary.scraped).toBe(0);
    expect(await prisma.anime.count()).toBe(1);
    expect(await prisma.episode.count()).toBe(55);
    expect(await prisma.source.count()).toBe(5);
  });

  it('on-demand: getEpisodeDetail scrapes an un-scraped episode and returns playable sources', async () => {
    const { getEpisodeDetail } = await import('../queries');
    const ep53 = await prisma.episode.findUniqueOrThrow({ where: { sourceUrl: EP53_URL } });
    expect(ep53.scrapedAt).toBeNull();

    const detail = await getEpisodeDetail(ep53.id);
    expect(detail?.episodeNumber).toBe(53);
    expect(detail?.sources.map((s) => s.key)).toEqual([
      'example',
      'example-2',
      'example-4',
      'example-5',
    ]);
    expect(detail?.prev?.episodeNumber).toBe(52);
    expect(detail?.next?.episodeNumber).toBe(54);
    // The site lists episode 46 twice (two separate posts), so 53 is 54th of 55.
    expect(detail).toMatchObject({ position: 54, totalEpisodes: 55 });
  });

  it('force re-scrape drops mirrors that disappeared from the page', async () => {
    pages.set(
      EP_URL,
      fixture('episode.html').replace(/<option value="[^"]*\/v\/[45]\/"[^>]*>[^<]*<\/option>/g, '')
    );
    await scraper.runScrape({ budgetMs: 30_000, force: true });
    const ep = await prisma.episode.findUniqueOrThrow({
      where: { sourceUrl: EP_URL },
      include: { sources: true },
    });
    expect(ep.sources.map((s) => s.position).sort()).toEqual([1, 2, 3]);
  });
});
