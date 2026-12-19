/* AdRadar — lib/detector.js
 * Robust detection of Meta Ad Library ad cards and extraction of ad fields.
 * Meta obfuscates its class names, so detection relies on stable signals:
 *   1) the "Library ID: <digits>" text every ad card carries,
 *   2) "See ad details" anchors whose href contains ?id=<digits>,
 *   3) climbing to the smallest ancestor that holds a media preview,
 *   4) text heuristics for copy / CTA / start date.
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});
  var dates = AdRadar.dates;

  var LIBRARY_ID_RE = /Library\s*ID\s*:?\s*(\d{5,})/i;
  var HREF_ID_RE = /[?&](?:id|ad_id)=(\d{5,})/;
  var MEDIA_HOST_RE = /(?:scontent|fbcdn|cdninstagram|instagram\.fbsbx)/i;
  var META_LINE_RE = /^(?:Library ID\b|Started running on\b|게재\s*시작|Active\b|Inactive\b|Sponsored\b|See ad details\b|See summary details\b|Ad details\b|Open Drop-down|Report ad\b)/i;

  function parseArchiveIdFromText(text) {
    var m = String(text || '').match(LIBRARY_ID_RE);
    return m ? m[1] : null;
  }

  function parseArchiveIdFromHref(href) {
    var m = String(href || '').match(HREF_ID_RE);
    return m ? m[1] : null;
  }

  function countLibraryIds(text) {
    var m = String(text || '').match(/Library\s*ID/gi);
    return m ? m.length : 0;
  }

  function hashString(value) {
    var s = String(value || '');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return 'local-' + h.toString(36);
  }

  function hasMedia(node) {
    if (!node || typeof node.querySelector !== 'function') return false;
    if (node.querySelector('video')) return true;
    var imgs = node.querySelectorAll ? node.querySelectorAll('img') : [];
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var src = img.currentSrc || img.src || '';
      if (!MEDIA_HOST_RE.test(src)) continue;
      var w = img.naturalWidth || img.width || 0;
      if (w === 0 || w >= 100) return true;
    }
    return false;
  }

  /**
   * Climb from the element holding "Library ID" to the smallest ancestor that
   * still contains exactly one Library ID and includes a media preview.
   * Works on real DOM and on the small fake tree used in tests.
   */
  function findCardRoot(startEl, options) {
    var opts = options || {};
    var maxSteps = opts.maxSteps || 28;
    var node = startEl;
    var lastSingle = null;
    var steps = 0;
    while (node && steps < maxSteps) {
      var text = node.textContent || '';
      var count = countLibraryIds(text);
      if (count > 1) break; // climbed past the card into the list container
      if (count === 1) {
        lastSingle = node;
        if (hasMedia(node)) return node;
      }
      node = node.parentElement;
      steps++;
    }
    return lastSingle;
  }

  function isMetaLine(line) {
    var s = String(line || '').trim();
    if (!s) return true;
    if (META_LINE_RE.test(s)) return true;
    if (/^\d+\s*(?:days?|d)\b/i.test(s)) return true;
    return false;
  }

  function isCopyCandidate(text) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length < 25) return false;
    if (isMetaLine(s)) return false;
    if (/Library\s*ID\s*:?\s*\d+/i.test(s)) return false;
    if (/^https?:\/\/\S+$/i.test(s)) return false;
    return true;
  }

  /**
   * Pick the ad's primary copy from candidate text blocks.
   * Pure function — candidates is an array of strings.
   */
  function pickCopyText(candidates) {
    var best = '';
    var list = Array.isArray(candidates) ? candidates : [];
    for (var i = 0; i < list.length; i++) {
      var s = String(list[i] || '').replace(/\s+/g, ' ').trim();
      if (!isCopyCandidate(s)) continue;
      if (s.length > best.length) best = s;
    }
    return best.slice(0, 4000);
  }

  function copyFromCardText(text) {
    var lines = String(text || '').split(/\n+/);
    var kept = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].replace(/\s+/g, ' ').trim();
      if (!line) continue;
      if (isMetaLine(line)) continue;
      if (/^Library\s*ID/i.test(line)) continue;
      if (dates && dates.extractStartDateString(line)) continue;
      if (line.length < 2) continue;
      kept.push(line);
    }
    return pickCopyText([kept.join(' ')]);
  }

  function decodeFacebookRedirect(href) {
    var s = String(href || '');
    if (!s) return '';
    try {
      var u = new URL(s, 'https://www.facebook.com');
      if (/l\.facebook\.com$/i.test(u.hostname) || /\/l\.php$/i.test(u.pathname)) {
        var target = u.searchParams.get('u');
        if (target) return decodeURIComponent(target);
      }
      if (/facebook\.com$/i.test(u.hostname.replace(/^www\./, ''))) return '';
      return u.href;
    } catch (e) {
      return '';
    }
  }

  function normalizeText(value, max) {
    var s = String(value || '').replace(/\s+/g, ' ').trim();
    if (max && s.length > max) s = s.slice(0, max);
    return s;
  }

  function textOf(el) {
    if (!el) return '';
    return normalizeText(el.innerText !== undefined ? el.innerText : el.textContent);
  }

  function collectAdvertiser(card, ctx) {
    var candidates = [];
    if (card && card.querySelectorAll) {
      try {
        var links = card.querySelectorAll('a[href*="view_all_page_id"], a[href*="/ads/library/?view_all_page_id"]');
        for (var i = 0; i < links.length; i++) candidates.push(textOf(links[i]));
      } catch (e) { /* ignore */ }
      try {
        var heads = card.querySelectorAll('strong, h3, [role="heading"]');
        for (var j = 0; j < heads.length; j++) candidates.push(textOf(heads[j]));
      } catch (e2) { /* ignore */ }
    }
    for (var k = 0; k < candidates.length; k++) {
      var c = candidates[k];
      if (c && c.length >= 2 && c.length <= 80 && !isMetaLine(c) && !/^\d+$/.test(c)) return c;
    }
    if (ctx && ctx.advertiser) return normalizeText(ctx.advertiser, 80);
    return '';
  }

  function collectMedia(card) {
    var videos = [];
    var images = [];
    if (card && card.querySelectorAll) {
      var vids = card.querySelectorAll('video');
      for (var i = 0; i < vids.length; i++) {
        var v = vids[i];
        var src = v.currentSrc || v.src || '';
        if (!src && v.querySelector) {
          var source = v.querySelector('source');
          if (source) src = source.src || '';
        }
        if (src && /^https?:/i.test(src)) {
          if (videos.indexOf(src) === -1) videos.push(src);
        }
        var poster = v.poster || '';
        if (poster && /^https?:/i.test(poster) && images.indexOf(poster) === -1) images.push(poster);
      }
      var imgs = card.querySelectorAll('img');
      for (var j = 0; j < imgs.length && images.length < 15; j++) {
        var img = imgs[j];
        var isrc = img.currentSrc || img.src || '';
        if (!isrc || !/^https?:/i.test(isrc)) continue;
        if (!MEDIA_HOST_RE.test(isrc)) continue;
        var w = img.naturalWidth || img.width || 0;
        if (w > 0 && w < 100) continue;
        if (images.indexOf(isrc) === -1) images.push(isrc);
      }
    }
    return { videos: videos, images: images };
  }

  function collectLanding(card) {
    var result = { landingUrl: '', cta: '' };
    if (!card || !card.querySelectorAll) return result;
    var anchors = card.querySelectorAll('a[href]');
    var redirect = '';
    var external = '';
    var redirectCta = '';
    var externalCta = '';
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var href = a.href || '';
      if (!href) continue;
      var decoded = decodeFacebookRedirect(href);
      var label = textOf(a);
      if (/l\.facebook\.com\/l\.php/i.test(href) && decoded && !redirect) {
        redirect = decoded; redirectCta = label;
      }
      if (decoded && !external && href.indexOf('facebook.com') === -1) {
        external = decoded; externalCta = label;
      }
    }
    result.landingUrl = redirect || external || '';
    var cta = redirectCta || externalCta || '';
    if (cta.length > 40) cta = '';
    result.cta = cta;
    return result;
  }

  function collectAdvertiserFromPage(doc) {
    if (!doc || !doc.querySelector) return { advertiser: '', pageId: '' };
    var out = { advertiser: '', pageId: '' };
    try {
      var links = doc.querySelectorAll('a[href*="view_all_page_id="]');
      for (var i = 0; i < links.length; i++) {
        var m = String(links[i].href || '').match(/view_all_page_id=(\d+)/);
        var t = textOf(links[i]);
        if (m && t && t.length >= 2 && t.length <= 80) {
          out.pageId = m[1]; out.advertiser = t; break;
        }
        if (m && !out.pageId) out.pageId = m[1];
      }
    } catch (e) { /* ignore */ }
    if (!out.advertiser) {
      try {
        var h1 = doc.querySelector('h1');
        var h1t = textOf(h1);
        if (h1t && h1t.length <= 80) out.advertiser = h1t;
      } catch (e2) { /* ignore */ }
    }
    return out;
  }

  /**
   * Extract a normalized ad record from a card element (real DOM).
   */
  function extractAdFromElement(card, ctx) {
    var context = ctx || {};
    var now = context.now instanceof Date ? context.now : new Date();
    var text = '';
    try { text = card.innerText || card.textContent || ''; } catch (e) { text = card.textContent || ''; }

    var archiveId = parseArchiveIdFromText(text);
    if (!archiveId && card.querySelectorAll) {
      var links = card.querySelectorAll('a[href*="id="]');
      for (var i = 0; i < links.length && !archiveId; i++) archiveId = parseArchiveIdFromHref(links[i].href || '');
    }
    if (!archiveId && typeof card.getAttribute === 'function') {
      archiveId = parseArchiveIdFromHref(card.getAttribute('data-adradar-href') || '');
    }
    if (!archiveId) archiveId = hashString(text.slice(0, 600));

    var startText = dates ? dates.extractStartDateString(text) : null;
    var parsedDate = startText ? dates.parseStartDate(startText, now) : { ok: false, iso: null };
    var status = /\bInactive\b/i.test(text) ? 'inactive' : (/\bActive\b/.test(text) ? 'active' : 'unknown');

    var copyCandidates = [];
    if (card.querySelectorAll) {
      try {
        var blocks = card.querySelectorAll('[data-ad-preview="message"], div[dir="auto"], span[dir="auto"]');
        for (var b = 0; b < blocks.length; b++) {
          var el = blocks[b];
          if (el.closest && el.closest('[data-adradar-ui]')) continue;
          copyCandidates.push(textOf(el));
        }
      } catch (e3) { /* ignore */ }
    }
    var copyText = pickCopyText(copyCandidates) || copyFromCardText(text);

    var media = collectMedia(card);
    var landing = collectLanding(card);
    var advertiser = collectAdvertiser(card, context);

    var mediaType = media.videos.length ? 'video' : (media.images.length > 1 ? 'carousel' : (media.images.length === 1 ? 'image' : 'unknown'));
    var format = mediaType === 'video' ? 'Video' : (mediaType === 'carousel' ? 'Carousel' : (mediaType === 'image' ? 'Single image' : 'Unknown'));

    var daysRunning = parsedDate && parsedDate.ok ? dates.daysBetween(parsedDate.date, now) : null;
    if (daysRunning !== null && daysRunning < 0) daysRunning = 0;

    return {
      archiveId: String(archiveId),
      advertiser: advertiser,
      pageId: context.pageId || '',
      status: status,
      startDateText: startText || '',
      startDate: parsedDate && parsedDate.ok ? parsedDate.iso : '',
      daysRunning: daysRunning,
      mediaType: mediaType,
      format: format,
      cta: landing.cta,
      landingUrl: landing.landingUrl,
      copyText: copyText,
      mediaUrls: media.videos.length ? media.videos : media.images,
      videoUrl: media.videos[0] || '',
      imageUrls: media.images,
      savedAt: null,
      sourceUrl: context.sourceUrl || ''
    };
  }

  AdRadar.detector = {
    LIBRARY_ID_RE: LIBRARY_ID_RE,
    HREF_ID_RE: HREF_ID_RE,
    parseArchiveIdFromText: parseArchiveIdFromText,
    parseArchiveIdFromHref: parseArchiveIdFromHref,
    countLibraryIds: countLibraryIds,
    hashString: hashString,
    hasMedia: hasMedia,
    findCardRoot: findCardRoot,
    isCopyCandidate: isCopyCandidate,
    pickCopyText: pickCopyText,
    copyFromCardText: copyFromCardText,
    decodeFacebookRedirect: decodeFacebookRedirect,
    collectAdvertiserFromPage: collectAdvertiserFromPage,
    extractAdFromElement: extractAdFromElement
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
