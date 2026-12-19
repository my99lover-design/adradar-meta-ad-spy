/* AdRadar — lib/snapshot.js
 * Competitor brand snapshots: save the ad IDs of an advertiser, then on the
 * next visit show which ads are new and which have stopped running.
 */
(function (root) {
  'use strict';
  var AdRadar = (root.AdRadar = root.AdRadar || {});

  function brandKey(advertiser, pageId) {
    if (pageId) return 'page:' + String(pageId).trim();
    var name = String(advertiser || '').trim().toLowerCase().replace(/\s+/g, ' ');
    return name ? 'brand:' + name : '';
  }

  function brandLabel(snapshot) {
    if (!snapshot) return '';
    return snapshot.advertiser || snapshot.brand || '';
  }

  function slimAd(ad) {
    var a = ad || {};
    return {
      archiveId: String(a.archiveId || ''),
      advertiser: a.advertiser || '',
      startDate: a.startDate || '',
      daysRunning: a.daysRunning === undefined ? null : a.daysRunning,
      tier: a.tier || '',
      mediaType: a.mediaType || '',
      copyText: String(a.copyText || '').slice(0, 400),
      landingUrl: a.landingUrl || ''
    };
  }

  function makeSnapshot(ads, info) {
    var i = info || {};
    var list = (Array.isArray(ads) ? ads : []).filter(function (a) { return a && a.archiveId; });
    var ids = [];
    var slim = [];
    var seen = {};
    for (var k = 0; k < list.length; k++) {
      var id = String(list[k].archiveId);
      if (seen[id]) continue;
      seen[id] = true;
      ids.push(id);
      slim.push(slimAd(list[k]));
    }
    var advertiser = i.advertiser || (list[0] && list[0].advertiser) || '';
    return {
      brand: i.brandKey || brandKey(advertiser, i.pageId),
      advertiser: advertiser,
      takenAt: new Date(i.now || Date.now()).toISOString(),
      count: ids.length,
      adIds: ids,
      ads: slim
    };
  }

  function diff(prevSnapshot, currentAds) {
    var prev = prevSnapshot && Array.isArray(prevSnapshot.adIds) ? prevSnapshot.adIds.map(String) : [];
    var prevAds = prevSnapshot && Array.isArray(prevSnapshot.ads) ? prevSnapshot.ads : [];
    var prevById = {};
    for (var i = 0; i < prevAds.length; i++) {
      if (prevAds[i] && prevAds[i].archiveId) prevById[String(prevAds[i].archiveId)] = prevAds[i];
    }
    var prevSet = {};
    for (var p = 0; p < prev.length; p++) prevSet[prev[p]] = true;

    var list = (Array.isArray(currentAds) ? currentAds : []).filter(function (a) { return a && a.archiveId; });
    var currentSet = {};
    var added = [];
    var unchanged = [];
    for (var c = 0; c < list.length; c++) {
      var id = String(list[c].archiveId);
      if (currentSet[id]) continue;
      currentSet[id] = true;
      if (prevSet[id]) unchanged.push(id);
      else added.push(list[c]);
    }
    var removed = [];
    for (var q = 0; q < prev.length; q++) {
      if (!currentSet[prev[q]]) {
        var info = prevById[prev[q]] || { archiveId: prev[q] };
        removed.push(info);
      }
    }
    return {
      added: added,
      removed: removed,
      unchanged: unchanged,
      counts: {
        added: added.length,
        removed: removed.length,
        unchanged: unchanged.length,
        previous: prev.length,
        current: Object.keys(currentSet).length
      }
    };
  }

  function hasChanges(d) {
    return !!(d && d.counts && (d.counts.added > 0 || d.counts.removed > 0));
  }

  AdRadar.snapshot = {
    brandKey: brandKey,
    brandLabel: brandLabel,
    slimAd: slimAd,
    makeSnapshot: makeSnapshot,
    diff: diff,
    hasChanges: hasChanges
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
