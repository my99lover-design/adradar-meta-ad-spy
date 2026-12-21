// AdRadar — dependency-free unit tests.
// Run: node tests/run-tests.js   (or bash scripts/test.sh)
'use strict';

require('../lib/dates.js');
require('../lib/winning.js');
require('../lib/csv.js');
require('../lib/prompt.js');
require('../lib/snapshot.js');
require('../lib/detector.js');
require('../lib/ai.js');
require('../lib/license.js');
require('../lib/cloud.js');

var AdRadar = globalThis.AdRadar;
var dates = AdRadar.dates;
var winning = AdRadar.winning;
var csv = AdRadar.csv;
var prompt = AdRadar.prompt;
var snapshot = AdRadar.snapshot;
var detector = AdRadar.detector;
var ai = AdRadar.ai;
var license = AdRadar.license;
var cloud = AdRadar.cloud;

var passed = 0;
var failed = [];
function test(name, fn) {
  try { fn(); passed++; }
  catch (e) { failed.push({ name: name, error: String((e && e.stack) || e) }); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error((msg ? msg + ': ' : '') + 'expected ' + JSON.stringify(expected) + ' but got ' + JSON.stringify(actual));
}
function deepEq(a, b, msg) {
  var x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((msg ? msg + ': ' : '') + 'expected ' + y + ' but got ' + x);
}

// ================================================================ dates ====
test('dates.extractStartDateString: English label', function () {
  eq(dates.extractStartDateString('Ad · Library ID: 123456 · Started running on Jan 5, 2026 · Active'), 'Jan 5, 2026');
});
test('dates.extractStartDateString: Korean label', function () {
  eq(dates.extractStartDateString('라이브러리 ID: 123\n2025년 10월 3일에 게재 시작'), '2025년 10월 3일');
});
test('dates.extractStartDateString: strips trailing status tokens', function () {
  eq(dates.extractStartDateString('Started running on Oct 3, 2025 Active'), 'Oct 3, 2025');
});
test('dates.extractStartDateString: none', function () {
  eq(dates.extractStartDateString('Library ID: 99'), null);
});
test('dates.parseStartDate: Month D, YYYY', function () {
  var r = dates.parseStartDate('Jan 5, 2026');
  assert(r.ok); eq(r.iso, '2026-01-05');
});
test('dates.parseStartDate: Month D YYYY without comma', function () {
  eq(dates.parseStartDate('October 3 2025').iso, '2025-10-03');
});
test('dates.parseStartDate: abbreviated with dot', function () {
  eq(dates.parseStartDate('Oct. 3, 2025').iso, '2025-10-03');
});
test('dates.parseStartDate: D Month YYYY', function () {
  eq(dates.parseStartDate('3 Oct 2025').iso, '2025-10-03');
});
test('dates.parseStartDate: ordinal D Month YYYY', function () {
  eq(dates.parseStartDate('21st November 2025').iso, '2025-11-21');
});
test('dates.parseStartDate: full month names', function () {
  eq(dates.parseStartDate('December 1, 2025').iso, '2025-12-01');
});
test('dates.parseStartDate: Korean', function () {
  eq(dates.parseStartDate('2025년 10월 3일').iso, '2025-10-03');
});
test('dates.parseStartDate: Korean with label', function () {
  eq(dates.parseStartDate('2026년 11월 28일에 게재 시작').iso, '2026-11-28');
});
test('dates.parseStartDate: ISO-like', function () {
  eq(dates.parseStartDate('2025-10-03').iso, '2025-10-03');
});
test('dates.parseStartDate: dotted', function () {
  eq(dates.parseStartDate('2025. 10. 3.').iso, '2025-10-03');
});
test('dates.parseStartDate: slashed YMD', function () {
  eq(dates.parseStartDate('2025/10/03').iso, '2025-10-03');
});
test('dates.parseStartDate: US style', function () {
  eq(dates.parseStartDate('10/03/2025').iso, '2025-10-03');
});
test('dates.parseStartDate: Spanish', function () {
  eq(dates.parseStartDate('3 de octubre de 2025').iso, '2025-10-03');
});
test('dates.parseStartDate: no year → most recent past', function () {
  var ref = new Date('2026-12-20T00:00:00Z');
  eq(dates.parseStartDate('Dec 1', ref).iso, '2026-12-01');
  eq(dates.parseStartDate('Dec 25', ref).iso, '2025-12-25');
});
test('dates.parseStartDate: invalid day (Feb 31)', function () {
  var r = dates.parseStartDate('Feb 31, 2026');
  assert(!r.ok); eq(r.reason, 'invalid-day');
});
test('dates.parseStartDate: empty', function () {
  assert(!dates.parseStartDate('').ok);
});
test('dates.parseStartDate: gibberish', function () {
  assert(!dates.parseStartDate('sometime last year').ok);
});
test('dates.daysBetween', function () {
  eq(dates.daysBetween(new Date('2026-11-28T00:00:00Z'), new Date('2026-12-20T00:00:00Z')), 22);
  eq(dates.daysBetween(new Date('2026-12-20T00:00:00Z'), new Date('2026-12-20T23:59:00Z')), 0);
});

// ============================================================== winning ====
var NOW = new Date('2026-12-20T00:00:00Z');
test('winning 13 days → active', function () {
  var c = winning.classify({ startDate: '2026-12-07' }, NOW);
  eq(c.tier, 'active'); eq(c.days, 13); eq(c.isWinner, false); eq(c.badgeText, '13d');
});
test('winning 14 days → 🔥 winner', function () {
  var c = winning.classify({ startDate: '2026-12-06' }, NOW);
  eq(c.tier, 'winner'); eq(c.days, 14); eq(c.isWinner, true); eq(c.badgeText, '🔥 Winner · 14d');
});
test('winning 29 days → winner', function () {
  eq(winning.classify({ startDate: '2026-11-21' }, NOW).tier, 'winner');
});
test('winning 30 days → 👑 top', function () {
  var c = winning.classify({ startDate: '2026-11-20' }, NOW);
  eq(c.tier, 'top'); eq(c.days, 30); eq(c.badgeText, '👑 Top Winner · 30d');
});
test('winning unknown date', function () {
  var c = winning.classify({ startDate: '' }, NOW);
  eq(c.tier, 'unknown'); eq(c.days, null); eq(c.badgeText, '');
});
test('winning future date clamps to 0', function () {
  var c = winning.classify({ startDate: '2027-01-01' }, NOW);
  eq(c.days, 0); eq(c.tier, 'active');
});
test('winning accepts Date object', function () {
  var c = winning.classify({ startDate: new Date('2026-11-01T00:00:00Z') }, NOW);
  eq(c.days, 49); eq(c.tier, 'top');
});
test('winning bad string → unknown', function () {
  eq(winning.classify({ startDate: 'not a date' }, NOW).tier, 'unknown');
});
test('winning.summarize', function () {
  var ads = [
    { startDate: '2026-11-01', mediaType: 'video' },   // top 49
    { startDate: '2026-12-06', mediaType: 'image' },   // winner 14
    { startDate: '2026-12-19', mediaType: 'video' },   // active 1
    { startDate: '', mediaType: 'carousel' }            // unknown
  ];
  var s = winning.summarize(ads, NOW);
  eq(s.total, 4); eq(s.top, 1); eq(s.winners, 1); eq(s.active, 1); eq(s.unknown, 1);
  eq(s.video, 2); eq(s.image, 2); eq(s.longestDays, 49);
});

// =================================================================== csv ====
var sampleAds = [
  {
    archiveId: '111', advertiser: 'Glow, "Skin" Inc', status: 'active', startDate: '2026-11-28',
    daysRunning: 22, tier: 'winner', mediaType: 'video', format: 'Video', cta: 'Shop Now',
    landingUrl: 'https://glowskin.example/serum?a=1&b=2', copyText: 'Line one\nLine "two", with comma',
    mediaUrls: ['https://x.fbcdn.net/a.mp4', 'https://x.fbcdn.net/b.jpg'], savedAt: '2026-12-20T00:00:00Z',
    sourceUrl: 'https://www.facebook.com/ads/library/?id=111'
  },
  {
    archiveId: '222', advertiser: '=HYPERLINK("evil")', startDate: '2026-11-01', daysRunning: 49,
    tier: 'top', mediaType: 'image', copyText: '+1 problem', mediaUrls: [], savedAt: '2026-12-19T00:00:00Z'
  }
];
test('csv.escapeCell quotes comma/quote/newline', function () {
  eq(csv.escapeCell('a,b'), '"a,b"');
  eq(csv.escapeCell('say "hi"'), '"say ""hi"""');
  eq(csv.escapeCell('a\nb'), '"a\nb"');
  eq(csv.escapeCell('plain'), 'plain');
});
test('csv.sanitizeFormula blocks = + - @', function () {
  eq(csv.sanitizeFormula('=SUM(A1)'), "'=SUM(A1)");
  eq(csv.sanitizeFormula('+1'), "'+1");
  eq(csv.sanitizeFormula('-2'), "'-2");
  eq(csv.sanitizeFormula('@x'), "'@x");
  eq(csv.sanitizeFormula('normal'), 'normal');
});
test('csv.toCSV header + rows', function () {
  var out = csv.toCSV(sampleAds);
  var lines = out.split('\r\n');
  eq(lines[0], csv.COLUMNS.join(','));
  assert(lines[0].indexOf('archiveId') === 0);
  assert(out.indexOf('"Glow, ""Skin"" Inc"') > -1, 'advertiser quoted');
  assert(out.indexOf('"Line one\nLine ""two"", with comma"') > -1, 'multiline copy quoted');
  assert(out.indexOf('https://x.fbcdn.net/a.mp4 | https://x.fbcdn.net/b.jpg') > -1, 'media joined');
  assert(out.indexOf("'=HYPERLINK") > -1, 'formula guarded');
  eq(lines.length, 4); // header + 2 rows + trailing empty
});
test('csv.toCSV empty', function () {
  eq(csv.toCSV([]), csv.COLUMNS.join(',') + '\r\n');
});
test('csv.toJSON structure', function () {
  var out = JSON.parse(csv.toJSON(sampleAds, { exportedAt: '2026-12-20T00:00:00Z' }));
  eq(out.app, 'AdRadar'); eq(out.schema, 'adradar.swipe.v1'); eq(out.count, 2); eq(out.ads.length, 2);
  eq(out.exportedAt, '2026-12-20T00:00:00Z');
});
test('csv.parseSwipeJSON roundtrip', function () {
  var parsed = csv.parseSwipeJSON(csv.toJSON(sampleAds));
  eq(parsed.length, 2); eq(parsed[0].archiveId, '111');
  eq(csv.parseSwipeJSON('not json'), null);
  eq(csv.parseSwipeJSON('{"ads":[{"archiveId":"1"}]}').length, 1);
});
test('csv.normalizeRow joins media arrays', function () {
  eq(csv.normalizeRow(sampleAds[0]).mediaUrls, 'https://x.fbcdn.net/a.mp4 | https://x.fbcdn.net/b.jpg');
  eq(csv.normalizeRow(null).archiveId, '');
});

// ================================================================ prompt ====
var adForPrompt = {
  advertiser: 'GlowSkin Official', format: 'Video', daysRunning: 22, cta: 'Shop Now',
  landingUrl: 'https://glowskin.example/serum',
  copyText: 'Tired of dull skin by 3pm? Our Vitamin-C serum sold out 4 times.'
};
test('prompt.buildAnalyzerPrompt includes ad fields', function () {
  var p = prompt.buildAnalyzerPrompt(adForPrompt, { myProduct: 'AdRadar Pro', language: 'Korean' });
  assert(p.system.indexOf('JSON') > -1);
  assert(p.user.indexOf('GlowSkin Official') > -1);
  assert(p.user.indexOf('Tired of dull skin by 3pm?') > -1);
  assert(p.user.indexOf('22 days') > -1);
  assert(p.user.indexOf('https://glowskin.example/serum') > -1);
  assert(p.user.indexOf('AdRadar Pro') > -1);
  assert(p.user.indexOf('OUTPUT LANGUAGE: Korean') > -1);
});
test('prompt.buildAnalyzerPrompt tolerates empty ad', function () {
  var p = prompt.buildAnalyzerPrompt({});
  assert(p.user.indexOf('(no copy captured') > -1);
  assert(p.user.indexOf('AD COPY:') > -1);
});
test('prompt.parseAnalyzerResponse valid JSON', function () {
  var reply = JSON.stringify({
    hook: 'It is 3pm. Your skin is clocking out.',
    hook_breakdown: 'Names the pain first.',
    angles: ['social proof', 'urgency'],
    cta: 'Shop Now before it sells out',
    scripts: [
      { title: 'V1', script: 'script one' },
      { title: 'V2', script: 'script two' },
      { title: 'V3', script: 'script three' },
      { title: 'V4', script: 'extra ignored' }
    ]
  });
  var r = prompt.parseAnalyzerResponse(reply);
  assert(r.ok);
  eq(r.hook, 'It is 3pm. Your skin is clocking out.');
  eq(r.hookBreakdown, 'Names the pain first.');
  deepEq(r.angles, ['social proof', 'urgency']);
  eq(r.scripts.length, 3);
  eq(r.scripts[1].title, 'V2'); eq(r.scripts[2].script, 'script three');
});
test('prompt.parseAnalyzerResponse fenced JSON + trailing comma', function () {
  var reply = '```json\n{"hook":"H","angles":["a",],"scripts":[{"title":"T","script":"S"},],"cta":"C",}\n```';
  var r = prompt.parseAnalyzerResponse(reply);
  assert(r.ok); eq(r.hook, 'H'); eq(r.scripts.length, 1); eq(r.scripts[0].script, 'S');
});
test('prompt.parseAnalyzerResponse invalid → ok false with raw', function () {
  var r = prompt.parseAnalyzerResponse('Sorry, I cannot do that.');
  assert(!r.ok); eq(r.raw, 'Sorry, I cannot do that.'); eq(r.scripts.length, 0);
  assert(r.error);
});
test('prompt.parseAnalyzerResponse accepts string scripts & single angle', function () {
  var r = prompt.parseAnalyzerResponse('{"hook":"H","angles":"one angle","scripts":["plain script"]}');
  assert(r.ok); deepEq(r.angles, ['one angle']); eq(r.scripts[0].title, 'Variation 1'); eq(r.scripts[0].script, 'plain script');
});

// ============================================================== snapshot ====
test('snapshot.brandKey', function () {
  eq(snapshot.brandKey('GlowSkin Official', '12345'), 'page:12345');
  eq(snapshot.brandKey('  GlowSkin   Official ', ''), 'brand:glowskin official');
  eq(snapshot.brandKey('', ''), '');
});
test('snapshot.makeSnapshot dedupes and keeps slim ads', function () {
  var snap = snapshot.makeSnapshot([
    { archiveId: '1', advertiser: 'A', copyText: 'x'.repeat(600), startDate: '2026-12-01', daysRunning: 19 },
    { archiveId: '1', advertiser: 'A' },
    { archiveId: '2', advertiser: 'A' },
    { advertiser: 'A' }
  ], { advertiser: 'A', pageId: '99', now: '2026-12-20T00:00:00Z' });
  eq(snap.brand, 'page:99'); eq(snap.count, 2); deepEq(snap.adIds, ['1', '2']);
  eq(snap.ads[0].copyText.length, 400); eq(snap.takenAt, '2026-12-20T00:00:00.000Z');
});
test('snapshot.diff added / removed / unchanged', function () {
  var prev = snapshot.makeSnapshot([
    { archiveId: '1', advertiser: 'A', copyText: 'old one' },
    { archiveId: '2', advertiser: 'A', copyText: 'old two' },
    { archiveId: '3', advertiser: 'A', copyText: 'old three' }
  ], { advertiser: 'A' });
  var d = snapshot.diff(prev, [
    { archiveId: '2', advertiser: 'A' },
    { archiveId: '3', advertiser: 'A' },
    { archiveId: '4', advertiser: 'A', copyText: 'brand new' }
  ]);
  eq(d.counts.added, 1); eq(d.counts.removed, 1); eq(d.counts.unchanged, 2); eq(d.counts.previous, 3); eq(d.counts.current, 3);
  eq(d.added[0].archiveId, '4'); eq(d.removed[0].archiveId, '1'); eq(d.removed[0].copyText, 'old one');
  assert(snapshot.hasChanges(d));
});
test('snapshot.diff no change', function () {
  var prev = snapshot.makeSnapshot([{ archiveId: '1' }, { archiveId: '2' }], {});
  var d = snapshot.diff(prev, [{ archiveId: '1' }, { archiveId: '2' }]);
  eq(d.counts.added, 0); eq(d.counts.removed, 0); assert(!snapshot.hasChanges(d));
});
test('snapshot.diff handles null snapshot', function () {
  var d = snapshot.diff(null, [{ archiveId: '9' }]);
  eq(d.counts.added, 1); eq(d.counts.removed, 0);
});

// ============================================================== detector ====
test('detector.parseArchiveIdFromText', function () {
  eq(detector.parseArchiveIdFromText('Library ID: 1234567890123'), '1234567890123');
  eq(detector.parseArchiveIdFromText('Library ID 991234'), '991234');
  eq(detector.parseArchiveIdFromText('no id here'), null);
});
test('detector.parseArchiveIdFromHref', function () {
  eq(detector.parseArchiveIdFromHref('https://www.facebook.com/ads/library/?id=1234567890'), '1234567890');
  eq(detector.parseArchiveIdFromHref('https://www.facebook.com/ads/library/?active_status=all&ad_id=55512345'), '55512345');
  eq(detector.parseArchiveIdFromHref('https://example.com/?q=1'), null);
});
test('detector.countLibraryIds', function () {
  eq(detector.countLibraryIds('Library ID: 1 ... Library ID: 2'), 2);
  eq(detector.countLibraryIds('nothing'), 0);
});
test('detector.pickCopyText picks longest non-meta block', function () {
  var picked = detector.pickCopyText([
    'Library ID: 123456789',
    'Started running on Nov 28, 2026',
    'Sponsored',
    'Shop Now',
    'Tired of dull skin by 3pm? Our Vitamin-C serum sold out 4 times and this week it is back in stock.',
    'See ad details'
  ]);
  assert(picked.indexOf('Tired of dull skin') === 0);
});
test('detector.copyFromCardText removes metadata lines', function () {
  var text = 'GlowSkin Official\nSponsored\nLibrary ID: 123456789\nStarted running on Nov 28, 2026\nActive\nSee ad details\nTired of dull skin by 3pm? Our Vitamin-C serum sold out 4 times.\nShop Now';
  var picked = detector.copyFromCardText(text);
  assert(picked.indexOf('Tired of dull skin') > -1);
  assert(picked.indexOf('Library ID') === -1);
  assert(picked.indexOf('Started running') === -1);
});
test('detector.decodeFacebookRedirect', function () {
  eq(detector.decodeFacebookRedirect('https://l.facebook.com/l.php?u=https%3A%2F%2Fglowskin.example%2Fserum%3Fx%3D1&h=abc'), 'https://glowskin.example/serum?x=1');
  eq(detector.decodeFacebookRedirect('https://www.facebook.com/ads/library/?id=1'), '');
  eq(detector.decodeFacebookRedirect('https://peakfocus.example/'), 'https://peakfocus.example/');
});
test('detector.hashString stable', function () {
  eq(detector.hashString('abc'), detector.hashString('abc'));
  assert(detector.hashString('abc').indexOf('local-') === 0);
  assert(detector.hashString('abc') !== detector.hashString('abd'));
});

// ---- mini fake DOM for findCardRoot + extractAdFromElement ----
function FakeEl(tag, opts) {
  this.tag = tag;
  this.attrs = (opts && opts.attrs) || {};
  this._text = (opts && opts.text) || '';
  this.children = [];
  this.parentElement = null;
  this.naturalWidth = (opts && opts.naturalWidth) || 0;
  this.src = this.attrs.src || '';
  this.currentSrc = this.attrs.src || '';
  this.href = this.attrs.href || '';
  this.poster = this.attrs.poster || '';
  this.dataset = {};
}
Object.defineProperty(FakeEl.prototype, 'textContent', {
  get: function () { return this._text + this.children.map(function (c) { return c.textContent; }).join(' '); }
});
Object.defineProperty(FakeEl.prototype, 'innerText', {
  get: function () { return this.textContent; }
});
FakeEl.prototype.appendChild = function (child) { child.parentElement = this; this.children.push(child); return child; };
FakeEl.prototype.matches = function (selector) {
  var parts = String(selector).split(',').map(function (s) { return s.trim(); });
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p === '[data-adradar-ui]') { if (this.attrs['data-adradar-ui']) return true; continue; }
    var m = p.match(/^([a-z0-9]*)?\[([a-zA-Z-]+)(?:(\*?=)"?([^"\]]*)"?)?\]$/);
    if (m) {
      var tag = m[1], attr = m[2], op = m[3], val = m[4];
      if (tag && this.tag !== tag) continue;
      var have = this.attrs[attr];
      if (have === undefined) {
        if (attr === 'href') have = this.href;
        else continue;
      }
      if (!op) { if (have) return true; continue; }
      if (op === '=' && have === val) return true;
      if (op === '*=' && String(have).indexOf(val) > -1) return true;
      continue;
    }
    if (p === this.tag) return true;
    if (p === 'strong' && this.tag === 'strong') return true;
  }
  return false;
};
FakeEl.prototype.closest = function (selector) {
  var n = this;
  while (n) { if (n.matches(selector)) return n; n = n.parentElement; }
  return null;
};
FakeEl.prototype.querySelectorAll = function (selector) {
  var out = [];
  (function walk(node) {
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (c.matches(selector)) out.push(c);
      walk(c);
    }
  })(this);
  return out;
};
FakeEl.prototype.querySelector = function (selector) { return this.querySelectorAll(selector)[0] || null; };
FakeEl.prototype.getAttribute = function (name) { return this.attrs[name] === undefined ? null : this.attrs[name]; };

