import type { NextApiRequest, NextApiResponse } from 'next';
import { runScrape } from '../../../server/scraper';

// Allow up to 60s on Vercel; the scraper stops itself before this.
export const config = { maxDuration: 60 };

/**
 * Scrape the latest episodes (and their series and mirrors).
 *
 * - POST, or GET for Vercel Cron.
 * - If CRON_SECRET is set, requires `Authorization: Bearer <CRON_SECRET>`
 *   (Vercel Cron sends this automatically).
 * - `?force=1` re-scrapes episodes even if they were scraped recently.
 * - Stops after ~45s; if `remaining > 0`, call again to continue.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', ['POST', 'GET']);
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  // Without a secret only explicit POSTs run, so crawlers following links can't trigger it.
  if (!secret && req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ message: 'Use POST, or set CRON_SECRET to enable GET for cron' });
  }

  try {
    const summary = await runScrape({ force: req.query.force === '1' });
    return res.status(200).json({ message: 'Scrape completed', ...summary });
  } catch (err) {
    console.error('[scraper] run failed', err);
    return res.status(502).json({ message: 'Could not reach the source site' });
  }
}
