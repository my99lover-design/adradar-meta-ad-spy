/* AdRadar — background.js (MV3 module service worker)
 * Handles cross-origin work for the content script and pages:
 *   DOWNLOAD_MEDIA  → chrome.downloads (1-click image / MP4 download)
 *   FETCH_AI        → BYOK call to OpenAI / Anthropic / Gemini
 *   VERIFY_LICENSE  → Gumroad license verification for AdRadar Pro
 *   OPEN_STUDIO     → open the Swipe File / Analyzer studio tab
 */
import './lib/ai.js';
import './lib/license.js';
import './lib/cloud.js';

const AdRadar = globalThis.AdRadar;
const ai = AdRadar.ai;
const license = AdRadar.license;
const cloud = AdRadar.cloud;

const DEFAULT_SETTINGS = {
  provider: 'openai',
  model: 'gpt-4o-mini',
  keys: { openai: '', anthropic: '', gemini: '' },
  myProduct: '',
  language: ''
};

chrome.runtime.onInstalled.addListener(async () => {
  try {
    const cur = await chrome.storage.local.get(['adradar.settings']);
    if (!cur['adradar.settings']) {
      await chrome.storage.local.set({ 'adradar.settings': DEFAULT_SETTINGS });
    }
  } catch (e) { /* ignore */ }
});

// ------------------------------------------------------------- downloads ----
function sanitizeFilename(value) {
  return String(value || 'ad')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 64) || 'ad';
}

function guessExt(url, mediaType, multiple, index) {
  const clean = String(url || '').split('?')[0].split('#')[0];
  const m = clean.match(/\.(mp4|webm|mov|m4v|jpe?g|png|webp|gif)$/i);
  if (m) {
    let ext = m[1].toLowerCase();
    if (ext === 'jpeg') ext = 'jpg';
    if (ext === 'm4v') ext = 'mp4';
    return ext;
  }
  if (mediaType === 'video') return 'mp4';
  return 'jpg';
}

async function fetchAsDataUrl(url) {
  const res = await fetch(url, { credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) throw new Error('file too large for fallback');
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
  }
  const type = res.headers.get('content-type') || 'application/octet-stream';
  return 'data:' + type + ';base64,' + btoa(binary);
}

async function downloadOne(url, filename) {
  try {
    return await chrome.downloads.download({ url, filename, saveAs: false, conflictAction: 'uniquify' });
  } catch (firstError) {
    // Fallback: fetch in the worker (we hold host permissions for Meta CDNs)
    // and download the bytes as a data URL.
    if (/^https?:/i.test(url)) {
      const dataUrl = await fetchAsDataUrl(url);
      return await chrome.downloads.download({ url: dataUrl, filename, saveAs: false, conflictAction: 'uniquify' });
    }
    throw firstError;
  }
}

async function handleDownload(msg) {
  const urls = Array.isArray(msg.urls) ? msg.urls.filter((u) => /^https?:/i.test(String(u))) : [];
  if (!urls.length) return { ok: false, error: 'no downloadable media URL' };
  const base = sanitizeFilename((msg.advertiser || 'ad').slice(0, 28) + '-' + (msg.archiveId || Date.now()).slice(-10));
  let count = 0;
  const errors = [];
  for (let i = 0; i < urls.length && i < 15; i++) {
    const ext = guessExt(urls[i], msg.mediaType, urls.length > 1, i);
    const suffix = urls.length > 1 ? '-' + (i + 1) : '';
    const filename = 'AdRadar/' + base + suffix + '.' + ext;
    try {
      await downloadOne(urls[i], filename);
      count++;
      if (i < urls.length - 1) await new Promise((r) => setTimeout(r, 180));
    } catch (e) {
      errors.push(String((e && e.message) || e));
    }
  }
  return { ok: count > 0, count, errors, error: count > 0 ? null : (errors[0] || 'download failed') };
}

// ------------------------------------------------------------- AI fetch -----
async function handleFetchAI(msg) {
  const req = ai.buildRequest({
    provider: msg.provider,
    model: msg.model,
    apiKey: msg.apiKey,
    system: msg.system,
    user: msg.user,
    maxTokens: msg.maxTokens
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: controller.signal
    });
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    if (!res.ok) {
      return { ok: false, status: res.status, error: ai.extractError(json, res.status) };
    }
    const text = ai.extractText(req.provider, json);
    if (!text) return { ok: false, status: res.status, error: 'Empty reply from the AI provider' };
    return { ok: true, status: res.status, text };
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return { ok: false, error: aborted ? 'AI request timed out after 90s' : String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
  }
}

