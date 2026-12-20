/* AdRadar — lib/cloud.js
 * Creative Archive Cloud integration (unified archive API):
 *   - map a saved Meta ad to a canonical Creative Archive item
 *   - build one-click save / create-board requests
 *   - interpret API responses (free board limit, invalid token, etc.)
 * Requests are performed by the background service worker (host permission).
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});

  var BASE_URL = 'https://creative-archive.my99lover.workers.dev';
  var ARCHIVE_PATH = '/api/archive/items';
  var BOARDS_PATH = '/api/boards';
  var MAX_BATCH = 50;

  function normalizeBase(url) {
    var s = String(url || BASE_URL).trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(s)) return BASE_URL;
    return s || BASE_URL;
  }

  function normalizeConfig(raw) {
    var r = raw && typeof raw === 'object' ? raw : {};
    return {
      baseUrl: normalizeBase(r.baseUrl),
      boardToken: String(r.boardToken || '').trim(),
      licenseKey: String(r.licenseKey || '').trim(),
      boardSlug: String(r.boardSlug || '').trim(),
      clientId: String(r.clientId || '').trim()
    };
  }

  function isConnected(config) {
    return !!normalizeConfig(config).boardToken;
  }

  function makeClientId() {
    var bytes = new Uint8Array(16);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    var hex = '';
    for (var j = 0; j < bytes.length; j++) hex += ('0' + bytes[j].toString(16)).slice(-2);
    return 'client_' + hex;
  }

  function snippet(v, max) {
    var s = String(v || '').replace(/\s+/g, ' ').trim();
    if (s.length > max) s = s.slice(0, max - 1).trim() + '…';
    return s;
  }

  function firstLine(v, max) {
    var s = String(v || '').split(/\r?\n/)[0].trim();
    if (!s) s = String(v || '').trim();
    return snippet(s, max || 140);
  }

  function tagSlug(v) {
    return String(v || '').trim().toLowerCase().replace(/[^a-z0-9\uac00-\ud7a3]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  }

  function mapAdToItem(ad) {
    var a = ad && typeof ad === 'object' ? ad : {};
    var archiveId = String(a.archiveId || '').trim();
    var advertiser = String(a.advertiser || '').trim();
    var copy = String(a.copyText || '').trim();
    var tier = String(a.tier || a.winnerTier || '').toLowerCase();
    var mediaType = String(a.mediaType || '').toLowerCase();
    var cta = String(a.cta || '').trim();
    var images = Array.isArray(a.imageUrls) ? a.imageUrls : [];
    var thumb = images.length && /^https?:\/\//i.test(String(images[0])) ? String(images[0]) : '';
    var snippetText = snippet(copy, 60);
    var title = (advertiser || 'Meta Ad') + (snippetText ? ' — ' + snippetText : '');
    var tags = [];
    if (mediaType) tags.push(mediaType);
    if (tier === 'top') tags.push('30d-winner');
    else if (tier === 'winner') tags.push('14d-winner');
    else if (tier === 'active') tags.push('active');
    if (cta) tags.push('cta-' + tagSlug(cta));
    if (Array.isArray(a.tags)) for (var i = 0; i < a.tags.length; i++) tags.push(a.tags[i]);
    var days = typeof a.daysRunning === 'number' ? a.daysRunning : null;
    var metrics = {};
    if (a.startDate) metrics.startDate = String(a.startDate);
    if (mediaType) metrics.mediaType = mediaType;
    if (cta) metrics.cta = cta;
    if (a.status) metrics.status = String(a.status);
    if (a.landingUrl) metrics.landingUrl = String(a.landingUrl);
    if (days !== null) metrics.daysRunning = days;
    if (a.format) metrics.format = String(a.format);
    return {
      platform: 'meta',
      externalId: archiveId,
      title: title,
      advertiser: advertiser,
      body: copy,
      hook: firstLine(copy, 140),
      url: String(a.sourceUrl || a.landingUrl || '').trim(),
      thumbnailUrl: thumb,
      tags: tags.filter(Boolean).slice(0, 10),
      daysRunning: days,
      views: null,
      multiplier: null,
      metrics: metrics
    };
  }

  function mapAdsToItems(ads) {
    var list = Array.isArray(ads) ? ads : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var it = mapAdToItem(list[i]);
      if (it.externalId) out.push(it);
    }
    return out;
  }

  function chunkItems(items, size) {
    var list = Array.isArray(items) ? items : [];
    var n = size || MAX_BATCH;
    var out = [];
    for (var i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
    return out;
  }

  function buildSaveRequest(config, items) {
    var c = normalizeConfig(config);
    var list = Array.isArray(items) ? items : [items];
    var headers = { 'content-type': 'application/json' };
    if (c.boardToken) headers['x-board-token'] = c.boardToken;
    if (c.licenseKey) headers['x-license-key'] = c.licenseKey;
    var body = list.length === 1 ? { item: list[0] } : { items: list };
    return {
      url: c.baseUrl + ARCHIVE_PATH,
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body)
    };
  }

  function buildCreateBoardRequest(config, name, clientId) {
    var c = normalizeConfig(config);
    var headers = { 'content-type': 'application/json' };
    var body = { name: String(name || 'AdRadar Cloud Board').trim().slice(0, 80), clientId: String(clientId || c.clientId || '').trim() };
    if (c.licenseKey) body.licenseKey = c.licenseKey;
    return {
      url: c.baseUrl + BOARDS_PATH,
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body)
    };
  }

  function buildBoardStatusRequest(config) {
    var c = normalizeConfig(config);
    if (!c.boardSlug) return null;
    return { url: c.baseUrl + BOARDS_PATH + '/' + encodeURIComponent(c.boardSlug), method: 'GET', headers: {}, body: null };
  }

  function interpretSaveResponse(status, json) {
    var d = json && typeof json === 'object' ? json : {};
    var ok = status >= 200 && status < 300 && d.ok === true;
    return {
      ok: ok,
      status: status,
      code: d.code || '',
      error: d.error || (ok ? null : ('Request failed (HTTP ' + status + ')')),
      saved: Array.isArray(d.saved) ? d.saved : [],
      savedCount: Array.isArray(d.saved) ? d.saved.length : 0,
      skipped: Array.isArray(d.skipped) ? d.skipped : [],
      itemCount: typeof d.itemCount === 'number' ? d.itemCount : null,
      limitReached: !!d.limitReached,
      upgraded: !!d.upgraded,
      board: d.board || null,
      shareUrl: d.shareUrl || (d.board && d.board.shareUrl) || null,
      upgradeUrl: d.upgradeUrl || null
    };
  }

  function interpretBoardResponse(status, json) {
    var d = json && typeof json === 'object' ? json : {};
    var ok = status >= 200 && status < 300 && d.ok === true;
    return { ok: ok, status: status, error: d.error || (ok ? null : ('Request failed (HTTP ' + status + ')')), board: d.board || null, token: d.token || null, code: d.code || '', upgradeUrl: d.upgradeUrl || null };
  }

  AdRadar.cloud = {
    BASE_URL: BASE_URL,
    ARCHIVE_PATH: ARCHIVE_PATH,
    BOARDS_PATH: BOARDS_PATH,
    MAX_BATCH: MAX_BATCH,
    normalizeBase: normalizeBase,
    normalizeConfig: normalizeConfig,
    isConnected: isConnected,
    makeClientId: makeClientId,
    mapAdToItem: mapAdToItem,
    mapAdsToItems: mapAdsToItems,
    chunkItems: chunkItems,
    buildSaveRequest: buildSaveRequest,
    buildCreateBoardRequest: buildCreateBoardRequest,
    buildBoardStatusRequest: buildBoardStatusRequest,
    interpretSaveResponse: interpretSaveResponse,
    interpretBoardResponse: interpretBoardResponse
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