test('detector.findCardRoot climbs to single-library-id ancestor with media', function () {
  var list = new FakeEl('div');
  var card = new FakeEl('div');
  var inner = new FakeEl('div');
  var video = new FakeEl('video', { attrs: { src: 'https://video.xx.fbcdn.net/v/abc.mp4' } });
  var idSpan = new FakeEl('span', { text: 'Library ID: 123456789' });
  inner.appendChild(idSpan);
  card.appendChild(inner);
  card.appendChild(video);
  list.appendChild(card);
  list.appendChild(new FakeEl('div', { text: 'Library ID: 222222222' }));
  var root = detector.findCardRoot(idSpan);
  eq(root, card, 'should return the card, not the list');
});
test('detector.findCardRoot returns last single-id ancestor when no media', function () {
  var list = new FakeEl('div');
  var card = new FakeEl('div');
  var idSpan = new FakeEl('span', { text: 'Library ID: 123456789' });
  card.appendChild(idSpan);
  list.appendChild(card);
  list.appendChild(new FakeEl('div', { text: 'Library ID: 222222222' }));
  eq(detector.findCardRoot(idSpan), card);
});

function buildCardFixture() {
  var card = new FakeEl('div');
  card.appendChild(new FakeEl('span', { text: 'Library ID: 1234567890123' }));
  var video = new FakeEl('video', { attrs: { src: 'https://video.xx.fbcdn.net/v/t42/abc.mp4?efg=1', poster: 'https://scontent.xx.fbcdn.net/v/poster.jpg' } });
  card.appendChild(video);
  var img = new FakeEl('img', { attrs: { src: 'https://scontent.xx.fbcdn.net/v/thumb.jpg' }, naturalWidth: 600 });
  card.appendChild(img);
  var avatar = new FakeEl('img', { attrs: { src: 'https://scontent.xx.fbcdn.net/v/avatar.jpg' }, naturalWidth: 40 });
  card.appendChild(avatar);
  card.appendChild(new FakeEl('div', { attrs: { 'data-ad-preview': 'message' }, text: 'Tired of dull skin by 3pm? Our Vitamin-C serum sold out 4 times — and this week it is back in stock.' }));
  card.appendChild(new FakeEl('div', { attrs: { dir: 'auto' }, text: 'Library ID: 1234567890123' }));
  card.appendChild(new FakeEl('span', { attrs: { dir: 'auto' }, text: 'Started running on Nov 28, 2026' }));
  card.appendChild(new FakeEl('strong', { text: 'GlowSkin Official' }));
  card.appendChild(new FakeEl('a', { attrs: { href: 'https://www.facebook.com/ads/library/?view_all_page_id=111222', 'view_all_page_id': '1' }, text: 'GlowSkin Official' }));
  card.appendChild(new FakeEl('a', { attrs: { href: 'https://l.facebook.com/l.php?u=https%3A%2F%2Fglowskin.example%2Fserum%3Futm%3Dfb&h=xyz' }, text: 'Shop Now' }));
  card.appendChild(new FakeEl('a', { attrs: { href: 'https://www.facebook.com/ads/library/?id=1234567890123' }, text: 'See ad details' }));
  card.appendChild(new FakeEl('span', { text: 'Active' }));
  return card;
}
test('detector.extractAdFromElement full card', function () {
  var card = buildCardFixture();
  var ad = detector.extractAdFromElement(card, { now: new Date('2026-12-20T00:00:00Z'), sourceUrl: 'https://www.facebook.com/ads/library/?view_all_page_id=111222' });
  eq(ad.archiveId, '1234567890123');
  eq(ad.advertiser, 'GlowSkin Official');
  eq(ad.startDateText, 'Nov 28, 2026');
  eq(ad.startDate, '2026-11-28');
  eq(ad.daysRunning, 22);
  eq(ad.status, 'active');
  eq(ad.mediaType, 'video');
  eq(ad.format, 'Video');
  eq(ad.videoUrl, 'https://video.xx.fbcdn.net/v/t42/abc.mp4?efg=1');
  eq(ad.cta, 'Shop Now');
  eq(ad.landingUrl, 'https://glowskin.example/serum?utm=fb');
  assert(ad.copyText.indexOf('Tired of dull skin by 3pm?') === 0, 'copy picked: ' + ad.copyText);
  assert(ad.copyText.indexOf('Library ID') === -1);
  assert(ad.imageUrls.indexOf('https://scontent.xx.fbcdn.net/v/avatar.jpg') === -1, 'avatar excluded');
});
test('detector.extractAdFromElement image-only card', function () {
  var card = new FakeEl('div');
  card.appendChild(new FakeEl('span', { text: 'Library ID: 555666777' }));
  card.appendChild(new FakeEl('img', { attrs: { src: 'https://scontent.xx.fbcdn.net/v/pic1.jpg' }, naturalWidth: 500 }));
  card.appendChild(new FakeEl('img', { attrs: { src: 'https://scontent.xx.fbcdn.net/v/pic2.jpg' }, naturalWidth: 500 }));
  card.appendChild(new FakeEl('span', { text: 'Started running on Oct 3, 2025' }));
  card.appendChild(new FakeEl('span', { text: 'Inactive' }));
  var ad = detector.extractAdFromElement(card, { now: new Date('2026-12-20T00:00:00Z') });
  eq(ad.mediaType, 'carousel');
  eq(ad.format, 'Carousel');
  eq(ad.status, 'inactive');
  eq(ad.daysRunning, 443);
  eq(ad.startDate, '2025-10-03');
});
test('detector.extractAdFromElement falls back to local hash id', function () {
  var card = new FakeEl('div');
  card.appendChild(new FakeEl('div', { text: 'Some ad copy that is long enough to be picked as the copy text for this fixture card.' }));
  var ad = detector.extractAdFromElement(card, { now: new Date('2026-12-20T00:00:00Z') });
  assert(ad.archiveId.indexOf('local-') === 0);
  eq(ad.mediaType, 'unknown');
  eq(ad.startDate, '');
});

