/* AdRadar — content.js
 * Runs on https://www.facebook.com/ads/library/*.
 *  - finds ad cards robustly (MutationObserver + text/anchor fallbacks)
 *  - injects Winner badges and 1-click action bars (download / copy / save / analyze)
 *  - floating control panel: filter by winner tier & media type, sort by runtime
 *  - competitor brand snapshot diff on advertiser pages
 */
(function () {
  'use strict';
  if (window.__adradarContentLoaded) return;
  window.__adradarContentLoaded = true;

  var AdRadar = globalThis.AdRadar;
  if (!AdRadar || !AdRadar.detector) return;
  var dates = AdRadar.dates;
  var winning = AdRadar.winning;
  var snapLib = AdRadar.snapshot;
  var detector = AdRadar.detector;

  var KEYS = {
    swipe: 'adradar.swipe',
    snapshots: 'adradar.snapshots',
    license: 'adradar.license'
  };

  var state = {
    swipe: [],
    snapshots: {},
    license: null,
    records: [],
    page: { advertiser: '', pageId: '' },
    filter: 'all',
    sort: 'default',
    diff: null,
    addedIds: {},
    brand: { key: '', advertiser: '', pageId: '' },
    seq: 0,
    lastHref: location.href,
    collapsed: false,
    scanning: false
  };

  // ------------------------------------------------------------ storage ----
  function storageGet(keys) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get(keys, function (data) { resolve(data || {}); });
      } catch (e) { resolve({}); }
    });
  }
  function storageSet(obj) {
    return new Promise(function (resolve) {
      try { chrome.storage.local.set(obj, function () { resolve(); }); } catch (e) { resolve(); }
    });
  }
  function sendMessage(msg) {
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(msg, function (response) {
          if (chrome.runtime.lastError) { resolve({ ok: false, error: chrome.runtime.lastError.message }); return; }
          resolve(response || { ok: false, error: 'no response' });
        });
      } catch (e) { resolve({ ok: false, error: String(e && e.message || e) }); }
    });
  }

  // ------------------------------------------------------------- helpers ---
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'class') node.className = attrs[k];
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') node.addEventListener(k.slice(2), attrs[k]);
        else node.setAttribute(k, attrs[k]);
      }
    }
    if (children) {
      for (var i = 0; i < children.length; i++) {
        if (children[i]) node.appendChild(children[i]);
      }
    }
    return node;
  }

  function toast(message) {
    var existing = document.getElementById('adradar-toast');
    if (existing) existing.remove();
    var node = el('div', { id: 'adradar-toast', text: message });
    node.style.cssText = 'position:fixed!important;left:50%!important;bottom:28px!important;transform:translateX(-50%)!important;z-index:2147483647!important;background:#0f172a!important;color:#f8fafc!important;padding:10px 16px!important;border-radius:10px!important;font:600 13px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;box-shadow:0 8px 24px rgba(0,0,0,.35)!important;';
    node.setAttribute('data-adradar-ui', 'toast');
    document.documentElement.appendChild(node);
    setTimeout(function () { if (node.isConnected) node.remove(); }, 2200);
  }

  function isProActive() {
    var cache = state.license;
    if (!cache || !cache.valid || !cache.key) return false;
    var checked = cache.checkedAt ? new Date(cache.checkedAt).getTime() : 0;
    return checked > 0 && (Date.now() - checked) < AdRadar.license.CACHE_DAYS * 86400000;
  }

  // ------------------------------------------------------- card detection --
  function findLibraryIdElements() {
    var found = [];
    var seen = typeof Set !== 'undefined' ? new Set() : null;
    if (!document.body) return found;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var text = node.nodeValue;
      if (!text || text.indexOf('Library ID') === -1) continue;
      var parent = node.parentElement;
      if (!parent) continue;
      if (parent.closest && parent.closest('[data-adradar-ui]')) continue;
      if (!seen.has(parent)) { seen.add(parent); found.push(parent); }
    }
    return found;
  }

  function findAnchorElements() {
    var out = [];
    if (!document.body) return out;
    try {
      var nodes = document.querySelectorAll('a[href*="ads/library"][href*="id="], a[href*="?id="]');
      for (var i = 0; i < nodes.length; i++) {
        var a = nodes[i];
        if (a.closest && a.closest('[data-adradar-ui]')) continue;
        if (detector.parseArchiveIdFromHref(a.href || '')) out.push(a);
      }
    } catch (e) { /* ignore */ }
    return out;
  }

  function currentArchiveIdOf(elNode) {
    var text = '';
    try { text = elNode.innerText || elNode.textContent || ''; } catch (e) { text = elNode.textContent || ''; }
    return detector.parseArchiveIdFromText(text) || '';
  }

  function cleanupRecord(rec) {
    if (rec.refs) {
      Object.keys(rec.refs).forEach(function (k) {
        var n = rec.refs[k];
        if (n && n.remove) n.remove();
      });
    }
    if (rec.el && rec.el.dataset) delete rec.el.dataset.adradarId;
    if (rec.el) rec.el.classList.remove('adradar-hidden');
  }

  function processCard(root, ctx) {
    if (!root || !root.dataset) return null;
    if (root.dataset.adradarUi) return null;
    var existing = null;
    for (var i = 0; i < state.records.length; i++) {
      if (state.records[i].el === root) { existing = state.records[i]; break; }
    }
    if (existing) {
      var liveId = currentArchiveIdOf(root);
      if (liveId && liveId === existing.ad.archiveId) return existing;
      // Node was recycled by the page — rebuild it.
      cleanupRecord(existing);
      state.records = state.records.filter(function (r) { return r !== existing; });
    }

    var ad = detector.extractAdFromElement(root, ctx);
    if (!ad || !ad.archiveId) return null;
    var info = winning.classify({ startDate: ad.startDate }, ctx.now);
    ad.daysRunning = info.days;
    ad.tier = info.tier;
    ad.startDate = info.startIso || ad.startDate;
    ad.savedAt = null;
    root.dataset.adradarId = ad.archiveId;

    var rec = {
      el: root,
      ad: ad,
      info: info,
      order: ++state.seq,
      refs: {},
      isNew: true
    };
    decorateCard(rec);
    state.records.push(rec);
    return rec;
  }

  function decorateCard(rec) {
    var info = rec.info;
    var badgeClass = 'adradar-badge adradar-badge-' + (info.tier === 'top' ? 'top' : info.tier === 'winner' ? 'winner' : 'active');
    var badge = el('span', { class: badgeClass, text: info.badgeText || 'NEW' });
    var newChip = el('span', { class: 'adradar-badge adradar-badge-new', text: '🆕 NEW', style: 'display:none' });
    var top = el('div', { class: 'adradar-top' }, [badge, newChip]);
    top.setAttribute('data-adradar-ui', 'top');

    var mediaCount = rec.ad.mediaType === 'video' ? 1 : (rec.ad.imageUrls ? rec.ad.imageUrls.length : (rec.ad.mediaUrls ? rec.ad.mediaUrls.length : 0));
    var dlLabel = rec.ad.mediaType === 'video' ? '⬇ MP4' : (mediaCount > 1 ? '⬇ Images (' + mediaCount + ')' : '⬇ Image');
    var dlBtn = el('button', { class: 'adradar-btn adradar-btn-primary', text: dlLabel, type: 'button' });
    if (!mediaCount) { dlBtn.disabled = true; dlBtn.textContent = 'No media'; }
    dlBtn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); downloadRecord(rec, dlBtn); });

    var copyBtn = el('button', { class: 'adradar-btn', text: '📋 Copy', type: 'button' });
    copyBtn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); copyRecord(rec, copyBtn); });

    var saved = state.swipe.some(function (a) { return String(a.archiveId) === String(rec.ad.archiveId); });
    var saveBtn = el('button', { class: saved ? 'adradar-btn adradar-btn-saved' : 'adradar-btn', text: saved ? '✓ Saved' : '🔖 Save', type: 'button' });
    saveBtn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); toggleSave(rec); });

    var analyzeLabel = document.createDocumentFragment();
    analyzeLabel.appendChild(document.createTextNode('✨ Analyze'));
    analyzeLabel.appendChild(el('span', { class: 'adradar-pro-tag', text: 'PRO' }));
    var analyzeBtn = el('button', { class: 'adradar-btn adradar-btn-pro', type: 'button' });
    analyzeBtn.appendChild(analyzeLabel);
    analyzeBtn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); analyzeRecord(rec); });

    var bar = el('div', { class: 'adradar-bar' }, [dlBtn, copyBtn, saveBtn, analyzeBtn]);
    bar.setAttribute('data-adradar-ui', 'bar');

    try {
      rec.el.insertBefore(top, rec.el.firstChild);
      rec.el.appendChild(bar);
    } catch (e) { /* ignore */ }
    rec.refs.top = top;
    rec.refs.badge = badge;
    rec.refs.newChip = newChip;
    rec.refs.bar = bar;
    rec.refs.saveBtn = saveBtn;
    rec.refs.dlBtn = dlBtn;
    if (state.addedIds[String(rec.ad.archiveId)]) newChip.style.display = '';
  }

  // ------------------------------------------------------ card actions -----
  function downloadRecord(rec, btn) {
    var ad = rec.ad;
    var urls = [];
    if (ad.mediaType === 'video' && ad.videoUrl) urls = [ad.videoUrl];
    else if (ad.imageUrls && ad.imageUrls.length) urls = ad.imageUrls.slice();
    else if (ad.mediaUrls && ad.mediaUrls.length) urls = ad.mediaUrls.slice();
    if (!urls.length) { toast('No media URL found for this ad'); return; }
    if (btn) { btn.disabled = true; }
    toast('Downloading ' + urls.length + ' file' + (urls.length > 1 ? 's' : '') + '…');
    sendMessage({
      type: 'DOWNLOAD_MEDIA',
      urls: urls,
      archiveId: ad.archiveId,
      advertiser: ad.advertiser,
      mediaType: ad.mediaType
    }).then(function (res) {
      if (btn) btn.disabled = false;
      if (!res || !res.ok) toast('Download failed: ' + ((res && res.error) || 'unknown error'));
    });
  }

  function copyRecord(rec, btn) {
    var text = rec.ad.copyText || '';
    if (!text) { toast('No ad copy captured for this card'); return; }
    var done = function () {
      if (btn) { var old = btn.textContent; btn.textContent = '✓ Copied'; setTimeout(function () { btn.textContent = old; }, 1400); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.documentElement.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) { toast('Copy failed'); }
  }

  function toggleSave(rec) {
    var id = String(rec.ad.archiveId);
    var idx = -1;
    for (var i = 0; i < state.swipe.length; i++) {
      if (String(state.swipe[i].archiveId) === id) { idx = i; break; }
    }
    if (idx >= 0) {
      state.swipe.splice(idx, 1);
      toast('Removed from Swipe File');
    } else {
      var saved = Object.assign({}, rec.ad, {
        tier: rec.info.tier,
        daysRunning: rec.info.days,
        savedAt: new Date().toISOString(),
        sourceUrl: location.href
      });
      state.swipe.unshift(saved);
      toast('Saved to Swipe File');
    }
    syncSaveButtons();
    updatePanel();
    storageSet((function () { var o = {}; o[KEYS.swipe] = state.swipe; return o; })());
  }

  function analyzeRecord(rec) {
    var id = String(rec.ad.archiveId);
    var exists = state.swipe.some(function (a) { return String(a.archiveId) === id; });
    if (!exists) {
      var saved = Object.assign({}, rec.ad, {
        tier: rec.info.tier,
        daysRunning: rec.info.days,
        savedAt: new Date().toISOString(),
        sourceUrl: location.href
      });
      state.swipe.unshift(saved);
      syncSaveButtons();
      updatePanel();
      var o = {}; o[KEYS.swipe] = state.swipe;
      storageSet(o);
    }
    sendMessage({ type: 'OPEN_STUDIO', hash: '#analyze=' + encodeURIComponent(id) });
  }

  function syncSaveButtons() {
    var byId = {};
    for (var i = 0; i < state.swipe.length; i++) byId[String(state.swipe[i].archiveId)] = true;
    for (var j = 0; j < state.records.length; j++) {
      var rec = state.records[j];
      var btn = rec.refs && rec.refs.saveBtn;
      if (!btn) continue;
      var isSaved = !!byId[String(rec.ad.archiveId)];
      btn.textContent = isSaved ? '✓ Saved' : '🔖 Save';
      btn.className = isSaved ? 'adradar-btn adradar-btn-saved' : 'adradar-btn';
    }
  }

  // ----------------------------------------------------- filter & sort -----
  function matchesFilter(rec, filter) {
    if (filter === 'all') return true;
    if (filter === 'winner') return rec.info.tier === 'winner' || rec.info.tier === 'top';
    if (filter === 'top') return rec.info.tier === 'top';
    if (filter === 'video') return rec.ad.mediaType === 'video';
    if (filter === 'image') return rec.ad.mediaType === 'image' || rec.ad.mediaType === 'carousel';
    return true;
  }

  function applyFilter() {
    var i;
    for (i = 0; i < state.records.length; i++) {
      var rec = state.records[i];
      var show = matchesFilter(rec, state.filter);
      if (rec.el && rec.el.classList) rec.el.classList.toggle('adradar-hidden', !show);
    }
    // Reorder cards inside each shared parent.
    var groups = [];
    var parentMap = typeof Map !== 'undefined' ? new Map() : null;
    for (i = 0; i < state.records.length; i++) {
      var r = state.records[i];
      if (!r.el || !r.el.parentElement) continue;
      var p = r.el.parentElement;
      var g = parentMap.get(p);
      if (!g) { g = []; parentMap.set(p, g); groups.push(g); }
      g.push(r);
    }
    for (var gi = 0; gi < groups.length; gi++) {
      var group = groups[gi];
      if (group.length < 2) continue;
      var sorted = group.slice().sort(function (a, b) {
        if (state.sort === 'longest') {
          var da = a.info.days === null || a.info.days === undefined ? -1 : a.info.days;
          var db = b.info.days === null || b.info.days === undefined ? -1 : b.info.days;
          if (db !== da) return db - da;
        } else if (state.sort === 'newest') {
          var na = a.info.days === null || a.info.days === undefined ? 1e9 : a.info.days;
          var nb = b.info.days === null || b.info.days === undefined ? 1e9 : b.info.days;
          if (na !== nb) return na - nb;
        }
        return a.order - b.order;
      });
      var parent = group[0].el.parentElement;
      for (var k = 0; k < sorted.length; k++) {
        if (sorted[k].el.parentElement === parent) parent.appendChild(sorted[k].el);
      }
    }
  }

  // --------------------------------------------------------- snapshot ------
  function urlPageId() {
    try {
      var params = new URLSearchParams(location.search);
      return params.get('view_all_page_id') || params.get('page_id') || '';
    } catch (e) { return ''; }
  }

  function deriveBrand() {
    var pageId = urlPageId();
    var advertiser = state.page.advertiser || '';
    if (pageId) {
      if (!advertiser || /ad library/i.test(advertiser)) {
        for (var i = 0; i < state.records.length; i++) {
          if (state.records[i].ad.advertiser) { advertiser = state.records[i].ad.advertiser; break; }
        }
      }
    } else {
      pageId = '';
      advertiser = '';
    }
    var key = pageId ? snapLib.brandKey(advertiser, pageId) : '';
    return { key: key, advertiser: advertiser, pageId: pageId };
  }

  function updateSnapshotDiff() {
    var brand = deriveBrand();
    state.brand = brand;
    state.addedIds = {};
    if (!brand.key) { state.diff = null; return; }
    var snap = state.snapshots[brand.key];
    if (!snap) { state.diff = null; return; }
    var ads = state.records.map(function (r) { return r.ad; });
    state.diff = snapLib.diff(snap, ads);
    for (var i = 0; i < state.diff.added.length; i++) {
      state.addedIds[String(state.diff.added[i].archiveId)] = true;
    }
  }

  function syncNewChips() {
    for (var i = 0; i < state.records.length; i++) {
      var rec = state.records[i];
      if (!rec.refs || !rec.refs.newChip) continue;
      rec.refs.newChip.style.display = state.addedIds[String(rec.ad.archiveId)] ? '' : 'none';
    }
  }

  function saveCurrentSnapshot() {
    var brand = deriveBrand();
    if (!brand.key) { toast('Open a specific advertiser page to save a snapshot'); return; }
    var ads = state.records.map(function (r) { return r.ad; });
    if (!ads.length) { toast('No ads detected yet'); return; }
    var snapshot = snapLib.makeSnapshot(ads, {
      advertiser: brand.advertiser,
      pageId: brand.pageId,
      brandKey: brand.key,
      now: new Date()
    });
    state.snapshots[brand.key] = snapshot;
    updateSnapshotDiff();
    syncNewChips();
    renderPanel();
    var o = {}; o[KEYS.snapshots] = state.snapshots;
    storageSet(o);
    toast('Snapshot saved · ' + snapshot.count + ' ads');
  }

  // ----------------------------------------------------------- panel -------
  var panel = { host: null, root: null, body: null, stats: null, snapshotBox: null, swipeCount: null, proTag: null, filterBtns: [] };

  function buildPanel() {
    if (panel.host) return;
    var host = document.createElement('div');
    host.id = 'adradar-panel-host';
    host.setAttribute('data-adradar-ui', 'panel');
    var root = host.attachShadow({ mode: 'open' });
    root.innerHTML = [
      '<style>',
      '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Malgun Gothic",sans-serif;}',
      '.panel{width:268px;background:#0f172a;color:#e2e8f0;border-radius:14px;box-shadow:0 12px 32px rgba(15,23,42,.45);border:1px solid #1e293b;overflow:hidden;}',
      '.head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:linear-gradient(135deg,#1e293b,#0f172a);border-bottom:1px solid #1e293b;}',
      '.logo{font-weight:800;font-size:13px;letter-spacing:.2px;color:#f8fafc;}',
      '.pro{font-size:9px;font-weight:800;padding:2px 6px;border-radius:5px;background:#334155;color:#cbd5e1;margin-left:auto;}',
      '.pro.on{background:linear-gradient(135deg,#7c3aed,#4f46e5);color:#fff;}',
      '.collapse{appearance:none;border:0;background:#1e293b;color:#cbd5e1;border-radius:6px;width:22px;height:22px;cursor:pointer;font-size:14px;line-height:1;}',
      '.body{padding:10px 12px 12px;}',
      '.stats{font-size:12px;color:#cbd5e1;margin-bottom:8px;line-height:1.45;}',
      '.stats b{color:#f8fafc;}',
      '.chips{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;}',
      '.chip{appearance:none;border:1px solid #334155;background:#1e293b;color:#cbd5e1;font-size:11px;font-weight:600;padding:5px 7px;border-radius:7px;cursor:pointer;white-space:nowrap;}',
      '.chip:hover{border-color:#64748b;}',
      '.chip.on{background:#f97316;border-color:#f97316;color:#fff;}',
      '.row{display:flex;align-items:center;gap:6px;margin-bottom:8px;}',
      '.row label{font-size:11px;color:#94a3b8;}',
      'select{flex:1;appearance:auto;background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:7px;font-size:11px;padding:5px 6px;}',
      '.snapshot{font-size:11px;color:#cbd5e1;background:#111c33;border:1px solid #1e293b;border-radius:8px;padding:8px;margin-bottom:8px;line-height:1.45;}',
      '.snapshot b{color:#f8fafc;}',
      '.snapshot button{margin-top:6px;appearance:none;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-size:11px;font-weight:600;padding:5px 8px;border-radius:6px;cursor:pointer;}',
      '.snapshot details{margin-top:5px;}',
      '.snapshot summary{cursor:pointer;color:#fca5a5;}',
      '.snapshot ul{margin:4px 0 0;padding-left:16px;}',
      '.snapshot li{margin:2px 0;color:#cbd5e1;}',
      '.btns{gap:6px;}',
      '.btns button{flex:1;appearance:none;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:11px;font-weight:700;padding:7px 6px;border-radius:8px;cursor:pointer;white-space:nowrap;}',
      '.btns button:hover{border-color:#64748b;}',
      '.btns button.primary{background:linear-gradient(135deg,#f97316,#ef4444);border-color:transparent;color:#fff;}',
      '</style>',
      '<div class="panel">',
      '  <div class="head"><span class="logo">📡 AdRadar</span><span class="pro" id="proTag">FREE</span><button class="collapse" id="collapseBtn" title="Collapse">–</button></div>',
      '  <div class="body" id="panelBody">',
      '    <div class="stats" id="stats">Scanning ads…</div>',
      '    <div class="chips" id="chips">',
      '      <button class="chip on" data-filter="all">All</button>',
      '      <button class="chip" data-filter="winner">🔥 Winner 14d+</button>',
      '      <button class="chip" data-filter="top">👑 Top 30d+</button>',
      '      <button class="chip" data-filter="video">🎬 Video</button>',
      '      <button class="chip" data-filter="image">🖼 Image</button>',
      '    </div>',
      '    <div class="row"><label for="sortSel">Sort</label><select id="sortSel"><option value="default">Default order</option><option value="longest">Longest running</option><option value="newest">Newest first</option></select></div>',
      '    <div class="snapshot" id="snapshotBox"></div>',
      '    <div class="row btns"><button id="openSwipe">🔖 Swipe (<span id="swipeCount">0</span>)</button><button id="openStudio" class="primary">✨ Studio</button></div>',
      '  </div>',
      '</div>'
    ].join('\n');

    var chips = root.getElementById('chips');
    chips.addEventListener('click', function (ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest('.chip') : null;
      if (!target) return;
      state.filter = target.getAttribute('data-filter') || 'all';
      Array.prototype.forEach.call(chips.querySelectorAll('.chip'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-filter') === state.filter);
      });
      applyFilter();
    });
    root.getElementById('sortSel').addEventListener('change', function (ev) {
      state.sort = ev.target.value;
      applyFilter();
    });
    root.getElementById('snapshotBox').addEventListener('click', function (ev) {
      if (ev.target && ev.target.id === 'saveSnapBtn') saveCurrentSnapshot();
    });
    root.getElementById('openSwipe').addEventListener('click', function () {
      sendMessage({ type: 'OPEN_STUDIO', hash: '#swipe' });
    });
    root.getElementById('openStudio').addEventListener('click', function () {
      sendMessage({ type: 'OPEN_STUDIO', hash: '#swipe' });
    });
    root.getElementById('collapseBtn').addEventListener('click', function () {
      state.collapsed = !state.collapsed;
      root.getElementById('panelBody').style.display = state.collapsed ? 'none' : 'block';
      root.getElementById('collapseBtn').textContent = state.collapsed ? '+' : '–';
    });

    panel.root = root;
    panel.body = root.getElementById('panelBody');
    panel.stats = root.getElementById('stats');
    panel.snapshotBox = root.getElementById('snapshotBox');
    panel.swipeCount = root.getElementById('swipeCount');
    panel.proTag = root.getElementById('proTag');
    document.documentElement.appendChild(host);
    panel.host = host;
    updatePanel();
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }

  function renderPanel() {
    if (!panel.stats) return;
    var sum = winning.summarize(state.records.map(function (r) { return r.ad; }));
    panel.stats.innerHTML = '<b>' + sum.total + '</b> ads · 🔥 <b>' + (sum.winners + sum.top) + '</b> winners · 👑 <b>' + sum.top + '</b> top<br>Longest running: <b>' + (sum.longestDays || 0) + 'd</b>';
    panel.swipeCount.textContent = String(state.swipe.length);
    var pro = isProActive();
    panel.proTag.textContent = pro ? 'PRO' : 'FREE';
    panel.proTag.className = pro ? 'pro on' : 'pro';

    var box = panel.snapshotBox;
    var brand = state.brand;
    if (!brand || !brand.key) {
      box.innerHTML = '📸 Brand snapshots: open an advertiser page (<b>View ads</b> from a page) to compare new & stopped ads on your next visit.';
      return;
    }
    var snap = state.snapshots[brand.key];
    var label = escapeHtml(brand.advertiser || 'This advertiser');
    if (!snap) {
      box.innerHTML = '📸 <b>' + label + '</b> has no snapshot yet.<br><button id="saveSnapBtn" type="button">Save snapshot now</button>';
      return;
    }
    var taken = snap.takenAt ? new Date(snap.takenAt) : null;
    var takenText = taken && !isNaN(taken.getTime()) ? (taken.getMonth() + 1) + '/' + taken.getDate() + ' ' + String(taken.getHours()).padStart(2, '0') + ':' + String(taken.getMinutes()).padStart(2, '0') : '';
    var d = state.diff;
    var html = '📸 <b>' + label + '</b> · snapshot ' + takenText + ' (' + snap.count + ' ads)<br>';
    if (d) {
      html += '🆕 <b>' + d.counts.added + '</b> new · ⏹ <b>' + d.counts.removed + '</b> stopped · ➖ ' + d.counts.unchanged + ' same';
      if (d.counts.removed > 0) {
        html += '<details><summary>' + d.counts.removed + ' stopped ad' + (d.counts.removed > 1 ? 's' : '') + '</summary><ul>';
        for (var i = 0; i < Math.min(d.counts.removed, 6); i++) {
          var rem = d.removed[i];
          var excerpt = String(rem.copyText || rem.archiveId || '').slice(0, 70);
          html += '<li>' + escapeHtml(excerpt) + (rem.startDate ? ' · ' + escapeHtml(rem.startDate) : '') + '</li>';
        }
        html += '</ul></details>';
      }
    }
    html += '<br><button id="saveSnapBtn" type="button">Update snapshot</button>';
    box.innerHTML = html;
  }

  function updatePanel() {
    renderPanel();
  }

  // ------------------------------------------------------------- scan ------
  var scanTimer = null;
  var lastScanAt = 0;

  function scheduleScan() {
    if (scanTimer) return;
    var wait = Math.max(80, 550 - (Date.now() - lastScanAt));
    scanTimer = setTimeout(function () { scanTimer = null; scan(); }, wait);
  }

  function scan() {
    if (state.scanning || !document.body) return;
    state.scanning = true;
    try {
      lastScanAt = Date.now();
      var now = new Date();
      var ctx = {
        now: now,
        sourceUrl: location.href,
        advertiser: state.page.advertiser,
        pageId: state.page.pageId
      };

      // Resolve advertiser page context if the URL names a page.
      var pageId = urlPageId();
      if (pageId && state.page.pageId !== pageId) {
        var pageInfo = detector.collectAdvertiserFromPage(document);
        state.page = { advertiser: pageInfo.advertiser || '', pageId: pageId };
        ctx.advertiser = state.page.advertiser;
        ctx.pageId = pageId;
      } else if (!pageId && state.page.pageId) {
        state.page = { advertiser: '', pageId: '' };
      }

      // Drop records whose DOM node left the document.
      state.records = state.records.filter(function (r) { return r.el && r.el.isConnected; });

      // Primary pass: text nodes containing "Library ID".
      var idEls = findLibraryIdElements();
      var roots = typeof Set !== 'undefined' ? new Set() : null;
      for (var i = 0; i < idEls.length; i++) {
        var root = detector.findCardRoot(idEls[i]);
        if (!root || roots.has(root)) continue;
        if (root.dataset && root.dataset.adradarUi) continue;
        roots.add(root);
        processCard(root, ctx);
      }
      // Fallback pass: "See ad details" anchors carrying ?id=<digits>.
      var anchors = findAnchorElements();
      for (var j = 0; j < anchors.length; j++) {
        var anchorRoot = detector.findCardRoot(anchors[j]);
        if (!anchorRoot || roots.has(anchorRoot)) continue;
        if (anchorRoot.dataset && anchorRoot.dataset.adradarUi) continue;
        var idInText = currentArchiveIdOf(anchorRoot);
        if (!idInText) continue;
        roots.add(anchorRoot);
        processCard(anchorRoot, ctx);
      }

      if (pageId && state.page.pageId === pageId && !state.page.advertiser) {
        for (var a = 0; a < state.records.length; a++) {
          if (state.records[a].ad.advertiser) { state.page.advertiser = state.records[a].ad.advertiser; break; }
        }
      }

      updateSnapshotDiff();
      applyFilter();
      syncNewChips();
      renderPanel();
    } catch (err) {
      // Never break the host page.
      if (typeof console !== 'undefined' && console.debug) console.debug('[AdRadar] scan error', err);
    } finally {
      state.scanning = false;
    }
  }

  // ------------------------------------------------------------- boot ------
  function boot() {
    buildPanel();
    scan();
    var observer = new MutationObserver(function () { scheduleScan(); });
    observer.observe(document.body, { childList: true, subtree: true });
    setInterval(function () {
      if (location.href !== state.lastHref) {
        state.lastHref = location.href;
        state.page = { advertiser: '', pageId: '' };
        scheduleScan();
      }
    }, 1500);
    // Safety net for virtualized lists that reuse nodes without mutations.
    setInterval(function () { scheduleScan(); }, 4000);
  }

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes[KEYS.swipe]) {
      state.swipe = changes[KEYS.swipe].newValue || [];
      syncSaveButtons();
      renderPanel();
    }
    if (changes[KEYS.snapshots]) {
      state.snapshots = changes[KEYS.snapshots].newValue || {};
      updateSnapshotDiff();
      syncNewChips();
      renderPanel();
    }
    if (changes[KEYS.license]) {
      state.license = changes[KEYS.license].newValue || null;
      renderPanel();
    }
  });

  storageGet([KEYS.swipe, KEYS.snapshots, KEYS.license]).then(function (data) {
    state.swipe = data[KEYS.swipe] || [];
    state.snapshots = data[KEYS.snapshots] || {};
    state.license = data[KEYS.license] || null;
    boot();
  });
})();
