# Deploying BOX BOX

BOX BOX is a pure static Vite + React + Three.js application. It deploys free with automatic HTTPS on **Cloudflare Pages**, Vercel, Netlify, or itch.io.

## 1. Local Pre-Flight (Windows PowerShell)

Run the full test suite and production build before pushing:

```powershell
npm.cmd test
npm.cmd run build
```

Both commands should exit with code `0` and output the optimized bundle in `dist/`.

To preview the production build locally:

```powershell
npx vite preview --port 4173
```

## 2. First-Time GitHub Push (Windows PowerShell)

Ensure `.gitignore` is in place so `node_modules/`, `dist/`, `.wrangler/`, and `.env*` secrets are never committed.

```powershell
git init
git add .
git commit -m "BOX BOX v0.13.0 — production release prep"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## 3. Deploy to Cloudflare Pages (Recommended — Free & Unlimited Bandwidth)

1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Select your GitHub repository.
3. Configure the build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Under **Environment variables (Production & Preview)**, add:
   - `NODE_VERSION` = `22`
5. Click **Save and Deploy**.

Cloudflare Pages automatically serves `public/_headers` (security headers + long-lived immutable asset caching while keeping `gamepad` and WebHID permissions enabled for controllers and Sony DualSense adaptive triggers), `public/manifest.webmanifest`, and `public/robots.txt`, with automatic HTTPS.

## 4. Optional `VITE_*` Environment Variables

Copy `.env.example` to `.env.local` for local testing, or add any of these keys in **Cloudflare Pages → Settings → Environment Variables**:

- **App metadata:** `VITE_APP_NAME`, `VITE_APP_VERSION`, `VITE_SITE_URL`, `VITE_BASE_PATH` (default `./`)
- **TURN Relay (optional for strict NAT P2P multiplayer):** `VITE_TURN_URLS` (comma-separated `turn:`/`turns:`/`stun:` URLs), `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`
- **Feedback:** `VITE_FEEDBACK_ENDPOINT`, `VITE_FEEDBACK_URL`
- **Support button:** `VITE_SUPPORT_URL`, `VITE_SUPPORT_LABEL`
- **Ads (off by default):** `VITE_ADS_MODE` (`off` | `placeholder` | `adsense` | `custom`), `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_LANDING`, `VITE_ADSENSE_SLOT_LOBBY`, `VITE_ADSENSE_SLOT_FINISH`

After changing environment variables in Cloudflare Pages, trigger a new deployment so Vite inlines the updated values at build time.

## 5. Alternative Hosts

### Vercel
- Import the GitHub repo in Vercel.
- Framework preset: **Vite** · Build command: `npm run build` · Output directory: `dist`.

### Netlify
- Import the GitHub repo in Netlify.
- Build command: `npm run build` · Publish directory: `dist`.
- `public/_headers` is also honored by Netlify automatically.

### itch.io (HTML5 ZIP)
1. Build with default relative base path (`VITE_BASE_PATH=./`):
   ```powershell
   npm.cmd run build
   ```
2. Zip the **contents** of `dist/` (not the outer `dist` folder itself):
   ```powershell
   Compress-Archive -Path .\dist\* -DestinationPath .\boxbox-html5.zip -Force
   ```
3. Upload `boxbox-html5.zip` to itch.io with **Kind of project:** `HTML`, enable **This file will be played in the browser**, and check **SharedArrayBuffer** only if needed (not required).

## 6. Step 18 — Feedback Inbox, Indonesian Payments & TURN Hygiene

### Feedback Admin Inbox
- **GitHub Issues (default):** Leave `VITE_FEEDBACK_ENDPOINT` empty and point `VITE_FEEDBACK_URL` at your repository's Issues page so players can submit structured bug reports without running a backend.
- **Managed form inbox:** Set `VITE_FEEDBACK_ENDPOINT` to a **Formspree** endpoint or **Tally** form URL for direct submissions into a private inbox.
- **Discord webhook relay:** Deploy a small **Cloudflare Worker** that validates/rate-limits `POST` requests and forwards them to a Discord webhook secret (never put raw Discord webhook URLs in `VITE_*` variables).

### Indonesian Payments (Support Button)
- **Default live link:** `VITE_SUPPORT_URL` defaults to `https://sociabuzz.com/rehuns` (`Support on SociaBuzz`), supporting QRIS, local e-wallets, and global cards.
- **Supported auto-detected providers:** `sociabuzz.com` (SociaBuzz), `saweria.co` (Saweria), `trakteer.id` (Trakteer), plus `buymeacoffee.com`, `ko-fi.com`, `github.com/*/sponsors`, and `patreon.com`.
- **Optional secondary global link:** Set `VITE_SUPPORT_GLOBAL_URL` and `VITE_SUPPORT_GLOBAL_LABEL` if you want to expose an additional international tip link alongside SociaBuzz.

### TURN Credential Hygiene
- Because `VITE_TURN_*` variables are inlined into the client bundle at build time, **never** commit long-lived personal or billing credentials to git.
- Prefer **short-lived / ephemeral TURN credentials** (e.g., Cloudflare Calls / metered TURN REST tokens or scoped project keys with rate/bandwidth caps) and rotate them periodically.
- Only configure `VITE_TURN_URLS` (`turns:` / `turn:` / `stun:`) when testing or serving strict-NAT multiplayer; leave blank for STUN-only P2P.