// ===================================================================== ai ====
test('ai.normalizeProvider', function () {
  eq(ai.normalizeProvider('claude'), 'anthropic');
  eq(ai.normalizeProvider('Anthropic'), 'anthropic');
  eq(ai.normalizeProvider('google'), 'gemini');
  eq(ai.normalizeProvider('OpenAI'), 'openai');
  eq(ai.normalizeProvider(''), 'openai');
});
test('ai.buildRequest openai', function () {
  var r = ai.buildRequest({ provider: 'openai', apiKey: 'sk-test', system: 'SYS', user: 'USER' });
  eq(r.url, 'https://api.openai.com/v1/chat/completions');
  eq(r.headers.authorization, 'Bearer sk-test');
  eq(r.body.model, 'gpt-4o-mini');
  eq(r.body.messages[0].role, 'system');
  eq(r.body.messages[0].content, 'SYS');
  eq(r.body.messages[1].content, 'USER');
});
test('ai.buildRequest anthropic', function () {
  var r = ai.buildRequest({ provider: 'claude', apiKey: 'ak', model: 'claude-x', system: 'SYS', user: 'USER' });
  eq(r.url, 'https://api.anthropic.com/v1/messages');
  eq(r.headers['x-api-key'], 'ak');
  eq(r.headers['anthropic-version'], '2023-06-01');
  eq(r.headers['anthropic-dangerous-direct-browser-access'], 'true');
  eq(r.body.system, 'SYS');
  eq(r.body.model, 'claude-x');
  eq(r.body.messages[0].content, 'USER');
});
test('ai.buildRequest gemini', function () {
  var r = ai.buildRequest({ provider: 'gemini', apiKey: 'gk', model: 'gemini-2.0-flash', system: 'SYS', user: 'USER' });
  assert(r.url.indexOf('models/gemini-2.0-flash:generateContent') > -1);
  eq(r.headers['x-goog-api-key'], 'gk');
  eq(r.body.systemInstruction.parts[0].text, 'SYS');
  eq(r.body.contents[0].parts[0].text, 'USER');
  eq(r.body.generationConfig.responseMimeType, 'application/json');
});
test('ai.extractText openai', function () {
  eq(ai.extractText('openai', { choices: [{ message: { content: ' hi ' } }] }), 'hi');
});
test('ai.extractText anthropic', function () {
  eq(ai.extractText('anthropic', { content: [{ type: 'text', text: 'a' }, { type: 'tool_use' }, { type: 'text', text: 'b' }] }), 'a\nb');
});
test('ai.extractText gemini', function () {
  eq(ai.extractText('gemini', { candidates: [{ content: { parts: [{ text: 'x' }, { text: 'y' }] } }] }), 'x\ny');
  eq(ai.extractText('openai', {}), '');
});
test('ai.extractError', function () {
  eq(ai.extractError({ error: { message: 'bad key' } }, 401), 'bad key');
  eq(ai.extractError({ message: 'oops' }, 500), 'oops');
  eq(ai.extractError(null, 429), 'Request failed (HTTP 429)');
});

