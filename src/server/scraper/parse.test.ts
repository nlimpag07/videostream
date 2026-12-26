import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  absoluteUrl,
  isSourceUrl,
  parseDate,
  parseEpisodeNumber,
  parseEpisodePage,
  parseFeed,
  parseHomePage,
  parseMirrorPage,
  parseSeriesPage,
} from './parse';

const fixture = (name: string) =>
  readFileSync(join(process.cwd(), 'fixtures', 'scraper', name), 'utf8');

const EP_URL = 'https://luciferdonghua.in/beyond-the-timescape-episode-54-lucifer-donghua/';
const SERIES_URL = 'https://luciferdonghua.in/anime/beyond-the-timescape-2025/';

describe('helpers', () => {
  it('parses episode numbers from site labels', () => {
    expect(parseEpisodeNumber('54 [4K]')).toBe(54);
    expect(parseEpisodeNumber('01 [4K]')).toBe(1);
    expect(parseEpisodeNumber('Martial Master Episode 710 AND 711 English Sub')).toBe(710);
    expect(parseEpisodeNumber('Some Show EP 12.5')).toBe(12.5);
    expect(parseEpisodeNumber('Movie')).toBeNull();
    expect(parseEpisodeNumber('')).toBeNull();
  });

  it('parses the date formats the site uses', () => {
    expect(parseDate('December 26, 2026')?.toISOString()).toBe('2026-12-26T00:00:00.000Z');
    expect(parseDate('2026-12-26T06:55:20+05:30')?.toISOString()).toBe('2026-12-26T01:25:20.000Z');
    expect(parseDate('Sat, 26 Dec 2026 01:25:21 +0000')?.toISOString()).toBe('2026-12-26T01:25:21.000Z');
    expect(parseDate('not a date')).toBeNull();
  });

  it('only accepts http(s) URLs and recognises source-site URLs', () => {
    expect(absoluteUrl('/anime/x/')).toBe('https://luciferdonghua.in/anime/x/');
    expect(absoluteUrl('//cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(absoluteUrl('javascript:alert(1)')).toBeNull();
    expect(isSourceUrl(SERIES_URL)).toBe(true);
    expect(isSourceUrl('https://evil.example/luciferdonghua.in')).toBe(false);
  });
});

describe('parseFeed', () => {
  const items = parseFeed(fixture('feed.xml'));

  it('returns each episode post with its series name', () => {
    expect(items).toHaveLength(10);
    expect(items[0]).toMatchObject({
      url: 'https://luciferdonghua.in/a-good-day-to-ascend-episode-26-lucifer-donghua/',
      title: 'A Good Day to Ascend Episode 26 English Sub',
      seriesName: 'A Good Day to Ascend (2026)',
      number: 26,
    });
    expect(items[0].releasedAt?.toISOString()).toBe('2026-12-26T01:25:21.000Z');
  });
});

describe('parseHomePage', () => {
  it('reads episode cards inside div.popularslider', () => {
    const html = `
      <div class="popularslider">
        <article class="bs"><div class="bsx">
          <a href="https://luciferdonghua.in/show-a-episode-3-lucifer-donghua/" title="Show A Episode 3 English Sub">
            <img src="a.jpg" alt="Show A Episode 3"><h2>Show A Episode 3 English Sub</h2>
          </a>
        </div></article>
        <article class="bs"><div class="bsx">
          <a href="/show-b-episode-10-lucifer-donghua/"><h2>Show B Episode 10 English Sub</h2></a>
        </div></article>
        <article><a href="https://other.example/x">offsite</a></article>
      </div>
      <div class="excstf"><article><a href="https://luciferdonghua.in/not-latest/">x</a></article></div>`;
    expect(parseHomePage(html)).toEqual([
      {
        url: 'https://luciferdonghua.in/show-a-episode-3-lucifer-donghua/',
        title: 'Show A Episode 3 English Sub',
        number: 3,
      },
      {
        url: 'https://luciferdonghua.in/show-b-episode-10-lucifer-donghua/',
        title: 'Show B Episode 10 English Sub',
        number: 10,
      },
    ]);
  });
});

describe('parseEpisodePage', () => {
  const ep = parseEpisodePage(fixture('episode.html'), EP_URL);

  it('reads episode metadata and its series', () => {
    expect(ep).toMatchObject({
      url: EP_URL,
      title: 'Beyond the Timescape Episode 54 English Sub',
      number: 54,
      seriesUrl: SERIES_URL,
      seriesName: 'Beyond the Timescape (2025)',
    });
    expect(ep.releasedAt?.toISOString()).toBe('2026-12-26T01:25:20.000Z');
  });

  it('lists every mirror in order with its label', () => {
    expect(ep.mirrors).toHaveLength(5);
    expect(ep.mirrors[0]).toEqual({
      url: `${EP_URL}v/1/`,
      label: '[4K] Indo + Eng [Dailymotion Little Ads - Server]',
      position: 1,
    });
    expect(ep.mirrors.map((m) => m.position)).toEqual([1, 2, 3, 4, 5]);
  });

  it('extracts the default player embed', () => {
    expect(ep.defaultEmbedUrl).toBe(
      'https://geo.dailymotion.com/player/xdcdz.html?video=k50XOReplOG58pO3h4e'
    );
  });
});

describe('parseSeriesPage', () => {
  const series = parseSeriesPage(fixture('series.html'), SERIES_URL);

  it('reads series details', () => {
    expect(series).toMatchObject({
      url: SERIES_URL,
      name: 'Beyond the Timescape (2025)',
      status: 'Ongoing',
      genres: ['Action', 'Adventure', 'Fantasy', 'Historical', 'Martial Arts'],
    });
    expect(series.image).toContain('beyond-the-timescape-2025.jpg');
    expect(series.description).toMatch(/^The world was a temporary dwelling/);
  });

  it('lists all episodes with numbers and dates', () => {
    expect(series.episodes).toHaveLength(55);
    expect(series.episodes[0]).toMatchObject({ url: EP_URL, number: 54 });
    expect(series.episodes[0].releasedAt?.toISOString()).toBe('2026-12-26T00:00:00.000Z');
    expect(series.episodes.at(-1)).toMatchObject({
      url: 'https://luciferdonghua.in/beyond-the-timescape-episode-01-lucifer-donghua/',
      title: 'Beyond the Timescape Episode 01 English Sub',
      number: 1,
    });
  });
});

describe('parseMirrorPage', () => {
  it('prefers an iframe in the player container', () => {
    const html = `<div id="embed_holder" class="lowvid"><div id="pembed">
      <iframe src="https://ok.ru/videoembed/123" allowfullscreen></iframe></div></div>`;
    expect(parseMirrorPage(html)).toBe('https://ok.ru/videoembed/123');
  });

  it('falls back to the VideoObject embedUrl (same markup as the episode page)', () => {
    expect(parseMirrorPage(fixture('episode.html'))).toBe(
      'https://geo.dailymotion.com/player/xdcdz.html?video=k50XOReplOG58pO3h4e'
    );
  });

  it('returns null when there is no player', () => {
    expect(parseMirrorPage('<p>nothing</p>')).toBeNull();
  });
});
