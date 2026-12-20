/* AdRadar Studio — Swipe File, Brand Snapshots, AI Hook Analyzer, Settings */
(function () {
  'use strict';
  var AdRadar = globalThis.AdRadar;
  var dates = AdRadar.dates;
  var winning = AdRadar.winning;
  var csvLib = AdRadar.csv;
  var promptLib = AdRadar.prompt;
  var snapLib = AdRadar.snapshot;
  var ai = AdRadar.ai;
  var license = AdRadar.license;
  var cloud = AdRadar.cloud;

  var GUMROAD_URL = 'https://lovelife465.gumroad.com/l/adradar-pro';
  var WEB_URL = 'https://adradar.my99lover.workers.dev';
  var KEYS = {
    swipe: 'adradar.swipe',
    snapshots: 'adradar.snapshots',
    settings: 'adradar.settings',
    license: 'adradar.license',
    analyses: 'adradar.analyses'
  };
  var DEFAULT_SETTINGS = {
    provider: 'openai',
    model: 'gpt-4o-mini',
    keys: { openai: '', anthropic: '', gemini: '' },
    myProduct: '',
    language: '',
    cloud: { baseUrl: cloud.BASE_URL, boardToken: '', licenseKey: '', boardSlug: '', clientId: '' }
  };
  var cloudStatus = { text: '', kind: '' };

  var state = {
    swipe: [],
    snapshots: {},
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    license: null,
    analyses: {},
    activeTab: 'swipe',
    currentAdId: '',
    lastResult: null,
    busy: false
  };

  // ------------------------------------------------------------ utils ------
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function getStorage(keys) {
    return new Promise(function (resolve) { chrome.storage.local.get(keys, function (d) { resolve(d || {}); }); });
  }
  function setStorage(obj) {
    return new Promise(function (resolve) { chrome.storage.local.set(obj, function () { resolve(); }); });
  }
  function removeStorage(keys) {
    return new Promise(function (resolve) { chrome.storage.local.remove(keys, function () { resolve(); }); });
  }
  function send(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (res) {
          if (chrome.runtime.lastError) { resolve({ ok: false, error: chrome.runtime.lastError.message }); return; }
          resolve(res || { ok: false, error: 'no response' });
        });
      } catch (e) { resolve({ ok: false, error: String((e && e.message) || e) }); }
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function fmtDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return fmtDate(iso) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function stamp() {
    var d = new Date();
    return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
  }
  function isPro() {
    var c = state.license;
    if (!c || !c.valid || !c.key) return false;
    return license.isCacheFresh(c, Date.now());
  }
  function hashStr(s) {
    var h = 2166136261;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36);
  }
  function mergeSettings(raw) {
    var s = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (raw && typeof raw === 'object') {
      if (raw.provider) s.provider = ai.normalizeProvider(raw.provider);
      if (raw.model) s.model = String(raw.model);
      if (raw.keys && typeof raw.keys === 'object') {
        s.keys = {
          openai: String(raw.keys.openai || ''),
          anthropic: String(raw.keys.anthropic || ''),
          gemini: String(raw.keys.gemini || '')
        };
      }
      if (typeof raw.myProduct === 'string') s.myProduct = raw.myProduct;
      if (typeof raw.language === 'string') s.language = raw.language;
      if (raw.cloud && typeof raw.cloud === 'object') {
        s.cloud = cloud.normalizeConfig({
          baseUrl: raw.cloud.baseUrl || cloud.BASE_URL,
          boardToken: raw.cloud.boardToken || '',
          licenseKey: raw.cloud.licenseKey || '',
          boardSlug: raw.cloud.boardSlug || '',
          clientId: raw.cloud.clientId || ''
        });
      }
    }
    return s;
  }

  // ------------------------------------------------------------ loading ----
  function loadState() {
    return getStorage([KEYS.swipe, KEYS.snapshots, KEYS.settings, KEYS.license, KEYS.analyses]).then(function (data) {
      state.swipe = Array.isArray(data[KEYS.swipe]) ? data[KEYS.swipe] : [];
      state.snapshots = data[KEYS.snapshots] && typeof data[KEYS.snapshots] === 'object' ? data[KEYS.snapshots] : {};
      state.settings = mergeSettings(data[KEYS.settings]);
      state.license = data[KEYS.license] || null;
      state.analyses = data[KEYS.analyses] && typeof data[KEYS.analyses] === 'object' ? data[KEYS.analyses] : {};
    });
  }

  function refreshLicenseIfStale() {
    var c = state.license;
    if (!c || !c.key) return Promise.resolve();
    if (license.isCacheFresh(c, Date.now())) return Promise.resolve();
    return send({ type: 'VERIFY_LICENSE', key: c.key }).then(function (res) {
      if (res && res.ok) {
        state.license = { key: c.key, valid: !!res.valid, email: res.email || '', checkedAt: new Date().toISOString(), error: res.error || null };
      }
    });
  }

  // ------------------------------------------------------------- tabs ------
  function applyHash() {
    var h = String(location.hash || '').replace(/^#/, '');
    var tab = 'swipe';
    if (h.indexOf('analyze') === 0) {
      tab = 'analyze';
      var eq = h.indexOf('=');
      if (eq > -1) {
        var id = decodeURIComponent(h.slice(eq + 1));
        if (id) state.currentAdId = id;
      }
    } else if (h === 'snapshots') tab = 'snapshots';
    else if (h === 'settings' || h === 'pro') tab = 'settings';
    else if (h === 'swipe') tab = 'swipe';
    switchTab(tab);
  }

  function switchTab(tab) {
    state.activeTab = tab;
    var views = ['swipe', 'snapshots', 'analyze', 'settings'];
    for (var i = 0; i < views.length; i++) {
      var v = $('view-' + views[i]);
      if (v) v.hidden = views[i] !== tab;
    }
    var tabs = document.querySelectorAll('#tabs .tab');
    for (var j = 0; j < tabs.length; j++) {
      tabs[j].classList.toggle('on', tabs[j].getAttribute('data-tab') === tab);
    }
    renderActive();
  }

  function renderActive() {
    renderBadge();
    if (state.activeTab === 'swipe') renderSwipe();
    else if (state.activeTab === 'snapshots') renderSnapshots();
    else if (state.activeTab === 'analyze') renderAnalyzer();
    else renderSettings();
  }

  function renderBadge() {
    var b = $('proBadge');
    b.textContent = isPro() ? 'PRO' : 'FREE';
    b.className = isPro() ? 'badge pro' : 'badge';
  }

  // ---------------------------------------------------------- swipe file ---
  function tierClass(tier) {
    return tier === 'top' ? 'tier-top' : tier === 'winner' ? 'tier-winner' : tier === 'unknown' ? 'tier-unknown' : 'tier-active';
  }
  function tierLabel(ad) {
    var info = winning.classify({ startDate: ad.startDate }, new Date());
    if (info.tier === 'top') return '👑 Top Winner · ' + info.days + 'd';
    if (info.tier === 'winner') return '🔥 Winner · ' + info.days + 'd';
    if (info.tier === 'active') return info.days + 'd running';
    return 'Date unknown';
  }

  function filteredSwipe() {
    var q = ($('swipeSearch').value || '').trim().toLowerCase();
    var f = $('swipeFilter').value || 'all';
    return state.swipe.filter(function (ad) {
      var info = winning.classify({ startDate: ad.startDate }, new Date());
      if (f === 'winner' && !(info.tier === 'winner' || info.tier === 'top')) return false;
      if (f === 'top' && info.tier !== 'top') return false;
      if (f === 'video' && ad.mediaType !== 'video') return false;
      if (f === 'image' && !(ad.mediaType === 'image' || ad.mediaType === 'carousel')) return false;
      if (q) {
        var hay = [ad.advertiser, ad.copyText, ad.cta, ad.landingUrl, ad.archiveId, ad.tier].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).sort(function (a, b) {
      return new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime();
    });
  }

  function renderSwipe() {
    $('swipeTotal').textContent = String(state.swipe.length);
    var list = filteredSwipe();
    var grid = $('swipeGrid');
    $('swipeEmpty').hidden = state.swipe.length > 0;
    if (!state.swipe.length) { grid.innerHTML = ''; return; }
    if (!list.length) { grid.innerHTML = '<div class="empty"><div class="empty-icon">🔍</div><p>No saved ads match this filter.</p></div>'; return; }

    var html = '';
    for (var i = 0; i < list.length; i++) {
      var ad = list[i];
      var info = winning.classify({ startDate: ad.startDate }, new Date());
      var tier = info.tier;
      var mediaLabel = ad.mediaType === 'video' ? '🎬 Video' : ad.mediaType === 'carousel' ? '🖼 Carousel' : ad.mediaType === 'image' ? '🖼 Image' : '';
      var metaBits = [];
      if (ad.startDate) metaBits.push('Start ' + esc(ad.startDate));
      if (mediaLabel) metaBits.push(mediaLabel);
      if (ad.cta) metaBits.push('CTA "' + esc(ad.cta) + '"');
      if (ad.savedAt) metaBits.push('saved ' + esc(fmtDate(ad.savedAt)));
      var copy = String(ad.copyText || '').trim();
      var hasMedia = (ad.mediaType === 'video' && ad.videoUrl) || (ad.imageUrls && ad.imageUrls.length) || (ad.mediaUrls && ad.mediaUrls.length);
      html += '<article class="ad-card" data-id="' + esc(ad.archiveId) + '">';
      html += '<div class="ad-head"><div class="ad-adv">' + esc(ad.advertiser || 'Unknown advertiser') + '</div><span class="tier ' + tierClass(tier) + '">' + esc(tierLabel(ad)) + '</span></div>';
      html += '<div class="ad-meta">' + metaBits.join(' · ') + '</div>';
      if (copy) {
        html += '<p class="ad-copy" data-act="expand">' + esc(copy) + '</p>';
      } else {
        html += '<p class="ad-copy muted">(no ad copy captured)</p>';
      }
      html += '<div class="ad-actions">';
      html += '<button class="btn primary" data-act="analyze">✨ Analyze</button>';
      html += hasMedia ? '<button class="btn" data-act="download">' + (ad.mediaType === 'video' ? '⬇ MP4' : '⬇ Image' + ((ad.imageUrls && ad.imageUrls.length > 1) ? 's' : '')) + '</button>' : '';
      if (copy) html += '<button class="btn" data-act="copy">📋 Copy</button>';
      if (ad.landingUrl) html += '<a class="btn" href="' + esc(ad.landingUrl) + '" target="_blank" rel="noopener">Landing ↗</a>';
      if (ad.sourceUrl) html += '<a class="btn" href="' + esc(ad.sourceUrl) + '" target="_blank" rel="noopener">Ad ↗</a>';
      html += '<button class="btn" data-act="cloud" type="button">☁️ Cloud</button>';
      html += '<button class="btn danger" data-act="remove">✕ Remove</button>';
      html += '</div></article>';
    }
    grid.innerHTML = html;
  }

  function findSwipe(id) {
    for (var i = 0; i < state.swipe.length; i++) if (String(state.swipe[i].archiveId) === String(id)) return state.swipe[i];
    return null;
  }

  function removeSwipe(id) {
    state.swipe = state.swipe.filter(function (a) { return String(a.archiveId) !== String(id); });
    var o = {}; o[KEYS.swipe] = state.swipe;
    return setStorage(o).then(function () { renderSwipe(); toast('Removed from Swipe File'); });
  }

  function copyText(text, label) {
    if (!text) { toast('Nothing to copy'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(label || 'Copied'); }).catch(function () { toast('Copy failed'); });
    }
  }

  function downloadAdMedia(ad) {
    var urls = [];
    if (ad.mediaType === 'video' && ad.videoUrl) urls = [ad.videoUrl];
    else if (ad.imageUrls && ad.imageUrls.length) urls = ad.imageUrls.slice();
    else if (ad.mediaUrls && ad.mediaUrls.length) urls = ad.mediaUrls.slice();
    if (!urls.length) { toast('No media URL saved for this ad'); return; }
    toast('Downloading ' + urls.length + ' file' + (urls.length > 1 ? 's' : '') + '…');
    send({ type: 'DOWNLOAD_MEDIA', urls: urls, archiveId: ad.archiveId, advertiser: ad.advertiser, mediaType: ad.mediaType }).then(function (res) {
      if (!res || !res.ok) toast('Download failed: ' + ((res && res.error) || 'unknown error'));
    });
  }

  // ---------------------------------------------------------- snapshots ----
  function renderSnapshots() {
    var keys = Object.keys(state.snapshots);
    var container = $('snapshotList');
    $('snapshotEmpty').hidden = keys.length > 0;
    if (!keys.length) { container.innerHTML = ''; return; }
    keys.sort(function (a, b) {
      return new Date(state.snapshots[b].takenAt || 0).getTime() - new Date(state.snapshots[a].takenAt || 0).getTime();
    });
    var html = '';
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var s = state.snapshots[k] || {};
      var ads = Array.isArray(s.ads) ? s.ads : [];
      html += '<div class="snapshot-card" data-key="' + esc(k) + '">';
      html += '<div class="snapshot-head"><div class="snapshot-brand">' + esc(s.advertiser || k) + '</div>';
      html += '<span class="tier tier-active">' + esc(s.count || ads.length || 0) + ' ads</span>';
      html += '<button class="btn danger" data-snap-act="remove">Remove snapshot</button></div>';
      html += '<div class="snapshot-meta">Taken ' + esc(fmtDateTime(s.takenAt)) + ' · key <code>' + esc(k) + '</code></div>';
      html += '<details' + (i === 0 ? ' open' : '') + '><summary class="muted small">Show saved ads (' + ads.length + ')</summary><ul class="snapshot-ads">';
      for (var j = 0; j < ads.length; j++) {
        var a = ads[j];
        html += '<li>' + esc(String(a.copyText || '(no copy)').slice(0, 140)) + ' <span class="muted">· ' + esc(a.startDate || '') + (a.daysRunning !== null && a.daysRunning !== undefined ? ' · ' + esc(a.daysRunning) + 'd' : '') + '</span></li>';
      }
      html += '</ul></details></div>';
    }
    container.innerHTML = html;
  }

  // ---------------------------------------------------------- analyzer -----
  function renderAnalyzer() {
    var pro = isPro();
    $('proGate').hidden = pro;
    $('analyzerForm').hidden = !pro;
    if (!pro) return;

    var select = $('adSelect');
    var opts = '<option value="">— Paste ad copy manually —</option>';
    for (var i = 0; i < state.swipe.length; i++) {
      var ad = state.swipe[i];
      var label = (ad.advertiser || 'Unknown advertiser') + ' · ' + (ad.tier === 'top' ? '👑' : ad.tier === 'winner' ? '🔥' : '') + (ad.daysRunning !== null && ad.daysRunning !== undefined ? ad.daysRunning + 'd' : '') + ' · ' + String(ad.copyText || '').slice(0, 42);
      opts += '<option value="' + esc(ad.archiveId) + '">' + esc(label) + '</option>';
    }
    select.innerHTML = opts;

    if (state.currentAdId) {
      var current = findSwipe(state.currentAdId);
      if (current) {
        select.value = String(current.archiveId);
        fillAnalyzerFromAd(current);
      } else {
        select.value = '';
        if (!$('copyInput').value && state.analyses[state.currentAdId]) {
          state.lastResult = state.analyses[state.currentAdId];
        }
      }
    }
    renderAiStatus();
    renderResult(state.lastResult);
  }

  function fillAnalyzerFromAd(ad) {
    $('copyInput').value = ad.copyText || '';
    $('advInput').value = ad.advertiser || '';
    $('formatInput').value = ad.format || ad.mediaType || '';
    $('daysInput').value = ad.daysRunning === null || ad.daysRunning === undefined ? '' : String(ad.daysRunning);
    $('ctaInput').value = ad.cta || '';
    $('landingInput').value = ad.landingUrl || '';
    $('myProductInput').value = state.settings.myProduct || '';
    $('languageSelect').value = state.settings.language || '';
    state.lastResult = state.analyses[String(ad.archiveId)] || null;
  }

  function renderAiStatus() {
    var s = state.settings;
    var provider = ai.normalizeProvider(s.provider);
    var key = (s.keys && s.keys[provider]) || '';
    var model = s.model || ai.PROVIDERS[provider].defaultModel;
    var status = $('aiStatus');
    var box = $('aiKeyBox');
    if (key) {
      status.className = 'ai-status';
      status.innerHTML = 'Using <b>' + esc(ai.PROVIDERS[provider].label) + '</b> · <b>' + esc(model) + '</b> — key saved on this device. <a href="#settings">Change</a>';
      box.hidden = true;
      $('analyzeBtn').disabled = state.busy;
    } else {
      status.className = 'ai-status warn';
      status.innerHTML = 'No AI key yet — add your own <b>' + esc(ai.PROVIDERS[provider].label) + '</b> API key below. BYOK: it is stored only on this device and sent only to the provider.';
      box.hidden = false;
      $('quickProvider').value = provider;
      $('quickModel').value = model;
      $('analyzeBtn').disabled = true;
    }
  }

  function setAnalyzeError(msg) {
    var e = $('analyzeError');
    if (!msg) { e.hidden = true; e.textContent = ''; return; }
    e.hidden = false;
    e.textContent = msg;
  }

  function renderResult(parsed) {
    var box = $('analyzerResult');
    if (!parsed) {
      box.innerHTML = '<div class="empty small-empty"><div class="empty-icon">🎯</div><p>Your hook breakdown and 3 script variations will appear here.</p></div>';
      return;
    }
    if (!parsed.ok) {
      box.innerHTML = '<div class="result-block"><h3>Raw AI reply</h3><p class="muted small">' + esc(parsed.error || '') + '</p><pre class="raw-reply">' + esc(parsed.raw || '') + '</pre></div>';
      return;
    }
    var html = '';
    html += '<div class="result-block"><h3>🎯 First 3-second hook</h3><div class="hook-text">' + esc(parsed.hook || '—') + '</div>';
    if (parsed.hookBreakdown) html += '<p class="muted" style="margin:8px 0 0">' + esc(parsed.hookBreakdown) + '</p>';
    html += '</div>';
    if (parsed.angles && parsed.angles.length) {
      html += '<div class="result-block"><h3>💡 Core angles</h3><ul class="angles">';
      for (var i = 0; i < parsed.angles.length; i++) html += '<li>' + esc(parsed.angles[i]) + '</li>';
      html += '</ul></div>';
    }
    if (parsed.cta) html += '<div class="result-block"><h3>📣 CTA</h3><p style="margin:0">' + esc(parsed.cta) + '</p></div>';
    if (parsed.scripts && parsed.scripts.length) {
      html += '<div class="result-block"><h3>🎬 3 script variations</h3>';
      for (var j = 0; j < parsed.scripts.length; j++) {
        var sc = parsed.scripts[j];
        html += '<div class="script-card"><div class="script-head"><div class="script-title">' + esc(sc.title || ('Variation ' + (j + 1))) + '</div><button class="btn" data-copy-script="' + j + '">📋 Copy</button></div><p class="script-body">' + esc(sc.script || '') + '</p></div>';
      }
      html += '</div>';
    }
    if (parsed.provider) {
      html += '<p class="muted small">' + esc(parsed.provider) + (parsed.model ? ' · ' + esc(parsed.model) : '') + (parsed.at ? ' · ' + esc(fmtDateTime(parsed.at)) : '') + '</p>';
    }
    box.innerHTML = html;
  }

  function runAnalyze() {
    if (state.busy) return;
    var s = state.settings;
    var provider = ai.normalizeProvider(s.provider);
    var key = (s.keys && s.keys[provider]) || '';
    var model = s.model || ai.PROVIDERS[provider].defaultModel;
    if (!key) { renderAiStatus(); setAnalyzeError('Add your ' + ai.PROVIDERS[provider].label + ' API key first.'); return; }
    var copy = $('copyInput').value.trim();
    if (!copy) { setAnalyzeError('Pick a saved ad or paste the competitor ad copy first.'); return; }
    setAnalyzeError('');

    var daysVal = $('daysInput').value;
    var ad = {
      advertiser: $('advInput').value.trim(),
      format: $('formatInput').value.trim(),
      daysRunning: daysVal === '' ? null : Number(daysVal),
      cta: $('ctaInput').value.trim(),
      landingUrl: $('landingInput').value.trim(),
      copyText: copy
    };
    var built = promptLib.buildAnalyzerPrompt(ad, {
      myProduct: $('myProductInput').value.trim() || s.myProduct,
      language: $('languageSelect').value || s.language
    });

    state.busy = true;
    var btn = $('analyzeBtn');
    btn.disabled = true;
    btn.textContent = '✨ Analyzing…';
    send({ type: 'FETCH_AI', provider: provider, apiKey: key, model: model, system: built.system, user: built.user }).then(function (res) {
      state.busy = false;
      btn.disabled = false;
      btn.textContent = '✨ Analyze with AI';
      if (!res || !res.ok) {
        setAnalyzeError((res && res.error) || 'AI request failed');
        return;
      }
      var parsed = promptLib.parseAnalyzerResponse(res.text);
      parsed.provider = ai.PROVIDERS[provider].label;
      parsed.model = model;
      parsed.at = new Date().toISOString();
      state.lastResult = parsed;
      renderResult(parsed);

      var keyId = state.currentAdId && findSwipe(state.currentAdId) ? String(state.currentAdId) : 'manual-' + hashStr(copy.slice(0, 200));
      state.analyses[keyId] = parsed;
      var ids = Object.keys(state.analyses);
      if (ids.length > 60) {
        ids.sort(function (a, b) { return new Date(state.analyses[a].at || 0) - new Date(state.analyses[b].at || 0); });
        for (var k = 0; k < ids.length - 60; k++) delete state.analyses[ids[k]];
      }
      var o = {}; o[KEYS.analyses] = state.analyses;
      setStorage(o);
    });
  }

  // ---------------------------------------------- Creative Archive Cloud ---
  function paintCloudStatus(text, kind) {
    var el = $('cloudSettingsStatus');
    if (!el) return;
    el.textContent = text || '';
    el.style.color = kind === 'ok' ? '#6ee7b7' : kind === 'err' ? '#fca5a5' : kind === 'warn' ? '#fcd34d' : '';
  }
  function setCloudStatus(text, kind) {
    cloudStatus = { text: text || '', kind: kind || '' };
    paintCloudStatus(cloudStatus.text, cloudStatus.kind);
  }
  function renderCloudSettings() {
    var cfg = cloud.normalizeConfig(state.settings.cloud);
    if ($('cloudTokenInput')) $('cloudTokenInput').value = cfg.boardToken;
    if ($('cloudLicenseInput')) $('cloudLicenseInput').value = cfg.licenseKey;
    var shareRow = $('cloudShareRow');
    if (shareRow) {
      if (cfg.boardSlug) {
        shareRow.hidden = false;
        shareRow.innerHTML = 'Share link: <a href="https://creative-archive.my99lover.workers.dev/board/' + esc(cfg.boardSlug) + '" target="_blank" rel="noopener">/board/' + esc(cfg.boardSlug) + '</a>';
      } else {
        shareRow.hidden = true;
        shareRow.textContent = '';
      }
    }
    if (cloudStatus.text) paintCloudStatus(cloudStatus.text, cloudStatus.kind);
    else if (cfg.boardToken) paintCloudStatus('✓ Cloud Archive connected' + (cfg.boardSlug ? ' · board /' + cfg.boardSlug : ''), 'ok');
    else paintCloudStatus('Not connected — paste a board token or create a free board.', '');
  }
  function saveCloudSettingsFromInputs() {
    var token = ($('cloudTokenInput').value || '').trim();
    var licenseKey = ($('cloudLicenseInput').value || '').trim();
    return saveSettings(function (s) {
      s.cloud = cloud.normalizeConfig({
        baseUrl: cloud.BASE_URL,
        boardToken: token,
        licenseKey: licenseKey,
        boardSlug: (s.cloud && s.cloud.boardSlug) || '',
        clientId: (s.cloud && s.cloud.clientId) || cloud.makeClientId()
      });
    }).then(function () {
      if (token) setCloudStatus('✓ Cloud settings saved — token connected.', 'ok');
      else setCloudStatus('Token cleared — Cloud save is off.', '');
      renderCloudSettings();
      toast(token ? 'Cloud Archive connected' : 'Cloud settings saved');
    });
  }
  function createCloudBoard() {
    var name = ($('cloudBoardNameInput').value || '').trim() || 'AdRadar Cloud Board';
    var btn = $('cloudCreateBoardBtn');
    btn.disabled = true; btn.textContent = 'Creating…';
    var cfg = cloud.normalizeConfig(state.settings.cloud);
    var clientId = cfg.clientId || cloud.makeClientId();
    send({ type: 'CLOUD_CREATE_BOARD', config: cfg, name: name, clientId: clientId }).then(function (res) {
      btn.disabled = false; btn.textContent = '＋ Create free board';
      if (res && res.ok && res.board && res.token) {
        saveSettings(function (s) {
          s.cloud = cloud.normalizeConfig({ baseUrl: cloud.BASE_URL, boardToken: res.token, licenseKey: cfg.licenseKey, boardSlug: res.board.slug, clientId: clientId });
        }).then(function () {
          $('cloudBoardNameInput').value = '';
          setCloudStatus('✓ Free board created — share link /board/' + res.board.slug + ' · token saved.', 'ok');
          renderCloudSettings();
          toast('Creative Archive board connected ✓');
        });
      } else if (res && res.code === 'FREE_BOARD_LIMIT') {
        setCloudStatus('✗ ' + (res.error || 'Your free board is already in use.'), 'err');
        toast('Free board already used — open Creative Archive to upgrade');
      } else {
        setCloudStatus('✗ ' + ((res && res.error) || 'Could not create board'), 'err');
      }
    });
  }
  function testCloudConnection() {
    var cfg = cloud.normalizeConfig(state.settings.cloud);
    if (!cfg.boardToken) { setCloudStatus('Paste a board token first.', 'err'); return; }
    if (!cfg.boardSlug) { setCloudStatus('Token saved. Press “☁️ Save to Cloud Archive” on an ad to verify it (share link appears after the first save).', ''); return; }
    send({ type: 'CLOUD_BOARD_STATUS', config: cfg }).then(function (res) {
      if (res && res.ok && res.board) {
        var b = res.board;
        setCloudStatus('✓ Connected · ' + b.name + ' · ' + b.itemCount + (b.isCloud ? ' items (Cloud unlimited)' : '/' + b.limit + ' items (free)'), 'ok');
      } else setCloudStatus('✗ ' + ((res && res.error) || 'Board not found'), 'err');
    });
  }
  function disconnectCloud() {
    saveSettings(function (s) {
      s.cloud = cloud.normalizeConfig({ baseUrl: cloud.BASE_URL, boardToken: '', licenseKey: (s.cloud && s.cloud.licenseKey) || '', boardSlug: '', clientId: (s.cloud && s.cloud.clientId) || cloud.makeClientId() });
    }).then(function () {
      setCloudStatus('Disconnected from Cloud Archive (token removed from this device).', '');
      renderCloudSettings();
      toast('Cloud Archive disconnected');
    });
  }
  function cloudSaveItems(ads) {
    var cfg = cloud.normalizeConfig(state.settings.cloud);
    if (!cfg.boardToken) {
      toast('Set your Creative Archive board token in Settings first');
      if (state.activeTab !== 'settings') { location.hash = '#settings'; }
      setTimeout(function () { if ($('cloudTokenInput')) $('cloudTokenInput').focus(); }, 60);
      return Promise.resolve({ ok: false, error: 'Board token not set' });
    }
    var items = cloud.mapAdsToItems(ads);
    if (!items.length) { toast('No ads to save to Cloud Archive'); return Promise.resolve({ ok: false, error: 'No ads' }); }
    var chunks = cloud.chunkItems(items, cloud.MAX_BATCH);
    var totalSaved = 0, last = null, limitReached = false, errors = [], lastBoard = null;
    return chunks.reduce(function (p, chunk) {
      return p.then(function () {
        return send({ type: 'CLOUD_SAVE_ITEMS', config: cfg, items: chunk }).then(function (res) {
          last = res;
          if (res && res.board) lastBoard = res.board;
          if (res && res.ok) {
            totalSaved += res.savedCount || 0;
            if (res.limitReached) limitReached = true;
          } else {
            errors.push((res && res.error) || 'Cloud save failed');
            if (res && res.code === 'FREE_ITEM_LIMIT') limitReached = true;
          }
        });
      });
    }, Promise.resolve()).then(function () {
      if (lastBoard && lastBoard.slug && lastBoard.slug !== ((state.settings.cloud || {}).boardSlug || '')) {
        saveSettings(function (s) { s.cloud = cloud.normalizeConfig(Object.assign({}, s.cloud || {}, { boardSlug: lastBoard.slug })); });
      }
      if (totalSaved > 0) {
        toast('☁️ Saved ' + totalSaved + ' to Creative Archive' + (last && last.shareUrl ? ' · share link ready' : ''));
        setCloudStatus('✓ Saved ' + totalSaved + ' ad(s) to Cloud Archive' + (last && last.shareUrl ? ' · ' + last.shareUrl : ''), 'ok');
      }
      if (limitReached) {
        toast('Free board full (10 items) — unlock Cloud for unlimited saves');
        setCloudStatus('Free board limit reached (10 items). Paste a Cloud license key above to unlock unlimited saves.', 'warn');
      } else if (errors.length && totalSaved === 0) {
        toast('Cloud save failed: ' + errors[0]);
        setCloudStatus('✗ ' + errors[0], 'err');
      }
      if (state.activeTab === 'settings') renderCloudSettings();
      return { ok: totalSaved > 0, savedCount: totalSaved, limitReached: limitReached, error: errors[0] || null, shareUrl: last && last.shareUrl || null };
    });
  }

  // ---------------------------------------------------------- settings -----
  function renderSettings() {
    var pro = isPro();
    var ps = $('proStatus');
    if (pro) {
      ps.className = 'pro-status on';
      ps.textContent = '✓ AdRadar Pro active' + (state.license.email ? ' — ' + state.license.email : '') + ' · checked ' + fmtDate(state.license.checkedAt);
    } else if (state.license && state.license.key) {
      ps.className = 'pro-status off';
      ps.textContent = state.license.valid === false ? ('License not active: ' + (state.license.error || 'invalid key')) : 'License needs re-check — press Activate.';
    } else {
      ps.className = 'pro-status off';
      ps.textContent = 'Free plan — AI Hook Analyzer & brand snapshot diff are locked.';
    }
    $('deactivateBtn').hidden = !(state.license && state.license.key);
    $('licMessage').textContent = '';

    var s = state.settings;
    var provider = ai.normalizeProvider(s.provider);
    $('setProvider').value = provider;
    $('setModel').value = s.model || ai.PROVIDERS[provider].defaultModel;
    $('setKey').value = '';
    var saved = (s.keys && s.keys[provider]) || '';
    $('keyState').textContent = saved ? '(saved: ••••' + esc(saved.slice(-4)) + ')' : '(not set)';
    $('keyHelp').innerHTML = 'Get a key: <a href="' + ai.PROVIDERS[provider].keyUrl + '" target="_blank" rel="noopener">' + ai.PROVIDERS[provider].keyUrl + '</a>';
    $('setMyProduct').value = s.myProduct || '';
    $('setLanguage').value = s.language || '';
    $('verText').textContent = (chrome.runtime.getManifest && chrome.runtime.getManifest().version) || '1.0.0';
    renderCloudSettings();
  }

  function saveSettings(mutator) {
    mutator(state.settings);
    state.settings = mergeSettings(state.settings);
    var o = {}; o[KEYS.settings] = state.settings;
    return setStorage(o).then(function () {
      renderBadge();
      if (state.activeTab === 'settings') renderSettings();
      if (state.activeTab === 'analyze') renderAnalyzer();
    });
  }

  function activateLicense() {
    var key = ($('licKey').value || '').trim();
    if (!key) { $('licMessage').textContent = 'Paste your Gumroad license key first.'; return; }
    var btn = $('activateBtn');
    btn.disabled = true; btn.textContent = 'Checking…';
    send({ type: 'VERIFY_LICENSE', key: key }).then(function (res) {
      btn.disabled = false; btn.textContent = 'Activate license';
      if (!res || !res.ok) { $('licMessage').textContent = 'Error: ' + ((res && res.error) || 'verification failed'); return; }
      state.license = { key: key, valid: !!res.valid, email: res.email || '', checkedAt: new Date().toISOString(), error: res.error || null };
      if (res.valid) {
        $('licKey').value = '';
        toast('AdRadar Pro activated 🎉');
        renderBadge();
        renderSettings();
        $('licMessage').textContent = '✓ Pro unlocked on this device.';
      } else {
        $('licMessage').textContent = '✗ ' + (res.error || 'Invalid license key');
      }
    });
  }

  // ---------------------------------------------------------- export/import -
  function downloadBlob(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function exportCSV() {
    if (!state.swipe.length) { toast('No saved ads to export'); return; }
    downloadBlob('adradar-swipe-' + stamp() + '.csv', '\ufeff' + csvLib.toCSV(state.swipe), 'text/csv;charset=utf-8');
    toast('CSV exported · ' + state.swipe.length + ' ads');
  }
  function exportJSON() {
    if (!state.swipe.length) { toast('No saved ads to export'); return; }
    downloadBlob('adradar-swipe-' + stamp() + '.json', csvLib.toJSON(state.swipe, { exportedAt: new Date().toISOString() }), 'application/json');
    toast('JSON exported · ' + state.swipe.length + ' ads');
  }
  function importJSONFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var imported = csvLib.parseSwipeJSON(reader.result);
      if (!imported) { toast('Not an AdRadar JSON export'); return; }
      var index = {};
      for (var i = 0; i < state.swipe.length; i++) index[String(state.swipe[i].archiveId)] = i;
      var added = 0;
      for (var j = 0; j < imported.length; j++) {
        var ad = imported[j];
        if (!ad || !ad.archiveId) continue;
        var id = String(ad.archiveId);
        if (index[id] === undefined) { state.swipe.push(ad); added++; }
      }
      var o = {}; o[KEYS.swipe] = state.swipe;
      setStorage(o).then(function () {
        renderSwipe();
        if (state.activeTab === 'settings') renderSettings();
        toast('Imported ' + added + ' ads (' + imported.length + ' in file)');
      });
    };
    reader.readAsText(file);
  }

  // ------------------------------------------------------------- events ----
  function bind() {
    var tabs = document.querySelectorAll('#tabs .tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function (ev) {
        var tab = ev.currentTarget.getAttribute('data-tab');
        state.currentAdId = '';
        location.hash = tab === 'swipe' ? '#swipe' : '#' + tab;
        if (state.activeTab !== tab) applyHash();
      });
    }
    window.addEventListener('hashchange', applyHash);

    $('swipeSearch').addEventListener('input', renderSwipe);
    $('swipeFilter').addEventListener('change', renderSwipe);

    $('swipeGrid').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-act]');
      if (!btn) return;
      var card = btn.closest('.ad-card');
      if (!card) return;
      var id = card.getAttribute('data-id');
      var ad = findSwipe(id);
      if (!ad) return;
      var act = btn.getAttribute('data-act');
      if (act === 'expand') { btn.classList.toggle('open'); return; }
      if (act === 'copy') copyText(ad.copyText, 'Ad copy copied');
      else if (act === 'download') downloadAdMedia(ad);
      else if (act === 'remove') removeSwipe(id);
      else if (act === 'cloud') {
        if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
        cloudSaveItems([ad]).then(function () { if (btn) { btn.disabled = false; btn.textContent = '☁️ Cloud'; } });
      }
      else if (act === 'analyze') {
        state.currentAdId = String(id);
        location.hash = '#analyze=' + encodeURIComponent(id);
        applyHash();
      }
    });

    $('snapshotList').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-snap-act="remove"]');
      if (!btn) return;
      var card = btn.closest('.snapshot-card');
      var key = card && card.getAttribute('data-key');
      if (!key) return;
      delete state.snapshots[key];
      var o = {}; o[KEYS.snapshots] = state.snapshots;
      setStorage(o).then(function () { renderSnapshots(); toast('Snapshot removed'); });
    });

    $('adSelect').addEventListener('change', function (ev) {
      var id = ev.target.value;
      state.currentAdId = id;
      setAnalyzeError('');
      if (!id) { state.lastResult = null; renderResult(null); return; }
      var ad = findSwipe(id);
      if (ad) { fillAnalyzerFromAd(ad); renderResult(state.lastResult); }
    });

    $('quickProvider').addEventListener('change', function (ev) {
      var p = ai.normalizeProvider(ev.target.value);
      $('quickModel').value = ai.PROVIDERS[p].defaultModel;
    });
    $('quickSaveKey').addEventListener('click', function () {
      var provider = ai.normalizeProvider($('quickProvider').value);
      var key = ($('quickKey').value || '').trim();
      if (!key) { setAnalyzeError('Paste your API key first.'); return; }
      var model = ($('quickModel').value || '').trim() || ai.PROVIDERS[provider].defaultModel;
      saveSettings(function (s) {
        s.provider = provider;
        s.model = model;
        if (!s.keys) s.keys = {};
        s.keys[provider] = key;
      }).then(function () { $('quickKey').value = ''; setAnalyzeError(''); toast('API key saved on this device'); });
    });

    $('analyzeBtn').addEventListener('click', runAnalyze);
    $('analyzerResult').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-copy-script]');
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-copy-script'));
      if (state.lastResult && state.lastResult.scripts && state.lastResult.scripts[idx]) {
        copyText(state.lastResult.scripts[idx].script, 'Script copied');
      }
    });

    $('gateEnterKey').addEventListener('click', function () { location.hash = '#settings'; });
    $('webAnalyzerLink').addEventListener('click', function (ev) { ev.preventDefault(); window.open(WEB_URL, '_blank', 'noopener'); });
    var gateBuy = document.querySelector('#proGate a.btn.primary');
    if (gateBuy) gateBuy.addEventListener('click', function () { /* normal link */ });

    $('activateBtn').addEventListener('click', activateLicense);
    $('deactivateBtn').addEventListener('click', function () {
      state.license = null;
      removeStorage([KEYS.license]).then(function () {
        renderBadge(); renderSettings(); toast('License removed from this device');
      });
    });

    $('setProvider').addEventListener('change', function (ev) {
      var p = ai.normalizeProvider(ev.target.value);
      $('setModel').value = ai.PROVIDERS[p].defaultModel;
      var saved = (state.settings.keys && state.settings.keys[p]) || '';
      $('keyState').textContent = saved ? '(saved: ••••' + saved.slice(-4) + ')' : '(not set)';
      $('setKey').value = '';
      $('keyHelp').innerHTML = 'Get a key: <a href="' + ai.PROVIDERS[p].keyUrl + '" target="_blank" rel="noopener">' + ai.PROVIDERS[p].keyUrl + '</a>';
    });
    $('saveAiBtn').addEventListener('click', function () {
      var provider = ai.normalizeProvider($('setProvider').value);
      var model = ($('setModel').value || '').trim() || ai.PROVIDERS[provider].defaultModel;
      var newKey = ($('setKey').value || '').trim();
      saveSettings(function (s) {
        s.provider = provider;
        s.model = model;
        if (!s.keys) s.keys = {};
        if (newKey) s.keys[provider] = newKey;
      }).then(function () { toast('AI settings saved'); });
    });
    $('clearKeyBtn').addEventListener('click', function () {
      var provider = ai.normalizeProvider($('setProvider').value);
      saveSettings(function (s) { if (s.keys) s.keys[provider] = ''; }).then(function () { toast('Key cleared'); });
    });
    $('saveDefaultsBtn').addEventListener('click', function () {
      saveSettings(function (s) {
        s.myProduct = $('setMyProduct').value.trim();
        s.language = $('setLanguage').value || '';
      }).then(function () { toast('Defaults saved'); });
    });

    $('cloudSaveAllBtn').addEventListener('click', function () {
      if (!state.swipe.length) { toast('No saved ads to send'); return; }
      var btn = $('cloudSaveAllBtn');
      btn.disabled = true; btn.textContent = 'Saving ' + state.swipe.length + '…';
      cloudSaveItems(state.swipe).then(function () { btn.disabled = false; btn.textContent = '☁️ Save to Cloud Archive'; });
    });
    $('cloudSaveSettingsBtn').addEventListener('click', saveCloudSettingsFromInputs);
    $('cloudCreateBoardBtn').addEventListener('click', createCloudBoard);
    $('cloudTestBtn').addEventListener('click', testCloudConnection);
    $('cloudDisconnectBtn').addEventListener('click', disconnectCloud);

    $('exportCsv').addEventListener('click', exportCSV);
    $('exportJson').addEventListener('click', exportJSON);
    $('settingsExportCsv').addEventListener('click', exportCSV);
    $('settingsExportJson').addEventListener('click', exportJSON);
    $('importJson').addEventListener('change', function (ev) { importJSONFile(ev.target.files && ev.target.files[0]); ev.target.value = ''; });
    $('settingsImportJson').addEventListener('change', function (ev) { importJSONFile(ev.target.files && ev.target.files[0]); ev.target.value = ''; });
    $('clearDataBtn').addEventListener('click', function () {
      if (!window.confirm('Delete all saved ads, snapshots and AI results on this device? Settings and license stay.')) return;
      removeStorage([KEYS.swipe, KEYS.snapshots, KEYS.analyses]).then(function () {
        state.swipe = []; state.snapshots = {}; state.analyses = {};
        renderSwipe(); renderSnapshots(); toast('Local data cleared');
      });
    });

    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes[KEYS.swipe]) state.swipe = changes[KEYS.swipe].newValue || [];
      if (changes[KEYS.snapshots]) state.snapshots = changes[KEYS.snapshots].newValue || {};
      if (changes[KEYS.settings]) state.settings = mergeSettings(changes[KEYS.settings].newValue);
      if (changes[KEYS.license]) state.license = changes[KEYS.license].newValue || null;
      if (changes[KEYS.swipe] || changes[KEYS.snapshots] || changes[KEYS.settings] || changes[KEYS.license]) {
        renderBadge();
        if (state.activeTab === 'swipe') renderSwipe();
        else if (state.activeTab === 'snapshots') renderSnapshots();
        else if (state.activeTab === 'settings') renderSettings();
      }
    });
  }

  // --------------------------------------------------------------- init ----
  function init() {
    bind();
    loadState().then(function () {
      return refreshLicenseIfStale();
    }).then(function () {
      applyHash();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
