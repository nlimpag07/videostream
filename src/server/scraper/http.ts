import axios from 'axios';
import { isSourceUrl } from './parse';

const client = axios.create({
  timeout: 12_000,
  maxRedirects: 3,
  maxContentLength: 5 * 1024 * 1024,
  responseType: 'text',
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  },
});

/** Fetch a page from the source site. Refuses any other host. */
export async function fetchSourcePage(url: string): Promise<string> {
  if (!isSourceUrl(url)) throw new Error(`Refusing to fetch non-source URL: ${url}`);
  const res = await client.get<string>(url);
  return res.data;
}

/** Run `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
