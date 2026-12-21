# AdRadar — Meta Ad Library Spy, Winner Filter & AI Hook Analyzer

A **local-first** browser extension (Manifest V3) for the [Meta Ad Library](https://www.facebook.com/ads/library/). Download any ad in one click, see which ads have been running longest, keep your own swipe file, and reverse-engineer winning copy with **your own** AI key.

- **No login. No AdRadar server. 100% local-first.**
- **Install free on Microsoft Edge**: **[AdRadar on Microsoft Edge Add-ons →](https://microsoftedge.microsoft.com/addons/detail/lobkomcjjhbhjjinpobodhjaaecbnncd)**
- Works in **Microsoft Edge** (Edge Add-ons store) and **Chrome / Edge** via Developer mode.
- Free web analyzer (BYOK): **https://adradar.my99lover.workers.dev**
- Get Pro ($29 one-time → **$20.30** with `EDGE30`, 30% off until Dec 22, 2026 15:45 KST, auto-applied at checkout · 30-day money-back guarantee): **https://lovelife465.gumroad.com/l/adradar-pro?wanted=true**
- Creative Archive Cloud (optional unified board, $19/mo → **$13.30/mo** with `EDGE30` until Dec 22, 2026 15:45 KST): **https://creative-archive.my99lover.workers.dev** · **https://lovelife465.gumroad.com/l/creative-archive-cloud?wanted=true**

---

## Free core (no login, no server)

| Feature | What it does |
|---|---|
| **1-click download** | Every ad card gets buttons: ⬇ Image / ⬇ MP4 / ⬇ Images (carousel) and 📋 Copy. AdRadar detects cards with a MutationObserver plus multiple fallbacks (the "Library ID" text, `?id=` detail links, media-ancestor climbing) so it keeps working when Meta changes class names. |
| **Winning Ads badges** | Parses the ad's "Started running on…" date (English + Korean + numeric formats) and marks **🔥 Winner · 14d+** and **👑 Top Winner · 30d+** with the exact days running. |
| **Filters & sort** | Floating panel: All · 🔥 Winner 14d+ · 👑 Top 30d+ · 🎬 Video · 🖼 Image, and sort by **Longest running** / **Newest first** / default order. |
| **Local Swipe File** | 🔖 Save stores the ad (copy, start date, days running, media URLs, CTA, landing URL) in `chrome.storage.local`. Manage, search and filter it in **Studio**. |
| **CSV / JSON export & import** | One-click bulk export from Studio (CSV is RFC-4180 quoted with formula-injection protection). Import a JSON export to move your swipe file to another browser. |
| **☁️ Creative Archive Cloud save** | Connect a board token in **Studio → Settings & Pro → Creative Archive Cloud** (or create a free board there) and press **☁️ Save to Cloud Archive** on the Swipe File toolbar or **☁️ Cloud** on any ad card. Ads are sent to the unified Creative Archive board (`https://creative-archive.my99lover.workers.dev`) with a read-only share link `/board/{slug}`. Free: 1 board · up to 10 items. Cloud ($19/mo): unlimited boards & items (paste your license key in the settings). |

## Pro ($29 one-time, Gumroad license)

| Feature | What it does |
|---|---|
| **BYOK AI Ad Hook & Script Analyzer** | Enter your own OpenAI / Anthropic Claude / Google Gemini API key (stored only on your device). Pick a saved ad (or paste copy) → get ① the first 3-second hook + why it works, ② core angles and CTA, ③ **3 ready-to-shoot script variations**. Requests go straight from your browser to the provider — AdRadar never sees your key or pays an API bill. |
| **Competitor brand snapshot diff** | On an advertiser page (`view_all_page_id=…`), press **Save snapshot now**. Next visit: new ads get a 🆕 NEW chip and ads that stopped running are listed in the panel ("3 new · 2 stopped · 11 same"). Snapshots are kept per brand in local storage. |

**License activation:** Studio → **Settings & Pro** → paste the Gumroad license key → **Activate license**. AdRadar verifies it with Gumroad's license API and caches the result for 7 days.

> You can try the same BYOK analyzer for free on the web at **https://adradar.my99lover.workers.dev** — no license needed.

---

## Install

### Microsoft Edge Add-ons (live)
**[Install AdRadar on Microsoft Edge →](https://microsoftedge.microsoft.com/addons/detail/lobkomcjjhbhjjinpobodhjaaecbnncd)**

Or search **AdRadar** in the [Microsoft Edge Add-ons store](https://microsoftedge.microsoft.com/addons).

### Chrome / Edge — Developer mode (works now)
1. Download this repository as a ZIP (**Code → Download ZIP**) or grab `adradar-extension/dist/adradar-extension-1.1.0.zip` and unzip it.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and turn on **Developer mode**.
3. Click **Load unpacked** and select the `adradar-extension` folder (the one containing `manifest.json`).
4. Open **https://www.facebook.com/ads/library/** — badges and action bars appear on ad cards, and the AdRadar panel floats at the top-right.

---

## Usage

1. **Download** — on any ad card press **⬇ MP4** / **⬇ Image** / **⬇ Images (n)**. Files are saved to `Downloads/AdRadar/<advertiser>-<archiveId>.<ext>`.
2. **Copy** — **📋 Copy** puts the ad's primary text on your clipboard.
3. **Save** — **🔖 Save** adds the ad to your Swipe File (the button turns green **✓ Saved**).
4. **Filter** — in the AdRadar panel, click **🔥 Winner 14d+** or **👑 Top 30d+**, or a media chip; pick **Longest running** in Sort.
5. **Studio** — click **✨ Studio** in the panel or the popup to open the Swipe File, Brand Snapshots, AI Hook Analyzer and Settings.
6. **Snapshot** — open a competitor's *View ads* page (URL has `view_all_page_id=`), click **Save snapshot now**; come back later to see new vs stopped ads.
7. **Analyze (Pro)** — with a license and your own AI key, press **✨ Analyze** on a card (or pick the ad in Studio's Analyzer tab).

### BYOK AI providers
| Provider | Default model | Get a key |
|---|---|---|
| OpenAI | `gpt-4o-mini` | https://platform.openai.com/api-keys |
| Anthropic Claude | `claude-3-5-haiku-latest` | https://console.anthropic.com/settings/keys |
| Google Gemini | `gemini-2.0-flash` | https://aistudio.google.com/app/apikey |

Any model name the provider supports can be typed in Settings.

---

## Privacy

AdRadar has no accounts, no analytics and no AdRadar backend by default. The extension reads only Meta Ad Library pages, stores your swipe file/settings/license cache in `chrome.storage.local`, and talks only to: Meta CDN hosts (download fallback), the AI endpoint you choose (with your key), Gumroad's license API, and — only if you connect a board token — the optional Creative Archive Cloud API (`creative-archive.my99lover.workers.dev`). Full policy: https://adradar.my99lover.workers.dev/privacy

---

## Project structure

This repository contains `adradar-extension/` (the browser extension source) and `web/` (the Cloudflare Worker landing page + free BYOK analyzer).

```
adradar-extension/
  manifest.json            MV3 manifest (default_locale: en)
  background.js            service worker: downloads, BYOK AI fetch, license verify, open studio
  content.js / content.css Meta Ad Library card detection, badges, action bars, panel, snapshots
  popup.html/css/js        toolbar popup: stats + quick links
  studio.html/css/js       Swipe File, Brand Snapshots, AI Hook Analyzer, Settings & Pro
  lib/
    dates.js               "Started running on …" parsing (EN/KO/numeric)
    winning.js             14d / 30d winner classification + summary
    csv.js                 CSV (RFC 4180) / JSON export, formula guard, import parse
    prompt.js              AI prompt builder + JSON reply parser
    snapshot.js            brand snapshots + new/stopped diff
    detector.js            card detection + field extraction (multi-fallback)
    ai.js                  OpenAI / Anthropic / Gemini request builders & reply extraction
    license.js             Gumroad license verify request/response helpers
    cloud.js               Creative Archive Cloud mapping + save/create-board request helpers
  _locales/en, _locales/ko i18n messages
  icons/                   16 / 32 / 48 / 128 (+ 300 store logo)
  store/                   1280×800 promo screenshots, small tile, store copy
  tests/run-tests.js       83 dependency-free unit tests
  scripts/                 make_icons.py, make_store_images.py, package.py, test.sh, sync_web.py
  web/                     Cloudflare Worker landing + free BYOK analyzer (wrangler.toml)
  dist/                    packaged extension ZIP for stores / Gumroad
```

## Development

```bash
export PATH=/path/to/node-v22-or-newer/bin:$PATH
bash scripts/test.sh          # 83/83 unit tests + JS syntax checks
python3 scripts/package.py    # -> dist/adradar-extension-1.1.0.zip
```

Deploy the web app (Cloudflare Workers, free plan):

```bash
cd web && npx wrangler deploy   # needs CLOUDFLARE_API_TOKEN or wrangler login
```

## License

Source code: MIT (see LICENSE). "AdRadar" name and icons © 2026 SebitLab.
