/* AdRadar web app — Cloudflare Worker
 *   /api/health   → { ok, service, time }
 *   /api/extract  → POST { url } → fetch a public landing page and return its
 *                   title / description / headings / visible text so the free
 *                   analyzer can analyze a landing URL even without the extension.
 *   everything else is served from ./public via the ASSETS binding.
 */

const MAX_HTML_BYTES = 450 * 1024;
const MAX_TEXT_CHARS = 3500;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store'
    }
  });
}

function isPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === 'metadata.google.internal' || h === 'metadata') return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    const p = h.split('.').map(Number);
    if (p.some((n) => n > 255)) return true;
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  if (h.includes(':')) return true; // IPv6 literals are refused outright
  return false;
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
    })
    .replace(/&#(\d+);/g, (_, num) => {
      try { return String.fromCodePoint(parseInt(num, 10)); } catch { return ''; }
    });
}

function cleanText(s) {
  return decodeEntities(String(s || '').replace(/\s+/g, ' ')).trim();
}

function metaContent(html, keys) {
  for (const key of keys) {
    const re1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + key + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
    const re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + key + '["\']', 'i');
    const m = html.match(re1) || html.match(re2);
    if (m && m[1]) return cleanText(m[1]);
  }
  return '';
}

function extractFromHtml(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = cleanText(titleMatch ? titleMatch[1] : '') || metaContent(html, ['og:title']);
  const description = metaContent(html, ['og:description', 'description', 'twitter:description']);
  const headings = [];
  const hRe = /<h([1-3])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let m;
  while ((m = hRe.exec(html)) && headings.length < 12) {
    const t = cleanText(m[2].replace(/<[^>]+>/g, ' '));
    if (t && t.length >= 3 && !headings.includes(t)) headings.push(t);
  }
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  const text = cleanText(stripped).slice(0, MAX_TEXT_CHARS);
  return { title, description, headings, text };
}

async function handleExtract(request) {
  if (request.method === 'OPTIONS') return json(204, {});
  if (request.method !== 'POST') return json(405, { ok: false, error: 'POST only' });
  let body;
  try { body = await request.json(); } catch { return json(400, { ok: false, error: 'Invalid JSON body' }); }
  let target;
  try { target = new URL(String(body && body.url || '').trim()); } catch { return json(400, { ok: false, error: 'Enter a valid URL' }); }
  if (!/^https?:$/.test(target.protocol)) return json(400, { ok: false, error: 'Only http(s) URLs are supported' });
  if (isPrivateHost(target.hostname)) return json(400, { ok: false, error: 'This host is not allowed' });
  if (/(^|\.)facebook\.com$/.test(target.hostname) && target.pathname.startsWith('/ads/library')) {
    return json(422, { ok: false, error: 'Meta Ad Library is JS-rendered and not fetchable. Copy the ad text from the card or use the AdRadar extension to grab it in 1 click.' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(target.href, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; AdRadarBot/1.0; +https://adradar.my99lover.workers.dev)',
        'accept': 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.8,ko;q=0.6'
      }
    });
    if (!res.ok) return json(200, { ok: false, error: 'The page answered HTTP ' + res.status });
    const contentType = res.headers.get('content-type') || '';
    if (!/text\/html|text\/plain|application\/xhtml/i.test(contentType)) {
      return json(200, { ok: false, error: 'Not an HTML page (' + contentType.split(';')[0] + ')' });
    }
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf).slice(0, MAX_HTML_BYTES);
    const html = new TextDecoder('utf-8').decode(bytes);
    const data = extractFromHtml(html);
    return json(200, { ok: true, url: res.url || target.href, ...data });
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return json(200, { ok: false, error: aborted ? 'The page took longer than 12s to respond' : 'Could not fetch the page' });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/health') {
      return json(200, { ok: true, service: 'adradar-web', time: new Date().toISOString() });
    }
    if (url.pathname === '/api/extract') return handleExtract(request);
    if (url.pathname.startsWith('/api/')) return json(404, { ok: false, error: 'Not found' });
    return env.ASSETS.fetch(request);
  }
};
