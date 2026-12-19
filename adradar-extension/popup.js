/* AdRadar — popup.js */
(function () {
  'use strict';
  var WEB_URL = 'https://adradar.my99lover.workers.dev';

  function get(keys) {
    return new Promise(function (resolve) { chrome.storage.local.get(keys, function (d) { resolve(d || {}); }); });
  }

  function openStudio(hash) {
    chrome.runtime.sendMessage({ type: 'OPEN_STUDIO', hash: hash || '#swipe' }, function () { window.close(); });
  }

  document.getElementById('openStudio').addEventListener('click', function () { openStudio('#swipe'); });
  document.getElementById('openLibrary').addEventListener('click', function () {
    chrome.tabs.create({ url: 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&media_type=all' });
  });

  var webLink = document.getElementById('webLink');
  webLink.addEventListener('click', function (ev) { ev.preventDefault(); chrome.tabs.create({ url: WEB_URL }); });

  get(['adradar.swipe', 'adradar.snapshots', 'adradar.license']).then(function (data) {
    var swipe = data['adradar.swipe'] || [];
    var snaps = data['adradar.snapshots'] || {};
    var lic = data['adradar.license'] || null;
    var winners = 0;
    for (var i = 0; i < swipe.length; i++) {
      if (swipe[i].tier === 'winner' || swipe[i].tier === 'top') winners++;
    }
    document.getElementById('savedCount').textContent = String(swipe.length);
    document.getElementById('brandCount').textContent = String(Object.keys(snaps).length);
    document.getElementById('winnerCount').textContent = String(winners);

    var pro = false;
    if (lic && lic.valid && lic.checkedAt) {
      var age = Date.now() - new Date(lic.checkedAt).getTime();
      pro = age >= 0 && age < 7 * 86400000;
    }
    var badge = document.getElementById('proBadge');
    badge.textContent = pro ? 'PRO' : 'FREE';
    badge.className = pro ? 'badge pro' : 'badge';
  });
})();
