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
  var PRO_URL = 'https://lovelife465.gumroad.com/l/adradar-pro';
  var CLOUD_URL = 'https://lovelife465.gumroad.com/l/creative-archive-cloud';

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

  function renderResult(parsed, opts) {
    var box = $('resultBox');
    if (!parsed) {
      box.innerHTML = '<div class="result-empty"><div class="emoji">🎯</div><p>Your <b>first 3-second hook</b>, core angles, CTA and <b>3 script variations</b> will appear here.</p><p class="muted-small">Click "Load sample ad" on the left to see how it works, or press <b>▶ 1-Click Live Demo</b> above.</p><p class="muted-small">Free on this page: BYOK AI hook analyzer · Pro <b>$29 one-time</b> puts it inside every Meta Ad Library ad card — 30-day money-back guarantee.</p></div>';
      return;
    }
    if (!parsed.ok) {
      box.innerHTML = '<div class="result-block"><h3>Raw AI reply</h3><p class="muted-small">' + esc(parsed.error || '') + '</p><pre class="raw-reply">' + esc(parsed.raw || '') + '</pre></div>';
      return;
    }
    var html = '';
    if (opts && opts.demo) {
      html += '<div class="demo-result-note"><b>● LIVE DEMO — sample output</b><br>This result is a pre-computed sample so you can see the exact format without a key. Paste your own OpenAI / Claude / Gemini key on the left and press <b>✨ Analyze ad</b> to run it live on this or any ad.</div>';
    }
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
    html += '<p class="muted-small" style="margin:0 0 10px">AdRadar Pro adds the Hook &amp; Script Analyzer, 1-click downloads, Winner badges and brand snapshot diff straight into every ad card. <b>$29 one-time</b> — not $59/month. BYOK: you pay your AI provider directly, no API markup. 30-day money-back guarantee.</p>';
    html += '<div class="upsell-actions"><a class="btn primary" href="' + PRO_URL + '" target="_blank" rel="noopener">Get AdRadar Pro — $29 ↗</a>';
    html += '<a class="btn" href="' + CLOUD_URL + '" target="_blank" rel="noopener">Unified Cloud — $19/mo ↗</a></div>';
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

  // ---------------------------------------------------------- live demo -----
  var DEMO_RESULT = {
    ok: true,
    hook: 'Tired of dull skin by 3pm?',
    hookBreakdown: 'A 2-second time-stamped pain callout (“by 3pm”) plus a concrete symptom (“dull skin”) makes the reader picture their own afternoon. Seven words — readable before the 3-second skip point.',
    angles: [
      'Scarcity proof: “sold out 4 times” signals demand without a single review or star rating.',
      'Loss aversion: “back in stock this week — before it is gone again” turns interest into a deadline.',
      'Concrete benefit: Vitamin-C + the 3pm slump is a visual promise, not a vague “glow” claim.'
    ],
    cta: 'Shop Now — limited restock, tap before it sells out again.',
    scripts: [
      {
        title: 'Variation 1 — Problem / Solution (15s, UGC selfie)',
        script: '0–3s: [Selfie, no filter] “By 3pm my skin looks like I didn’t sleep — every single day.”\n3–8s: [Hold up the serum] “This Vitamin-C serum sold out four times. I finally got one.”\n8–12s: [Dropper + glow] “Two drops in the morning and the 3pm dullness never showed up.”\n12–15s: “It’s back in stock this week — tap Shop Now before it’s gone again.”'
      },
      {
        title: 'Variation 2 — Social proof / Scarcity (15s, screen recording)',
        script: '0–3s: [Text overlay on the product page] “Sold out 4 times. Back this week only.”\n3–8s: [Scroll reviews] “Here’s what people keep saying after the 3pm slump.”\n8–12s: [Before / after 7-day split screen] “Vitamin-C serum, two drops, every morning.”\n12–15s: “Shop Now — the restock ends when this batch sells out.”'
      },
      {
        title: 'Variation 3 — Founder demo (20s, talking head + b-roll)',
        script: '0–3s: “We did not expect this serum to sell out four times.”\n3–10s: “Here’s why people buy it again: dull skin starts around 3pm, and this is the simplest fix.”\n10–16s: [B-roll: two drops after cleansing] “Two drops after cleansing. That’s it.”\n16–20s: “Back in stock this week — tap Shop Now before we sell out again.”'
      }
    ]
  };
  var DEMO_MS = 10000;
  var demoState = { timers: [], raf: 0 };
  function demoClear() {
    for (var i = 0; i < demoState.timers.length; i++) clearTimeout(demoState.timers[i]);
    demoState.timers = [];
    if (demoState.raf) { cancelAnimationFrame(demoState.raf); demoState.raf = 0; }
  }
  function demoSetStep(n) {
    var steps = document.querySelectorAll('#demoSteps li');
    for (var i = 0; i < steps.length; i++) {
      var s = Number(steps[i].getAttribute('data-step'));
      steps[i].classList.toggle('on', s === n);
      steps[i].classList.toggle('done', s < n || n === 99);
    }
  }
  function runLiveDemo() {
    demoClear();
    loadSample();
    var stage = $('demoStage');
    if (stage) stage.hidden = false;
    var bar = $('demoBar');
    if (bar) bar.style.width = '0%';
    $('demoStepText').textContent = 'Step 1 / 4 — sample ad loaded';
    if ($('demoTimer')) $('demoTimer').textContent = '10';
    demoSetStep(1);
    var sec = $('analyzer');
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var t0 = Date.now();
    function tick() {
      var elapsed = Date.now() - t0;
      if ($('demoTimer')) $('demoTimer').textContent = String(Math.max(0, Math.ceil((DEMO_MS - elapsed) / 1000)));
      if (bar) bar.style.width = Math.min(100, (elapsed / DEMO_MS) * 100) + '%';
      if (elapsed < DEMO_MS) demoState.raf = requestAnimationFrame(tick);
    }
    demoState.raf = requestAnimationFrame(tick);
    demoState.timers.push(setTimeout(function () {
      demoSetStep(2);
      $('demoStepText').textContent = 'Step 2 / 4 — extracting the first 3-second hook…';
    }, 1500));
    demoState.timers.push(setTimeout(function () {
      demoSetStep(3);
      state.lastResult = DEMO_RESULT;
      renderResult(DEMO_RESULT, { demo: true });
      $('demoStepText').textContent = 'Step 3 / 4 — hook, core angles & CTA ready';
    }, 3000));
    demoState.timers.push(setTimeout(function () {
      demoSetStep(4);
      $('demoStepText').textContent = 'Step 4 / 4 — 3 script variations generated (sample)';
      var box = $('resultBox');
      if (box && box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 5500));
    demoState.timers.push(setTimeout(function () {
      demoSetStep(99);
      $('demoStepText').textContent = '✓ Demo complete — sample result shown. Try your own ad live with your key.';
      var box = $('resultBox');
      if (box) { box.classList.add('demo-flash'); setTimeout(function () { box.classList.remove('demo-flash'); }, 1200); }
      toast('Demo complete — sample output shown. Run live with your own key.');
    }, DEMO_MS));
  }

  function initPromoBanner() {
    var el = $('topPromoBanner');
    if (!el) return;
    try { if (localStorage.getItem('adradar.promo.dismissed.v1') === '1') el.hidden = true; } catch (e) { /* ignore */ }
    var btn = el.querySelector('[data-dismiss-promo]');
    if (btn) btn.addEventListener('click', function () {
      el.hidden = true;
      try { localStorage.setItem('adradar.promo.dismissed.v1', '1'); } catch (e) { /* ignore */ }
    });
  }

  function init() {
    initPromoBanner();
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
    $('liveDemoBtn').addEventListener('click', runLiveDemo);
    $('demoReelPlayBtn').addEventListener('click', function (ev) { ev.preventDefault(); runLiveDemo(); });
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
