/**
 * Pure HTML/XML parsers for the source site (a WordPress "AnimeStream"-style theme).
 * No network or database access here, so everything is testable against
 * the saved pages in fixtures/scraper/.
 */
import { load, type CheerioAPI } from 'cheerio';
import { XMLParser } from 'fast-xml-parser';

export const SOURCE_ORIGIN = 'https://luciferdonghua.in';

export interface EpisodeLink {
  url: string;
  title: string;
  /** Series name when the listing provides it (RSS <category>). */
  seriesName?: string;
  number?: number | null;
  releasedAt?: Date | null;
}

export interface MirrorLink {
  /** Mirror page URL (…/v/<n>/) holding that server's player. */
  url: string;
  label: string | null;
  position: number;
}

export interface ParsedEpisodePage {
  url: string;
  title: string;
  number: number | null;
  releasedAt: Date | null;
  seriesUrl: string | null;
  seriesName: string | null;
  image: string | null;
  mirrors: MirrorLink[];
  /** Player embedded on the episode page itself (the site's default server). */
  defaultEmbedUrl: string | null;
}

export interface ParsedSeriesPage {
  url: string;
  name: string;
  image: string | null;
  description: string | null;
  status: string | null;
  genres: string[];
  episodes: EpisodeLink[];
}

// ---- helpers ----------------------------------------------------------------

const clean = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Absolute http(s) URL, resolved against the source origin; null if invalid. */
export function absoluteUrl(raw: string | undefined | null, base = SOURCE_ORIGIN): string | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** True when the URL is on the source site (we only ever fetch those pages). */
export function isSourceUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'luciferdonghua.in' || host.endsWith('.luciferdonghua.in');
  } catch {
    return false;
  }
}

/**
 * Episode number from labels like "54 [4K]", "Episode 710 AND 711", "EP 12.5".
 * Prefers a number following "episode"/"ep"; otherwise the first number.
 */
export function parseEpisodeNumber(text: string | undefined | null): number | null {
  const value = clean(text);
  if (!value) return null;
  const tagged = /\b(?:episode|ep)\.?\s*(\d+(?:\.\d+)?)/i.exec(value);
  const match = tagged ?? /^(\d+(?:\.\d+)?)/.exec(value);
  return match ? Number(match[1]) : null;
}

/** Parse "December 26, 2026", ISO strings or RFC 822 dates. */
export function parseDate(text: string | undefined | null): Date | null {
  const value = clean(text);
  if (!value) return null;
  const long = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(value);
  const ms = long ? Date.parse(`${long[1]} ${long[2]}, ${long[3]} UTC`) : Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms);
}

function firstUrl($: CheerioAPI, selectors: string[], attr = 'href'): string | null {
  for (const sel of selectors) {
    const url = absoluteUrl($(sel).first().attr(attr));
    if (url) return url;
  }
  return null;
}

/** Embed URL from a player container: an iframe, else schema.org VideoObject embedUrl. */
function extractEmbed($: CheerioAPI): string | null {
  const scope = $('#embed_holder, #pembed, .player-embed');
  const iframe = scope.find('iframe[src], iframe[data-src]').first();
  const fromIframe = absoluteUrl(iframe.attr('src') || iframe.attr('data-src'));
  if (fromIframe) return fromIframe;
  return absoluteUrl(scope.find('meta[itemprop="embedUrl"]').first().attr('content'));
}

// ---- listings ---------------------------------------------------------------

/** Latest episode posts from the RSS feed (/feed). */
export function parseFeed(xml: string): EpisodeLink[] {
  const parser = new XMLParser({ ignoreAttributes: false });
  const doc = parser.parse(xml);
  const raw = doc?.rss?.channel?.item ?? [];
  const items: unknown[] = Array.isArray(raw) ? raw : [raw];

  return items.flatMap((item) => {
    const it = item as Record<string, unknown>;
    const url = absoluteUrl(String(it.link ?? ''));
    if (!url || !isSourceUrl(url)) return [];
    const title = clean(String(it.title ?? ''));
    const category = Array.isArray(it.category) ? it.category[0] : it.category;
    return [
      {
        url,
        title,
        seriesName: clean(category ? String(category) : '') || undefined,
        number: parseEpisodeNumber(title),
        releasedAt: parseDate(String(it.pubDate ?? '')),
      },
    ];
  });
}

