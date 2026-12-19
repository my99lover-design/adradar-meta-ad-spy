/* AdRadar — lib/csv.js
 * Swipe-file export helpers: CSV (RFC 4180), JSON, and the flat row shape.
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});

  var COLUMNS = [
    'archiveId',
    'advertiser',
    'status',
    'startDate',
    'daysRunning',
    'winnerTier',
    'mediaType',
    'format',
    'cta',
    'landingUrl',
    'copyText',
    'mediaUrls',
    'savedAt',
    'sourceUrl'
  ];

  function str(v) {
    return v === null || v === undefined ? '' : String(v);
  }

  function normalizeRow(ad) {
    var a = ad || {};
    var media = a.mediaUrls;
    if (Array.isArray(media)) media = media.join(' | ');
    return {
      archiveId: str(a.archiveId),
      advertiser: str(a.advertiser),
      status: str(a.status || ''),
      startDate: str(a.startDate || ''),
      daysRunning: a.daysRunning === null || a.daysRunning === undefined ? '' : str(a.daysRunning),
      winnerTier: str(a.tier || a.winnerTier || ''),
      mediaType: str(a.mediaType || ''),
      format: str(a.format || ''),
      cta: str(a.cta || ''),
      landingUrl: str(a.landingUrl || ''),
      copyText: str(a.copyText || ''),
      mediaUrls: str(media),
      savedAt: str(a.savedAt || ''),
      sourceUrl: str(a.sourceUrl || '')
    };
  }

  // Spreadsheet formula injection guard: a cell that starts with = + - @ is
  // prefixed with a single quote so Excel/Sheets shows it as text.
  function sanitizeFormula(value) {
    var s = str(value);
    if (/^[=+\-@\t\r]/.test(s)) return "'" + s;
    return s;
  }

  function escapeCell(value) {
    var s = sanitizeFormula(value);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function toCSV(ads) {
    var list = Array.isArray(ads) ? ads : [];
    var lines = [COLUMNS.map(escapeCell).join(',')];
    for (var i = 0; i < list.length; i++) {
      var row = normalizeRow(list[i]);
      var cells = COLUMNS.map(function (col) { return escapeCell(row[col]); });
      lines.push(cells.join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

  function toJSON(ads, meta) {
    var list = Array.isArray(ads) ? ads : [];
    var payload = {
      app: 'AdRadar',
      schema: 'adradar.swipe.v1',
      exportedAt: (meta && meta.exportedAt) || new Date().toISOString(),
      count: list.length,
      ads: list
    };
    if (meta && meta.provider) payload.aiProvider = meta.provider;
    return JSON.stringify(payload, null, 2);
  }

  function parseSwipeJSON(text) {
    try {
      var data = JSON.parse(String(text));
      if (data && Array.isArray(data.ads)) return data.ads;
      if (Array.isArray(data)) return data;
    } catch (e) { /* fallthrough */ }
    return null;
  }

  AdRadar.csv = {
    COLUMNS: COLUMNS,
    normalizeRow: normalizeRow,
    sanitizeFormula: sanitizeFormula,
    escapeCell: escapeCell,
    toCSV: toCSV,
    toJSON: toJSON,
    parseSwipeJSON: parseSwipeJSON
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
