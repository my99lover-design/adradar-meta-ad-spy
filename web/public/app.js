/* AdRadar free web analyzer (BYOK) — runs entirely in the visitor's browser. */
(function () {
  'use strict';
  var AdRadar = globalThis.AdRadar;
  var promptLib = AdRadar && AdRadar.prompt;
  var ai = AdRadar && AdRadar.ai;
  if (!promptLib || !ai) return;

  var LS_KEYS = 'adradar.web.keys';
  var LS_PROVIDER = 'adradar.web.provider';
  var LS_MODEL = 'adradar.web.model';

  var state = { busy: false, lastResult: null, resultProvider: '' };

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function readKeys() {
    try { return JSON.parse(localStorage.getItem(LS_KEYS) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeKeys(keys) {
    try { localStorage.setItem(LS_KEYS, JSON.stringify(keys)); } catch (e) { /* storage may be blocked */ }
  }
  function toast(msg) {
    var el = $('webToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'webToast';
      el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#0f172a;border:1px solid #334155;color:#f8fafc;padding:10px 16px;border-radius:10px;font-weight:700;font-size:13px;z-index:200;box-shadow:0 10px 30px rgba(0,0,0,.45)';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.style.display = 'none'; }, 2200);
  }

  function currentProvider() { return ai.normalizeProvider($('providerSel').value); }

  function refreshKeyUi() {
    var provider = currentProvider();
    var keys = readKeys();
    var saved = keys[provider] || '';
    $('keyInput').value = saved;
    $('keyHint').textContent = saved ? '(saved in this browser — ' + ai.PROVIDERS[provider].label + ')' : '(' + ai.PROVIDERS[provider].label + ' key — stored only in this browser)';
  }

  function onProviderChange(resetModel) {
    var provider = currentProvider();
    if (resetModel) $('modelInput').value = ai.PROVIDERS[provider].defaultModel;
    refreshKeyUi();
  }

  function setStatus(elId, msg, isErr) {
    var el = $(elId);
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.className = 'status' + (isErr ? ' err' : '');
    el.textContent = msg;
  }

  function setError(msg) {
    var el = $('analyzeError');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = msg;
  }

  function renderResult(parsed) {
    var box = $('resultBox');
    if (!parsed) {
      box.innerHTML = '<div class="result-empty"><div class="emoji">🎯</div><p>Your <b>first 3-second hook</b>, core angles, CTA and <b>3 script variations</b> will appear here.</p><p class="muted-small">Click "Load sample ad" on the left to see how it works.</p></div>';
      return;
    }
    if (!parsed.ok) {
      box.innerHTML = '<div class="result-block"><h3>Raw AI reply</h3><p class="muted-small">' + esc(parsed.error || '') + '</p><pre class="raw-reply">' + esc(parsed.raw || '') + '</pre></div>';
      return;
    }
    var html = '';
    html += '<div class="result-block"><h3>🎯 First 3-second hook</h3><div class="hook-text">' + esc(parsed.hook || '—') + '</div>';
    if (parsed.hookBreakdown) html += '<p style="color:#cbd5e1;margin:10px 0 0;font-size:14px">' + esc(parsed.hookBreakdown) + '</p>';
    html += '</div>';
    if (parsed.angles && parsed.angles.length) {
      html += '<div class="result-block"><h3>💡 Core angles</h3><ul class="angles">';
      for (var i = 0; i < parsed.angles.length; i++) html += '<li>' + esc(parsed.angles[i]) + '</li>';
      html += '</ul></div>';
    }
    if (parsed.cta) html += '<div class="result-block"><h3>📣 CTA</h3><p style="margin:0;font-size:14px">' + esc(parsed.cta) + '</p></div>';
    if (parsed.scripts && parsed.scripts.length) {
      html += '<div class="result-block"><h3>🎬 Script variations</h3>';
      for (var j = 0; j < parsed.scripts.length; j++) {
        var sc = parsed.scripts[j];
        html += '<div class="script-card"><div class="script-head"><div class="script-title">' + esc(sc.title || ('Variation ' + (j + 1))) + '</div><button class="link-btn" type="button" data-copy-script="' + j + '">📋 Copy</button></div><p class="script-body">' + esc(sc.script || '') + '</p></div>';
      }
      html += '</div>';
    }
    html += '<div class="result-block" style="border-top:1px solid #1e293b;padding-top:14px;margin-top:18px">';
    html += '<h3 style="color:#fbbf24">Want this inside the Meta Ad Library?</h3>';
    html += '<p class="muted-small" style="margin:0 0 10px">AdRadar Pro adds the Hook &amp; Script Analyzer, 1-click downloads, Winner badges and brand snapshot diff straight into every ad card. $29 one-time.</p>';
    html += '<a class="btn primary" href="https://lovelife465.gumroad.com/l/adradar-pro" target="_blank" rel="noopener">Get AdRadar Pro — $29 ↗</a>';
    html += '</div>';
    box.innerHTML = html;
  }

  function extractFromUrl() {
    var url = ($('urlInput').value || '').trim();
    if (!url) { setStatus('extractStatus', 'Paste a landing or product page URL first.', true); return; }
    var btn = $('extractBtn');
    btn.disabled = true;
    btn.textContent = 'Extracting…';
    setStatus('extractStatus', 'Fetching the page text…', false);
    fetch('/api/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: url })
    }).then(function (res) { return res.json(); }).then(function (data) {
      btn.disabled = false;
      btn.textContent = 'Extract page text';
      if (!data || !data.ok) {
        setStatus('extractStatus', (data && data.error) || 'Could not extract that page.', true);
        return;
      }
      var parts = [];
      if (data.title) parts.push(data.title);
      if (data.description) parts.push(data.description);
      if (data.headings && data.headings.length) parts.push(data.headings.join(' · '));
      if (data.text) parts.push(data.text);
      var text = parts.join('\n\n').slice(0, 6000);
      $('copyInput').value = text;
      if (!$('landingInput') && !$('urlInput').value) return;
      setStatus('extractStatus', '✓ Extracted ' + text.length + ' characters from ' + (data.title || data.url) + ' — edit the copy if needed, then analyze.', false);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'Extract page text';
      setStatus('extractStatus', 'Network error while extracting the page.', true);
    });
  }

  function analyze() {
    if (state.busy) return;
    var provider = currentProvider();
    var model = ($('modelInput').value || '').trim() || ai.PROVIDERS[provider].defaultModel;
    var key = ($('keyInput').value || '').trim();
    var copy = ($('copyInput').value || '').trim();
    if (!key) { setError('Paste your ' + ai.PROVIDERS[provider].label + ' API key first (BYOK).'); return; }
    if (!copy) { setError('Paste a competitor ad copy or extract a landing page first.'); return; }
    setError('');

    if ($('rememberKey').checked) {
      var keys = readKeys();
      keys[provider] = key;
      writeKeys(keys);
      try { localStorage.setItem(LS_PROVIDER, provider); localStorage.setItem(LS_MODEL, model); } catch (e) { /* ignore */ }
    }

    var daysVal = $('daysInput').value;
    var ad = {
      advertiser: $('advInput').value.trim(),
      format: $('formatInput').value.trim(),
      daysRunning: daysVal === '' ? null : Number(daysVal),
      cta: $('ctaInput').value.trim(),
      landingUrl: ($('urlInput').value || '').trim(),
      copyText: copy
    };
    var built = promptLib.buildAnalyzerPrompt(ad, {
      myProduct: $('myProductInput').value.trim(),
      language: $('languageSel').value
    });
    var req = ai.buildRequest({ provider: provider, model: model, apiKey: key, system: built.system, user: built.user });

    state.busy = true;
    var btn = $('analyzeBtn');
    btn.disabled = true;
    btn.textContent = '✨ Analyzing with ' + ai.PROVIDERS[provider].label + '…';

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 90000);

    fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body), signal: controller.signal })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (json) { return { res: res, json: json }; });
      })
      .then(function (r) {
        clearTimeout(timer);
        state.busy = false;
        btn.disabled = false;
        btn.textContent = '✨ Analyze ad — free (BYOK)';
        if (!r.res.ok) {
          setError('AI provider error: ' + ai.extractError(r.json, r.res.status));
          return;
        }
        var text = ai.extractText(req.provider, r.json);
        if (!text) { setError('The AI provider returned an empty reply.'); return; }
        var parsed = promptLib.parseAnalyzerResponse(text);
        state.lastResult = parsed;
        renderResult(parsed);
        var box = $('resultBox');
        if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      })
      .catch(function (e) {
        clearTimeout(timer);
        state.busy = false;
        btn.disabled = false;
        btn.textContent = '✨ Analyze ad — free (BYOK)';
        var aborted = e && e.name === 'AbortError';
        setError(aborted ? 'The AI request timed out after 90s. Try again or pick a smaller model.' : ('Request failed: ' + ((e && e.message) || 'network/CORS error') + '. Check your connection and that the key is correct for the selected provider. Some providers hide error replies from browsers when a key is invalid — if the key is fresh, check its billing/quota or try another provider.'));
      });
  }

  function loadSample() {
    $('copyInput').value = 'Tired of dull skin by 3pm? Our Vitamin-C serum sold out 4 times — and this week it is back in stock. Tap Shop Now before it is gone again.';
    $('advInput').value = 'GlowSkin Official';
    $('formatInput').value = 'Video';
    $('daysInput').value = '21';
    $('ctaInput').value = 'Shop Now';
    $('urlInput').value = 'https://glowskin.example/serum';
    if (!$('myProductInput').value) $('myProductInput').value = 'AdRadar Pro — one-time $29 license for Meta ads research. For dropshippers, agencies and media buyers.';
  }

  function init() {
    try {
      var savedProvider = localStorage.getItem(LS_PROVIDER);
      if (savedProvider) $('providerSel').value = ai.normalizeProvider(savedProvider);
      var savedModel = localStorage.getItem(LS_MODEL);
      if (savedModel) $('modelInput').value = savedModel;
      var saved = readKeys()[currentProvider()];
      if (saved) $('keyInput').value = saved;
    } catch (e) { /* ignore */ }
    refreshKeyUi();

    $('providerSel').addEventListener('change', function () { onProviderChange(true); });
    $('analyzeBtn').addEventListener('click', analyze);
    $('extractBtn').addEventListener('click', extractFromUrl);
    $('sampleBtn').addEventListener('click', loadSample);
    $('forgetBtn').addEventListener('click', function () {
      writeKeys({});
      try { localStorage.removeItem(LS_PROVIDER); localStorage.removeItem(LS_MODEL); } catch (e) { /* ignore */ }
      $('keyInput').value = '';
      refreshKeyUi();
      toast('Saved keys removed from this browser');
    });
    $('resultBox').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-copy-script]') : null;
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-copy-script'));
      var script = state.lastResult && state.lastResult.scripts && state.lastResult.scripts[idx];
      if (!script) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(script.script).then(function () { toast('Script copied'); }).catch(function () { toast('Copy failed'); });
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
