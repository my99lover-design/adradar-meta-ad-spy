/* AdRadar — lib/prompt.js
 * Builds the "AI Ad Hook & Script Analyzer" prompt and parses the JSON reply.
 * Shared by the extension (studio) and the free web app (same schema).
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});

  var SYSTEM_PROMPT = [
    'You are a direct-response advertising strategist who has analyzed thousands of Meta (Facebook/Instagram) ads.',
    'You read a competitor ad (copy, format, landing URL, how long it has been running) and reverse-engineer why it works.',
    'Respond with ONLY a valid JSON object — no markdown, no commentary — using exactly this shape:',
    '{',
    '  "hook": "the first-3-second hook, written as the actual opening line or on-screen text",',
    '  "hook_breakdown": "1-3 sentences on why this hook stops the scroll",',
    '  "angles": ["core selling angle 1", "core selling angle 2", "core selling angle 3"],',
    '  "cta": "the call-to-action the ad uses and why",',
    '  "scripts": [',
    '    {"title": "Variation 1 — short label", "script": "full 15-30s script: hook, body, CTA"},',
    '    {"title": "Variation 2 — short label", "script": "full 15-30s script: hook, body, CTA"},',
    '    {"title": "Variation 3 — short label", "script": "full 15-30s script: hook, body, CTA"}',
    '  ]',
    '}',
    'Write the scripts in the same language as the ad copy unless the user asks for another language.',
    'Make the three variations meaningfully different (e.g. problem-first, social proof, contrarian/demo).'
  ].join('\n');

  function clip(value, max) {
    var s = String(value === null || value === undefined ? '' : value);
    s = s.replace(/\s+/g, ' ').trim();
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  function buildAnalyzerPrompt(ad, opts) {
    var a = ad || {};
    var o = opts || {};
    var lines = [];
    lines.push('Analyze this competitor Meta ad and write three ready-to-shoot variations for my product.');
    lines.push('');
    lines.push('ADVERTISER: ' + (clip(a.advertiser, 120) || '(unknown)'));
    lines.push('FORMAT: ' + (clip(a.format || a.mediaType, 60) || '(unknown)'));
    lines.push('RUNNING FOR: ' + (a.daysRunning !== undefined && a.daysRunning !== null ? a.daysRunning + ' days' : (clip(a.startDate, 40) || 'unknown')));
    if (a.cta) lines.push('CTA: ' + clip(a.cta, 120));
    if (a.landingUrl) lines.push('LANDING URL: ' + clip(a.landingUrl, 400));
    lines.push('');
    lines.push('AD COPY:');
    lines.push('"""');
    lines.push(clip(a.copyText, 6000) || '(no copy captured — analyze from the fields above)');
    lines.push('"""');
    if (o.myProduct) {
      lines.push('');
      lines.push('MY PRODUCT (adapt the variations to this):');
      lines.push('"""' + clip(o.myProduct, 2000) + '"""');
    }
    if (o.language) {
      lines.push('');
      lines.push('OUTPUT LANGUAGE: ' + clip(o.language, 40));
    }
    return { system: SYSTEM_PROMPT, user: lines.join('\n') };
  }

  function asString(v, fallback) {
    if (typeof v === 'string') return v.trim();
    if (Array.isArray(v)) return v.map(function (x) { return asString(x, ''); }).filter(Boolean).join('\n');
    if (v && typeof v === 'object') {
      try { return JSON.stringify(v); } catch (e) { return fallback || ''; }
    }
    return fallback || '';
  }

  function stripCodeFences(text) {
    var t = String(text || '').trim();
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    return t.trim();
  }

  function extractJsonObject(text) {
    var t = stripCodeFences(text);
    var start = t.indexOf('{');
    var end = t.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    var candidate = t.slice(start, end + 1);
    try { return JSON.parse(candidate); } catch (e) { /* try next */ }
    // Tolerate trailing commas.
    try { return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')); } catch (e2) { return null; }
  }

  function parseAnalyzerResponse(text) {
    var obj = extractJsonObject(text);
    if (!obj || typeof obj !== 'object') {
      return {
        ok: false,
        raw: String(text || ''),
        hook: '',
        hookBreakdown: '',
        angles: [],
        cta: '',
        scripts: [],
        error: 'AI reply was not valid JSON'
      };
    }
    var scripts = Array.isArray(obj.scripts) ? obj.scripts : [];
    var normalizedScripts = [];
    for (var i = 0; i < scripts.length && normalizedScripts.length < 3; i++) {
      var s = scripts[i];
      if (typeof s === 'string') {
        normalizedScripts.push({ title: 'Variation ' + (normalizedScripts.length + 1), script: s.trim() });
      } else if (s && typeof s === 'object') {
        var scriptText = asString(s.script || s.body || s.content || '', '');
        if (scriptText) {
          normalizedScripts.push({
            title: asString(s.title || s.name || '', 'Variation ' + (normalizedScripts.length + 1)),
            script: scriptText
          });
        }
      }
    }
    var angles = Array.isArray(obj.angles)
      ? obj.angles.map(function (x) { return asString(x, ''); }).filter(Boolean)
      : (obj.angles ? [asString(obj.angles, '')] : []);

    return {
      ok: true,
      raw: String(text || ''),
      hook: asString(obj.hook, ''),
      hookBreakdown: asString(obj.hook_breakdown || obj.hookBreakdown || obj.why || '', ''),
      angles: angles,
      cta: asString(obj.cta, ''),
      scripts: normalizedScripts,
      error: null
    };
  }

  AdRadar.prompt = {
    SYSTEM_PROMPT: SYSTEM_PROMPT,
    buildAnalyzerPrompt: buildAnalyzerPrompt,
    parseAnalyzerResponse: parseAnalyzerResponse,
    extractJsonObject: extractJsonObject
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