// ================================================================ license ====
test('license.buildVerifyRequest', function () {
  var r = license.buildVerifyRequest('KEY-123', 'adradar-pro');
  eq(r.method, 'POST');
  eq(r.url, 'https://api.gumroad.com/v2/licenses/verify');
  assert(r.body.indexOf('product_permalink=adradar-pro') > -1);
  assert(r.body.indexOf('license_key=KEY-123') > -1);
  assert(r.body.indexOf('increment_uses_count=false') > -1);
});
test('license.interpretVerifyResponse valid', function () {
  var r = license.interpretVerifyResponse({ success: true, purchase: { email: 'a@b.com', refunded: false } });
  assert(r.valid); eq(r.email, 'a@b.com'); eq(r.error, null);
});
test('license.interpretVerifyResponse refunded', function () {
  var r = license.interpretVerifyResponse({ success: true, purchase: { email: 'a@b.com', refunded: true } });
  assert(!r.valid); assert(r.error.indexOf('refunded') > -1);
});
test('license.interpretVerifyResponse chargeback', function () {
  assert(!license.interpretVerifyResponse({ success: true, purchase: { chargebacked: true } }).valid);
});
test('license.interpretVerifyResponse not found', function () {
  var r = license.interpretVerifyResponse({ success: false, message: 'That license does not exist for the provided product.' });
  assert(!r.valid); eq(r.error, 'That license does not exist for the provided product.');
});
test('license.isCacheFresh', function () {
  var now = new Date('2026-12-20T00:00:00Z');
  assert(license.isCacheFresh({ key: 'k', checkedAt: '2026-12-18T00:00:00Z' }, now));
  assert(!license.isCacheFresh({ key: 'k', checkedAt: '2026-12-01T00:00:00Z' }, now));
  assert(!license.isCacheFresh({ key: '', checkedAt: '2026-12-19T00:00:00Z' }, now));
  assert(!license.isCacheFresh(null, now));
});

