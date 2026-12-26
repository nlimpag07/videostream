import { sanitizeUrl } from './sanitize';

const IFRAME_SRC = /<iframe[^>]*\ssrc=["']([^"']+)["']/i;

function fromHtml(html: string): string | null {
  const match = IFRAME_SRC.exec(html);
  return match ? sanitizeUrl(match[1]) : null;
}

function looksLikeUrl(value: string) {
  return /^(https?:)?\/\//i.test(value);
}

/**
 * Turn a scraped mirror value into an embeddable URL.
 *
 * Mirror <option> values on the source site come in a few shapes:
 * a plain URL, raw iframe HTML, or base64-encoded iframe HTML.
 * Returns null when nothing playable can be extracted.
 */
export function resolveEmbedUrl(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;

  if (looksLikeUrl(value)) {
    return sanitizeUrl(value.startsWith('//') ? `https:${value}` : value);
  }

  if (/<iframe/i.test(value)) {
    return fromHtml(value);
  }

  if (/^[A-Za-z0-9+/=\s]+$/.test(value)) {
    const decoded = Buffer.from(value, 'base64').toString('utf8').trim();
    if (/<iframe/i.test(decoded)) return fromHtml(decoded);
    if (looksLikeUrl(decoded)) {
      return sanitizeUrl(decoded.startsWith('//') ? `https:${decoded}` : decoded);
    }
  }

  return null;
}
