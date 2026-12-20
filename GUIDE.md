# AdRadar Pro — Quick Start Guide

Thank you for buying **AdRadar Pro**! This guide gets you from download to your first AI hook breakdown in about 3 minutes.

**Your files**
- `adradar-extension-1.0.0.zip` — the extension (Manifest V3, Chrome & Microsoft Edge)
- `README.md` / `GUIDE.md` — this documentation

**Your links**
- Install free on Microsoft Edge Add-ons: https://microsoftedge.microsoft.com/addons/detail/lobkomcjjhbhjjinpobodhjaaecbnncd
- Free web analyzer (BYOK, no license needed): https://adradar.my99lover.workers.dev
- Source & issue board: https://github.com/my99lover-design/adradar-meta-ad-spy
- Gumroad product page: https://lovelife465.gumroad.com/l/adradar-pro

---

## 1. Install the extension

### Option A — Microsoft Edge Add-ons (recommended for Edge)
1. Open the Edge Add-ons listing for **AdRadar**: https://microsoftedge.microsoft.com/addons/detail/lobkomcjjhbhjjinpobodhjaaecbnncd
2. Click **Get → Add extension**.

### Option B — Load unpacked (Chrome, Edge, Brave, any Chromium browser)
1. Unzip `adradar-extension-1.0.0.zip` into a folder you will keep (e.g. `Documents/adradar-extension`). Do not delete the folder afterwards — the browser loads the extension from it.
2. Open `chrome://extensions` or `edge://extensions`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder that contains `manifest.json`.
5. Pin **AdRadar** to the toolbar (puzzle-piece icon → pin).

> Chrome Web Store note: the Chrome listing is not available yet; Edge Add-ons and the manual install above work today.

---

## 2. Activate your Pro license

1. Click the **AdRadar** icon in the toolbar → **Open Studio**.
2. Go to **⚙ Settings & Pro**.
3. Paste the license key from your Gumroad receipt into **License key** → **Activate license**.
4. The badge in the top-right changes from **FREE** to **PRO**.

The key is tied to your purchase and verified with Gumroad. The result is cached for 7 days; you can deactivate at any time. One license unlocks the AI Hook & Script Analyzer and brand snapshot diff in your browser profile.

---

## 3. Add your own AI key (BYOK — Bring Your Own Key)

The AI analyzer uses **your** OpenAI, Anthropic Claude or Google Gemini key. AdRadar has no AI server: the request goes from your browser directly to the provider, and the key is stored only in your browser's local storage.

1. In Studio → **⚙ Settings & Pro → 🔑 BYOK AI Provider**, pick a provider.
2. Paste your API key and press **Save AI settings**.
   - OpenAI: https://platform.openai.com/api-keys (default model `gpt-4o-mini`)
   - Anthropic Claude: https://console.anthropic.com/settings/keys (default `claude-3-5-haiku-latest`)
   - Google Gemini: https://aistudio.google.com/app/apikey (default `gemini-2.0-flash`)
3. Optional: fill **🧭 Defaults → My product** so the 3 script variations are written for what you sell. Press **Save defaults**.

A typical analysis costs a fraction of a cent on the provider's cheapest models. You can also use the **same analyzer for free on the web** at https://adradar.my99lover.workers.dev.

---

## 4. Your daily workflow on Meta Ad Library

1. Open https://www.facebook.com/ads/library/ and search a keyword, competitor or country.
2. Every ad card now shows:
   - a **badge** — 🔥 Winner · 14d+ / 👑 Top Winner · 30d+ / days running
   - an **action bar** — ⬇ Image or ⬇ MP4 · 📋 Copy · 🔖 Save · ✨ Analyze (PRO)
3. The floating **AdRadar panel** (top-right) shows counts and lets you:
   - filter: **All / 🔥 Winner 14d+ / 👑 Top 30d+ / 🎬 Video / 🖼 Image**
   - sort: **Longest running / Newest first / Default**
   - open **Swipe** (Studio) and **✨ Studio**
4. **🔖 Save** keeps the ad in your local Swipe File. **⬇** saves media to `Downloads/AdRadar/`.
5. **✨ Analyze** on a card saves it and opens Studio → **AI Hook Analyzer** with that ad loaded → press **✨ Analyze with AI**.
   You get:
   - 🎯 **First 3-second hook** + why it stops the scroll
   - 💡 **Core angles** and 📣 **CTA**
   - 🎬 **3 ready-to-shoot script variations** (each with a Copy button)
6. **Brand snapshots (Pro)** — open a competitor's *View ads* page (URL contains `view_all_page_id=…`). In the AdRadar panel press **Save snapshot now**. Next time you visit that advertiser, the panel shows **🆕 new / ⏹ stopped / ➖ same**, new cards carry a 🆕 NEW chip, and the stopped ads are listed under "stopped ads". Press **Update snapshot** to reset the baseline. All snapshots are listed in Studio → **📸 Brand Snapshots**.

---

## 5. Swipe File & export

- Studio → **🔖 Swipe File**: search, filter by winner tier or media type, expand copy, copy text, download media, open the landing page or the original ad.
- **⬇ Export CSV** — spreadsheet-ready (`archiveId, advertiser, status, startDate, daysRunning, winnerTier, mediaType, format, cta, landingUrl, copyText, mediaUrls, savedAt, sourceUrl`). Formulas in cells are neutralized.
- **⬇ Export JSON** — full data for backups or other tools.
- **⬆ Import JSON** — merge a previous export into this browser.

Everything is stored in `chrome.storage.local`. **Settings & Pro → Clear all data** wipes saved ads, snapshots and AI results; export a backup first.

---

## 6. Notes & troubleshooting

- **A card has no download button?** Meta occasionally changes its markup. AdRadar uses multiple fallbacks (Library ID text, `?id=` links, media-ancestor climbing) and re-scans automatically. Reload the Ad Library page; if a card is still missed, report it on GitHub with a screenshot.
- **Download failed?** The media URL may be expired or protected. Reload the page and try again. For common image/video hosts AdRadar retries by fetching the bytes in the background.
- **"No ad copy captured"?** The card's primary text block was empty or virtualized — scroll the ad into view and it will be re-read.
- **AI request failed?** Check that the key is correct and has credit; try the provider's default model. Gemini/OpenAI/Anthropic must be reachable from your network.
- **Where is my data?** Only on this device, inside your browser profile. Uninstalling the extension removes it.
- **License moved to another computer?** Install the extension there and activate the same key. Deactivate on the old device first (Settings & Pro → Deactivate).

---

## 7. Refunds & support

AdRadar Pro includes a **30-day money-back guarantee** through Gumroad — reply to your receipt or use the refund link in it. For bugs and feature requests, open an issue at https://github.com/my99lover-design/adradar-meta-ad-spy.

AdRadar is not affiliated with Meta. It only reads the public Meta Ad Library pages shown in your browser. © 2026 SebitLab.