// ============================================================ cloud (Creative Archive) ====
test('cloud.normalizeConfig defaults + https guard', function () {
  var c = cloud.normalizeConfig(null);
  eq(c.baseUrl, 'https://creative-archive.my99lover.workers.dev');
  eq(c.boardToken, '');
  assert(!cloud.isConnected(c));
  var c2 = cloud.normalizeConfig({ baseUrl: 'http://evil.example', boardToken: '  ca_abc123  ', licenseKey: ' LIC-1 ' });
  eq(c2.baseUrl, 'https://creative-archive.my99lover.workers.dev');
  eq(c2.boardToken, 'ca_abc123'); eq(c2.licenseKey, 'LIC-1');
  assert(cloud.isConnected(c2));
  eq(cloud.normalizeConfig({ baseUrl: 'https://creative-archive.my99lover.workers.dev///' }).baseUrl, 'https://creative-archive.my99lover.workers.dev');
});
test('cloud.mapAdToItem maps AdRadar ad to canonical Meta item', function () {
  var ad = {
    archiveId: '123456', advertiser: 'GlowSkin Official', copyText: 'First line hook.\nSecond line promo',
    startDate: '2026-11-01', daysRunning: 49, tier: 'top', mediaType: 'video', cta: 'Shop Now', status: 'active',
    landingUrl: 'https://glowskin.example', sourceUrl: 'https://www.facebook.com/ads/library/?id=123456',
    imageUrls: ['https://cdn.example/a.jpg']
  };
  var it = cloud.mapAdToItem(ad);
  eq(it.platform, 'meta'); eq(it.externalId, '123456');
  assert(it.title.indexOf('GlowSkin Official') === 0);
  eq(it.advertiser, 'GlowSkin Official'); eq(it.body, ad.copyText);
  eq(it.hook, 'First line hook.');
  eq(it.url, ad.sourceUrl);
  eq(it.thumbnailUrl, 'https://cdn.example/a.jpg');
  eq(it.daysRunning, 49);
  assert(it.tags.indexOf('video') !== -1); assert(it.tags.indexOf('30d-winner') !== -1); assert(it.tags.indexOf('cta-shop-now') !== -1);
  eq(it.metrics.mediaType, 'video'); eq(it.metrics.cta, 'Shop Now'); eq(it.metrics.daysRunning, 49); eq(it.metrics.startDate, '2026-11-01');
});
test('cloud.mapAdToItem handles image tier, non-http thumb, missing id', function () {
  var it = cloud.mapAdToItem({ archiveId: '9', advertiser: 'A', copyText: 'x', daysRunning: 20, tier: 'winner', mediaType: 'image', imageUrls: ['javascript:alert(1)'], badge: 'x' });
  eq(it.thumbnailUrl, ''); assert(it.tags.indexOf('14d-winner') !== -1); assert(it.tags.indexOf('image') !== -1);
  var it2 = cloud.mapAdToItem({ advertiser: 'NoId' });
  eq(it2.externalId, '');
  eq(cloud.mapAdsToItems([{ archiveId: '1' }, { advertiser: 'skip' }, null]).length, 1);
  eq(cloud.chunkItems([1,2,3,4,5], 2).length, 3);
  eq(cloud.chunkItems([1,2,3,4,5], 2)[2].length, 1);
  eq(cloud.chunkItems([], 50).length, 0);
});
test('cloud.buildSaveRequest adds board token + optional license header', function () {
  var cfg = { boardToken: 'ca_tok', licenseKey: 'LIC-9' };
  var req = cloud.buildSaveRequest(cfg, [{ platform: 'meta', externalId: '1' }]);
  eq(req.method, 'POST'); eq(req.url, 'https://creative-archive.my99lover.workers.dev/api/archive/items');
  eq(req.headers['x-board-token'], 'ca_tok'); eq(req.headers['x-license-key'], 'LIC-9');
  eq(req.headers['content-type'], 'application/json');
  var body = JSON.parse(req.body);
  eq(body.item.platform, 'meta'); eq(body.item.externalId, '1');
  var req2 = cloud.buildSaveRequest({ boardToken: 'ca_tok' }, [{ id: 1 }, { id: 2 }]);
  assert(!req2.headers['x-license-key']);
  eq(JSON.parse(req2.body).items.length, 2);
});
test('cloud.buildCreateBoardRequest', function () {
  var req = cloud.buildCreateBoardRequest({ licenseKey: 'K' }, 'My Board', 'client_1');
  eq(req.method, 'POST'); eq(req.url, 'https://creative-archive.my99lover.workers.dev/api/boards');
  var b = JSON.parse(req.body);
  eq(b.name, 'My Board'); eq(b.clientId, 'client_1'); eq(b.licenseKey, 'K');
});
test('cloud.interpretSaveResponse ok / FREE_ITEM_LIMIT / invalid token', function () {
  var ok = cloud.interpretSaveResponse(200, { ok: true, saved: [{ id: 'bi_1' }], board: { slug: 'abc', shareUrl: 'https://x/board/abc' } });
  assert(ok.ok); eq(ok.savedCount, 1); eq(ok.shareUrl, 'https://x/board/abc');
  var lim = cloud.interpretSaveResponse(402, { ok: false, code: 'FREE_ITEM_LIMIT', error: 'full', upgradeUrl: 'https://g' });
  assert(!lim.ok); eq(lim.code, 'FREE_ITEM_LIMIT'); eq(lim.upgradeUrl, 'https://g');
  var bad = cloud.interpretSaveResponse(401, { ok: false, code: 'INVALID_TOKEN', error: 'bad token' });
  assert(!bad.ok); eq(bad.error, 'bad token');
  var net = cloud.interpretSaveResponse(0, { ok: false, error: 'Network error: x' });
  assert(!net.ok); eq(net.error, 'Network error: x');
});
test('cloud.buildBoardStatusRequest requires slug', function () {
  eq(cloud.buildBoardStatusRequest({ boardToken: 't' }), null);
  var req = cloud.buildBoardStatusRequest({ boardSlug: 'abc123' });
  eq(req.method, 'GET'); eq(req.url, 'https://creative-archive.my99lover.workers.dev/api/boards/abc123');
});
test('cloud.makeClientId format', function () {
  var id = cloud.makeClientId();
  assert(id.indexOf('client_') === 0);
  assert(id.length > 20);
});

