/* AdRadar — lib/dates.js
 * Parsing of Meta Ad Library "Started running on ..." text into a real date.
 * Classic script (no imports). Attaches to globalThis.AdRadar.dates.
 * Also loadable from Node tests with require().
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});

  var MONTHS = {
    jan: 1, january: 1, janv: 1, ene: 1, januar: 1, 1: 1,
    feb: 2, february: 2, fevr: 2, févr: 2, febrero: 2, februar: 2, 2: 2,
    mar: 3, march: 3, mars: 3, marzo: 3, märz: 3, maerz: 3, 3: 3,
    apr: 4, april: 4, avr: 4, abril: 4, 4: 4,
    may: 5, mai: 5, mayo: 5, mayo_: 5, 5: 5,
    jun: 6, june: 6, juin: 6, junio: 6, juni: 6, 6: 6,
    jul: 7, july: 7, juil: 7, julio: 7, juli: 7, 7: 7,
    aug: 8, august: 8, août: 8, aout: 8, agosto: 8, 8: 8,
    sep: 9, sept: 9, september: 9, septembre: 9, septiembre: 9, 9: 9,
    oct: 10, october: 10, octobre: 10, octubre: 10, oktober: 10, okt: 10, 10: 10,
    nov: 11, november: 11, novembre: 11, noviembre: 11, 11: 11,
    dec: 12, december: 12, décembre: 12, decembre: 12, diciembre: 12, dezember: 12, dez: 12, 12: 12
  };

  var KO_MONTHS = {
    '1월': 1, '2월': 2, '3월': 3, '4월': 4, '5월': 5, '6월': 6,
    '7월': 7, '8월': 8, '9월': 9, '10월': 10, '11월': 11, '12월': 12
  };

  // Text patterns that directly precede the date in Meta Ad Library cards.
  // Order matters: the most specific label goes first.
  var DATE_LABEL_PATTERNS = [
    /Started running on\s+([^\n\r·•|]+)/i,
    /(\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일)에?\s*게재\s*시작/,
    /게재\s*시작일?\s*:?\s*([^\n\r|]+)/,
    /Empezó a publicarse el\s+([^\n\r·•|]+)/i,
    /A commencé à diffuser le\s+([^\n\r·•|]+)/i,
    /Anzeige läuft seit\s+([^\n\r·•|]+)/i,
    /配信開始日\s*:?\s*([^\n\r|]+)/,
    /Diffusion depuis le\s+([^\n\r·•|]+)/i
  ];

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function formatDate(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return null;
    return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate());
  }

  function makeUtcDate(year, month, day) {
    var d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() !== year ||
      d.getUTCMonth() !== month - 1 ||
      d.getUTCDate() !== day
    ) {
      return null; // e.g. Feb 31
    }
    return d;
  }

  function cleanToken(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/^[\s:·•|]+/, '')
      .replace(/[\s.。]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Find the raw date phrase that follows a known "started running" label.
   * Returns the trimmed phrase or null.
   */
  // Match the date-shaped part inside a captured phrase so that adjacent
  // card text (tabs, status, page name) never sticks to the date.
  var DATE_SHAPE_RE = /(?:\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}[-./]\s*\d{1,2}[-./]\s*\d{1,2}|[A-Za-zÀ-ÿ]{3,12}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}(?:st|nd|rd|th)?\s+(?:de\s+|del\s+)?[A-Za-zÀ-ÿ]{3,12}\.?,?\s+(?:de\s+|del\s+)?\d{4})/;

  function trimToDate(value) {
    var m = String(value || '').match(DATE_SHAPE_RE);
    return m ? cleanToken(m[0]) : cleanToken(value);
  }

  function extractStartDateString(text) {
    var src = String(text || '');
    for (var i = 0; i < DATE_LABEL_PATTERNS.length; i++) {
      var m = src.match(DATE_LABEL_PATTERNS[i]);
      if (m && m[1]) {
        var value = trimToDate(m[1]);
        // Cut off a date that runs into an adjacent metadata token.
        value = value.replace(/\s+(?:Active|Inactive|Library ID|Sponsored|See ad details)\b.*$/i, '').trim();
        if (value) return value;
      }
    }
    return null;
  }

  function normalizeMonth(token) {
    var t = String(token || '').toLowerCase().replace(/\./g, '');
    return MONTHS[t] || null;
  }

  /**
   * Parse a date phrase to a UTC Date.
   * Returns { ok, date, iso, reason }.
   * referenceDate: "now" used only when the text has no year.
   */
  function parseStartDate(input, referenceDate) {
    var raw = cleanToken(input);
    var ref = referenceDate instanceof Date ? referenceDate : new Date();
    if (!raw) return { ok: false, date: null, iso: null, reason: 'empty' };

    // Strip prefixes carried over from the label.
    raw = raw
      .replace(/^(?:Started running on|게재\s*시작일?\s*:?|Empezó a publicarse el|A commencé à diffuser le|Anzeige läuft seit|配信開始日\s*:?|Diffusion depuis le)\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    var m, year, month, day;

    // 2025년 10월 3일 / 2025년 10월 3일에 게재 시작
    m = raw.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/) || raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
    if (m) {
      year = +m[1]; month = +m[2]; day = +m[3];
      return buildResult(year, month, day);
    }

    // 2025-10-03 / 2025. 10. 3. / 2025/10/03
    m = raw.match(/(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})/);
    if (m) {
      year = +m[1]; month = +m[2]; day = +m[3];
      return buildResult(year, month, day);
    }

    // Oct 3, 2025 | October 3 2025 | Oct. 3, 2025
    m = raw.match(/\b([A-Za-zÀ-ÿ]{3,12})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
    if (m) {
      month = normalizeMonth(m[1]);
      if (month) { day = +m[2]; year = +m[3]; return buildResult(year, month, day); }
    }

    // 3 Oct 2025 | 3 de octubre de 2025 | 3 octobre 2025
    m = raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:de\s+|del\s+)?([A-Za-zÀ-ÿ]{3,12})\.?,?\s+(?:de\s+|del\s+)?(\d{4})\b/);
    if (m) {
      month = normalizeMonth(m[2]);
      if (month) { day = +m[1]; year = +m[3]; return buildResult(year, month, day); }
    }

    // Month D without a year ("Started running on Oct 3") — choose the most recent
    // past occurrence relative to referenceDate.
    m = raw.match(/\b([A-Za-zÀ-ÿ]{3,12})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!,?\s*\d{4})/);
    if (m) {
      month = normalizeMonth(m[1]);
      if (month) {
        day = +m[2];
        var refYear = ref.getUTCFullYear();
        var candidate = makeUtcDate(refYear, month, day);
        if (candidate && candidate.getTime() > ref.getTime() + 86400000) {
          candidate = makeUtcDate(refYear - 1, month, day);
        }
        if (!candidate) return { ok: false, date: null, iso: null, reason: 'invalid-day' };
        return { ok: true, date: candidate, iso: formatDate(candidate), reason: null };
      }
    }

    // MM/DD/YYYY (US style shown by Meta in some locales)
    m = raw.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
    if (m) {
      month = +m[1]; day = +m[2]; year = +m[3];
      if (month >= 1 && month <= 12) return buildResult(year, month, day);
    }

    return { ok: false, date: null, iso: null, reason: 'unrecognized' };
  }

  function buildResult(year, month, day) {
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return { ok: false, date: null, iso: null, reason: 'out-of-range' };
    }
    var d = makeUtcDate(year, month, day);
    if (!d) return { ok: false, date: null, iso: null, reason: 'invalid-day' };
    return { ok: true, date: d, iso: formatDate(d), reason: null };
  }

  /**
   * Whole days between two dates (UTC midnight based). Negative when "to" is earlier.
   */
  function daysBetween(fromDate, toDate) {
    var a = fromDate instanceof Date ? fromDate : new Date(fromDate);
    var b = toDate instanceof Date ? toDate : new Date(toDate);
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return null;
    var au = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
    var bu = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
    return Math.floor((bu - au) / 86400000);
  }

  AdRadar.dates = {
    MONTHS: MONTHS,
    KO_MONTHS: KO_MONTHS,
    DATE_LABEL_PATTERNS: DATE_LABEL_PATTERNS,
    extractStartDateString: extractStartDateString,
    parseStartDate: parseStartDate,
    daysBetween: daysBetween,
    formatDate: formatDate,
    makeUtcDate: makeUtcDate
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
