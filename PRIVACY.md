# AdRadar Privacy Policy

Last updated: 2026-12-20 · AdRadar by SebitLab

AdRadar has **no accounts, no analytics, no cookies and by default no AdRadar server that stores your data**. The browser extension keeps everything in your browser's local storage. The free web analyzer sends your request directly from your browser to the AI provider whose API key you entered. An optional **Creative Archive Cloud** save is uploaded only when you connect a board token in Settings and press the ☁️ button.

## 1. The browser extension
- **Data it reads:** only the Meta Ad Library pages you open with the extension (`https://www.facebook.com/ads/library/*`) — ad cards' public text, dates, media URLs and links — to show download buttons, winner badges, filters and snapshots.
- **Where it is stored:** your saved Swipe File, brand snapshots, settings, and (if you enter them) your AI API key and Gumroad license cache live in `chrome.storage.local` inside your own browser profile. Nothing is uploaded to us.
- **Downloads:** when you click a download button, the extension asks your browser to download the media URL the page already exposes. Files go to your browser's Downloads folder under `AdRadar/`.
- **AI analyzer (Pro):** the ad text you selected and your prompt are sent from your browser directly to the AI provider you chose (OpenAI, Anthropic or Google) using your own API key. Their policies cover that request.
- **License check:** a license key you enter is sent to Gumroad's license verification API (`api.gumroad.com`) to confirm your purchase.
- **Creative Archive Cloud (optional):** if you paste a board token in **Studio → Settings & Pro → Creative Archive Cloud** (and optionally a Creative Archive Cloud license key) and press **☁️ Cloud** / **☁️ Save to Cloud Archive**, the selected saved ads (title, advertiser, ad copy, dates, media links, CTA, landing URL) are sent to the Creative Archive Worker (`https://creative-archive.my99lover.workers.dev`) and stored on your board, which has a read-only public page at `/board/{slug}`. The token and license key stay in `chrome.storage.local`; they are sent only to that Worker. If you never connect a board, nothing is uploaded.
- **Permissions:** `storage` (local swipe file/settings), `downloads` (save media), host access to the Meta Ad Library page, Meta CDN hosts (media download fallback), the three AI API endpoints, Gumroad's license API, and `creative-archive.my99lover.workers.dev` for the optional Cloud Archive save. No permission is used for anything else.

## 2. The website (free web analyzer)
- No cookies, no analytics scripts, no login.
- Your AI API key is kept in this browser's `localStorage` only if you leave "Remember key" checked; otherwise it is discarded when you close the page. It is sent only to the provider you picked.
- "Extract page text" sends the URL you typed to our Cloudflare Worker (`/api/extract`), which fetches that public page and returns its title, description, headings and visible text. The Worker does not log or store page contents.
- Like any website, Cloudflare may process basic request metadata (IP address, user agent) to deliver the page and protect against abuse.

## 3. Purchases
AdRadar Pro is sold through Gumroad. Payment details are handled by Gumroad under its own privacy policy; we receive only the email address attached to your purchase for license verification.

## 4. Removing your data
Use **Studio → Settings & Pro → Clear all data**, or remove the extension to erase all of its local storage. On the web page press **Forget saved keys** or clear site data in your browser.

## 5. Contact
Open an issue at https://github.com/my99lover-design/adradar-meta-ad-spy or email the address on your Gumroad receipt.

Full policy URL for store listings: https://adradar.my99lover.workers.dev/privacy
