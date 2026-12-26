import type { ServerResponse } from 'http';

/**
 * Let the CDN cache a server-rendered page briefly and serve a stale copy
 * while it refreshes, so repeat visits are instant without stale data for long.
 */
export function setPublicCache(res: ServerResponse, seconds: number) {
  res.setHeader(
    'Cache-Control',
    `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}`
  );
}
