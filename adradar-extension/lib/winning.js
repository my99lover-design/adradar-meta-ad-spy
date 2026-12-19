/* AdRadar — lib/winning.js
 * Winner classification from an ad's start date.
 *   👑 Top Winner : running 30+ days
 *   🔥 Winner     : running 14+ days
 *   (new/active)  : under 14 days — no winner badge
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});
  var dates = AdRadar.dates || (typeof require === 'function' ? require('./dates.js') && root.AdRadar.dates : null);

  var THRESHOLDS = { winner: 14, top: 30 };

  function classify(info, now) {
    var startInput = info && info.startDate;
    var ref = now instanceof Date ? now : (now ? new Date(now) : new Date());
    var parsed = null;
    if (startInput instanceof Date) {
      parsed = { ok: !isNaN(startInput.getTime()), date: startInput, iso: dates.formatDate(startInput) };
    } else if (typeof startInput === 'string' && startInput.trim()) {
      parsed = dates.parseStartDate(startInput, ref);
    }
    if (!parsed || !parsed.ok) {
      return { tier: 'unknown', days: null, emoji: '', label: '', badgeText: '', isWinner: false, startIso: null };
    }
    var days = dates.daysBetween(parsed.date, ref);
    if (days < 0) days = 0;
    var tier, emoji, label;
    if (days >= THRESHOLDS.top) {
      tier = 'top'; emoji = '👑'; label = 'Top Winner';
    } else if (days >= THRESHOLDS.winner) {
      tier = 'winner'; emoji = '🔥'; label = 'Winner';
    } else {
      tier = 'active'; emoji = ''; label = 'New';
    }
    var isWinner = tier === 'winner' || tier === 'top';
    var badgeText = isWinner ? emoji + ' ' + label + ' · ' + days + 'd' : (days <= 2 ? 'NEW · ' + days + 'd' : days + 'd');
    return {
      tier: tier,
      days: days,
      emoji: emoji,
      label: label,
      badgeText: badgeText,
      isWinner: isWinner,
      startIso: parsed.iso
    };
  }

  function summarize(ads, now) {
    var out = { total: 0, winners: 0, top: 0, active: 0, unknown: 0, video: 0, image: 0, longestDays: 0 };
    var list = Array.isArray(ads) ? ads : [];
    for (var i = 0; i < list.length; i++) {
      var ad = list[i] || {};
      out.total++;
      var c = ad.tier ? { tier: ad.tier, days: ad.days } : classify(ad, now);
      if (c.tier === 'top') out.top++;
      else if (c.tier === 'winner') out.winners++;
      else if (c.tier === 'unknown') out.unknown++;
      else out.active++;
      if (typeof c.days === 'number' && c.days > out.longestDays) out.longestDays = c.days;
      if (ad.mediaType === 'video') out.video++;
      else if (ad.mediaType === 'image' || ad.mediaType === 'carousel') out.image++;
    }
    return out;
  }

  AdRadar.winning = {
    THRESHOLDS: THRESHOLDS,
    classify: classify,
    summarize: summarize
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