// ============================================================ landing page ==
function readWebPublic(name) {
  var fs = require('fs');
  var path = require('path');
  var candidates = [
    path.join(__dirname, '..', 'web', 'public', name),
    path.join(__dirname, '..', '..', 'web', 'public', name)
  ];
  for (var i = 0; i < candidates.length; i++) {
    if (fs.existsSync(candidates[i])) return fs.readFileSync(candidates[i], 'utf8');
  }
  throw new Error('web/public/' + name + ' not found');
}
test('web landing: conversion banner + CTAs', function () {
  var html = readWebPublic('index.html');
  var app = readWebPublic('app.js');
  assert(html.indexOf('id="topPromoBanner"') > -1);
  assert(html.indexOf('30-day money-back guarantee') > -1);
  assert(html.indexOf('No API/server markup') > -1);
  assert(html.indexOf('https://lovelife465.gumroad.com/l/adradar-pro') > -1);
  assert(html.indexOf('https://lovelife465.gumroad.com/l/creative-archive-cloud') > -1);
  assert(html.indexOf('https://microsoftedge.microsoft.com/addons/detail/lobkomcjjhbhjjinpobodhjaaecbnncd') > -1);
  assert(html.indexOf('https://creative-archive.my99lover.workers.dev/') > -1);
  assert(html.indexOf('https://tuberadar.my99lover.workers.dev/') > -1);
  assert(html.indexOf('data-dismiss-promo') > -1);
  assert(app.indexOf('Unified Cloud') > -1);
  assert(app.indexOf('no API markup') > -1);
  assert(app.indexOf('creative-archive-cloud') > -1);
});
test('web landing: 1-click live demo + 10s reel', function () {
  var html = readWebPublic('index.html');
  var app = readWebPublic('app.js');
  assert(html.indexOf('id="liveDemoBtn"') > -1);
  assert(html.indexOf('id="demoStage"') > -1);
  assert(html.indexOf('id="demoReel"') > -1);
  assert(html.indexOf('/img/demo-10s.webp') > -1);
  assert(html.indexOf('data-step="4"') > -1);
  assert(app.indexOf('function runLiveDemo()') > -1);
  assert(app.indexOf('DEMO_RESULT') > -1);
  assert(app.indexOf('LIVE DEMO — sample output') > -1);
});

// ================================================================= summary ==
var total = passed + failed.length;
console.log('AdRadar tests: ' + passed + '/' + total + ' passed');
if (failed.length) {
  for (var i = 0; i < failed.length; i++) {
    console.error('FAIL: ' + failed[i].name + '\n' + failed[i].error + '\n');
  }
  process.exit(1);
}
process.exit(0);