// --------------------------------------------------------- license verify ---
async function handleVerifyLicense(msg) {
  const key = license.normalizeKey(msg.key);
  if (!key) return { ok: false, valid: false, error: 'Enter a license key' };
  const req = license.buildVerifyRequest(key, msg.productPermalink || license.PRODUCT_PERMALINK);
  let json = null;
  let status = 0;
  try {
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body
    });
    status = res.status;
    try { json = await res.json(); } catch (e) { json = null; }
  } catch (e) {
    return { ok: false, valid: false, error: 'Network error: ' + String((e && e.message) || e) };
  }
  const result = license.interpretVerifyResponse(json || {});
  const cache = {
    key,
    valid: !!result.valid,
    email: result.email || '',
    checkedAt: new Date().toISOString(),
    error: result.error || null
  };
  await chrome.storage.local.set({ 'adradar.license': cache });
  return { ok: true, valid: !!result.valid, email: result.email || '', error: result.error || null, status };
}

// --------------------------------------------------- Creative Archive Cloud -
async function cloudFetch(req) {
  try {
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.headers || {},
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body
    });
    let json = null;
    try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, json: json };
  } catch (e) {
    return { status: 0, json: { ok: false, error: 'Network error: ' + String((e && e.message) || e) } };
  }
}

async function handleCloudSave(msg) {
  const config = cloud.normalizeConfig(msg.config);
  if (!config.boardToken) return { ok: false, error: 'Connect a Creative Archive board first (Settings → Creative Archive Cloud).' };
  const items = Array.isArray(msg.items) ? msg.items : (msg.item ? [msg.item] : []);
  if (!items.length) return { ok: false, error: 'No items to save' };
  const req = cloud.buildSaveRequest(config, items);
  const r = await cloudFetch(req);
  return cloud.interpretSaveResponse(r.status, r.json);
}

async function handleCloudCreateBoard(msg) {
  const config = cloud.normalizeConfig(msg.config);
  const clientId = String(msg.clientId || config.clientId || cloud.makeClientId());
  const req = cloud.buildCreateBoardRequest(config, msg.name || 'AdRadar Cloud Board', clientId);
  const r = await cloudFetch(req);
  const out = cloud.interpretBoardResponse(r.status, r.json);
  out.clientId = clientId;
  return out;
}

async function handleCloudBoardStatus(msg) {
  const config = cloud.normalizeConfig(msg.config);
  const req = cloud.buildBoardStatusRequest(config);
  if (!req) return { ok: false, error: 'No board connected' };
  const r = await cloudFetch(req);
  return cloud.interpretBoardResponse(r.status, r.json);
}

// ------------------------------------------------------------- messaging ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      switch (msg && msg.type) {
        case 'DOWNLOAD_MEDIA':
          sendResponse(await handleDownload(msg));
          break;
        case 'FETCH_AI':
          sendResponse(await handleFetchAI(msg));
          break;
        case 'VERIFY_LICENSE':
          sendResponse(await handleVerifyLicense(msg));
          break;
        case 'CLOUD_SAVE_ITEMS':
          sendResponse(await handleCloudSave(msg));
          break;
        case 'CLOUD_CREATE_BOARD':
          sendResponse(await handleCloudCreateBoard(msg));
          break;
        case 'CLOUD_BOARD_STATUS':
          sendResponse(await handleCloudBoardStatus(msg));
          break;
        case 'OPEN_STUDIO': {
          const hash = typeof msg.hash === 'string' && msg.hash.startsWith('#') ? msg.hash : '#swipe';
          const url = chrome.runtime.getURL('studio.html') + hash;
          const tabs = await chrome.tabs.query({ url: chrome.runtime.getURL('studio.html') + '*' });
          if (tabs && tabs.length) {
            await chrome.tabs.update(tabs[0].id, { url, active: true });
            if (tabs[0].windowId) await chrome.windows.update(tabs[0].windowId, { focused: true });
          } else {
            await chrome.tabs.create({ url });
          }
          sendResponse({ ok: true });
          break;
        }
        case 'PING':
          sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
          break;
        default:
          sendResponse({ ok: false, error: 'unknown message type' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true; // keep the message channel open for the async response
});