/** Latest episode posts from the homepage: <article> cards inside div.popularslider. */
export function parseHomePage(html: string): EpisodeLink[] {
  const $ = load(html);
  const seen = new Set<string>();
  const out: EpisodeLink[] = [];
  $('div.popularslider article').each((_, el) => {
    const card = $(el);
    const anchor = card.find('a[href]').first();
    const url = absoluteUrl(anchor.attr('href'));
    if (!url || !isSourceUrl(url) || seen.has(url)) return;
    seen.add(url);
    const title =
      clean(anchor.attr('title')) ||
      clean(card.find('h2, .tt, .eggtitle').first().text()) ||
      clean(card.find('img').first().attr('alt'));
    out.push({ url, title, number: parseEpisodeNumber(title) });
  });
  return out;
}

// ---- detail pages -----------------------------------------------------------

export function parseEpisodePage(html: string, pageUrl: string): ParsedEpisodePage {
  const $ = load(html);
  const url = absoluteUrl($('link[rel="canonical"]').attr('href')) ?? pageUrl;
  const title = clean($('h1.entry-title').first().text()) || clean($('title').text());

  const seriesUrl = firstUrl($, [
    '.headlist .thumb a',
    '.det a[href*="/anime/"]',
    '.naveps a[aria-label="All Episodes"]',
    '.ts-breadcrumb a[href*="/anime/"]',
  ]);
  const seriesName =
    clean($('.det a[href*="/anime/"]').first().text()) ||
    clean($('.headlist .thumb img').first().attr('alt')) ||
    null;

  const mirrors: MirrorLink[] = [];
  const seen = new Set<string>();
  $('select.mirror option, select[name="mirror"] option').each((i, el) => {
    const opt = $(el);
    const mirrorUrl = absoluteUrl(opt.attr('value'));
    if (!mirrorUrl || seen.has(mirrorUrl)) return;
    seen.add(mirrorUrl);
    const index = Number(opt.attr('data-index'));
    mirrors.push({
      url: mirrorUrl,
      label: clean(opt.text()) || null,
      position: Number.isFinite(index) ? index : i,
    });
  });

  return {
    url,
    title,
    number:
      parseEpisodeNumber($('meta[itemprop="episodeNumber"]').attr('content')) ??
      parseEpisodeNumber(title),
    releasedAt:
      parseDate($('meta[property="article:published_time"]').attr('content')) ??
      parseDate($('.updated').first().text()),
    seriesUrl,
    seriesName,
    image: absoluteUrl($('meta[property="og:image"]').attr('content')),
    mirrors,
    defaultEmbedUrl: extractEmbed($),
  };
}

export function parseSeriesPage(html: string, pageUrl: string): ParsedSeriesPage {
  const $ = load(html);
  const url = absoluteUrl($('link[rel="canonical"]').attr('href')) ?? pageUrl;

  const info = new Map<string, string>();
  $('.spe span').each((_, el) => {
    const label = clean($(el).find('b').first().text()).replace(/:$/, '').toLowerCase();
    const value = clean($(el).text()).replace(/^[^:]*:\s*/, '');
    if (label && value) info.set(label, value);
  });

  const description =
    $('.entry-content[itemprop="description"] p')
      .map((_, p) => clean($(p).text()))
      .get()
      .filter(Boolean)
      .join('\n\n') || null;

  const episodes: EpisodeLink[] = [];
  const seen = new Set<string>();
  $('.eplister li a[href]').each((_, el) => {
    const a = $(el);
    const epUrl = absoluteUrl(a.attr('href'));
    if (!epUrl || !isSourceUrl(epUrl) || seen.has(epUrl)) return;
    seen.add(epUrl);
    const title = clean(a.find('.epl-title').text()) || clean(a.text());
    episodes.push({
      url: epUrl,
      title,
      number: parseEpisodeNumber(a.find('.epl-num').text()) ?? parseEpisodeNumber(title),
      releasedAt: parseDate(a.find('.epl-date').text()),
    });
  });

  return {
    url,
    name: clean($('h1.entry-title').first().text()),
    image:
      absoluteUrl($('.thumb img').first().attr('src')) ??
      absoluteUrl($('meta[property="og:image"]').attr('content')),
    description,
    status: info.get('status') ?? null,
    genres: $('.genxed a')
      .map((_, a) => clean($(a).text()))
      .get()
      .filter(Boolean),
    episodes,
  };
}

/** Player URL from a mirror page (…/v/<n>/). */
export function parseMirrorPage(html: string): string | null {
  return extractEmbed(load(html));
}
