# SyncBeat

**Turn phones, tablets, and computers into one synchronized speaker system.**  
**একাধিক ফোন, ট্যাবলেট ও কম্পিউটারকে একসাথে একটি সিঙ্কড স্পিকার সিস্টেমে রূপান্তর করুন।**

[![License: MIT](https://img.shields.io/badge/License-MIT-06b6d4.svg)](./LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000.svg)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6.svg)](https://www.typescriptlang.org/)

---

## English Documentation

### Features
- **Beatsync-style UI (pixel-close replica):** Dark neutral theme, Inter + Geist fonts, OTP room-code join card, live listener counter, calibrated sync progress overlay, top status bar, desktop three-column dashboard and mobile Session / Music / Fun tabs.
- **No-login rooms:** Create a 6-digit room code in one click or join via `/room/CODE` (legacy 4–10 character alphanumeric links still work).
- **Random usernames & reroll:** Each browser tab gets a unique music-themed identity with a one-click **Regenerate** button.
- **Playing Now discovery:** The home page lists public rooms that are currently playing, with listener avatars, track title and track count, updated every 5 seconds.
- **Audio upload & shared playlist:** Drag-and-drop `MP3`, `WAV`, `OGG`, `M4A`, `AAC`, `FLAC`, or `WebM` files with server-side validation, HTTP Range streaming, built-in synthesized demo beats (`Neon Pulse` and `Aurora Drift`), local queue filter (`⌘K`), and real shuffle mode synced across devices.
- **Synchronized Play, Pause & Seek:** Authoritative server state schedules playback into the future (`+400ms`) so every device starts together. Keyboard Space toggles play/pause.
- **NTP-style clock sync & Web Audio API:** Uses round-trip `PING`/`PONG` bursts with lowest-RTT jitter filtering, future `AudioBufferSourceNode.start()` scheduling, automatic drift correction, timing nudge (±10/50/100 ms steps, clamped to ±200 ms), optional synced beat-flash metronome, and output-latency reporting.
- **Room chat:** Built-in real-time chat in the right-hand panel (or Fun tab on mobile) with sanitized text, 100-message history and 500-character limit.
- **QR & link sharing:** Share dialog with a scannable QR code, room code and copyable full URL.
- **Live connected devices list:** Creator / You / Connected badges, live RTT, clock offset, audio readiness, and host-only playback permissions toggle.
- **Fun / Effects tab:** Live output visualizer, clock re-sync, latency stats and username reroll styled like Beatsync's Spatial panel (SyncBeat has no spatial-audio routing, so this panel shows real local features instead of fake controls).
- **Responsive & performance-minded:** Mobile-first layout verified without horizontal overflow from 320px to 1440px+ widths, CSS-driven animations with reduced-motion support, and lightweight UI without heavy animation libraries.

### Architecture
```text
Browser / Phone (Next.js + Web Audio API + NTP Clock Sync)
          │
          ├── WebSocket (/ws) ──────────► Room Store & Authoritative Playback Scheduler
          └── HTTP (/api/rooms/...) ────► Validated Audio Upload & Range Streaming
```

### Local Development
1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Optional environment file**
   ```bash
   cp .env.example .env.local
   ```
   *(No API keys or secrets are required.)*
3. **Run frontend + WebSocket server together**
   ```bash
   npm run dev
   ```
   - Web app: `http://localhost:3000`
   - WebSocket & Audio server: `http://localhost:3001` (`ws://localhost:3001/ws`)
4. **Test sync across two tabs**
   - Open `http://localhost:3000`, click **Create New Room**.
   - Copy the room URL into a second browser tab (each tab automatically gets its own device ID & random username).
   - Click **Demo: Neon Pulse** (or upload an MP3), tap **Tap to Sync Audio** if prompted, and test Play / Pause / Seek.

### Production Build
```bash
npm run build
npm start        # Unified single-port server (Next.js + WebSocket + Audio API)
```
Or run separately:
```bash
npm run start:server   # WebSocket + Audio server on $PORT (default 3001)
npm run start:web      # Next.js frontend on port 3000
```

### Connection resilience (v1.1+)
- WebSocket reconnects use exponential backoff with bounded jitter (max 8 automatic retries), a 12s handshake timeout, and Beatsync-style **Reconnecting… / Attempt n of 8 / Failed to reconnect** overlays instead of an endless "Reconnecting" badge.
- Clock re-sync is debounced/deduplicated, and play/seek/demo/upload controls are disabled while disconnected so taps cannot stack toasts.
- When the page is served from `*.vercel.app` without a valid `NEXT_PUBLIC_WS_URL`, it automatically targets the Render backend (`https://krishnasproject.onrender.com` / `wss://.../ws`) because Vercel cannot host WebSocket upgrades. `ws://` is upgraded to `wss://` on HTTPS pages.
- Audio is unlocked by the **Start System** button on the synchronization overlay; it resumes automatically after the gesture + reconnect.

### Tests & verification
```bash
npm run typecheck     # web + server TypeScript
npm test              # unit tests + real WebSocket server integration tests
npm run build         # Next.js + server build
npm run verify:live   # checks production /health, frontend bundle and WS join/PING
```
GitHub Actions:
- `.github/workflows/ci.yml` runs typecheck, tests and build on every push.
- `.github/workflows/verify-live.yml` runs every 10 minutes as a production smoke test and keeps the free Render instance awake.

### Free Deployment Guide
#### Option A — Single Free Service on Render (Simplest)
1. Push this repo to GitHub.
2. Create a new **Web Service** on [Render](https://render.com/) connected to the repo.
3. Build command: `npm install && npm run build`
4. Start command: `npm start`
5. Health check path: `/health`
6. *(Optional)* Add env vars `MAX_UPLOAD_MB=30` and `NODE_ENV=production`.

#### Option B — Split Free Deployment (Vercel + Render)
1. **Backend (Render Web Service):**
   - Build command: `npm install && npm run build:server`
   - Start command: `npm run start:server`
   - Env var: `CORS_ORIGIN=https://your-app.vercel.app`
   - Copy the Render service URL (e.g., `https://syncbeat-ws.onrender.com`).
2. **Frontend (Vercel):**
   - Import the repo into [Vercel](https://vercel.com/).
   - Set environment variables (must point to the Render URL, NOT the Vercel URL — Vercel cannot upgrade WebSockets):
     - `NEXT_PUBLIC_WS_URL=wss://krishnasproject.onrender.com/ws` (or your own Render service)
     - `NEXT_PUBLIC_API_URL=https://krishnasproject.onrender.com`
   - If left unset on `*.vercel.app`, the app now falls back to `https://krishnasproject.onrender.com` automatically; any misconfigured `*.vercel.app` WS/API URL is ignored.
   - Make sure Vercel's **Production Branch** setting matches the branch you push to. In this repo the GitHub default branch is `Krishna` while the Vercel project deploys production from `main`, so keep both branches in sync (pushes to `Krishna` alone only create Preview deployments).
   - Deploy!

> **Live deployment:** unified app `https://krishnasproject.onrender.com` (Next.js + `/ws` + `/health`) and split frontend `https://krishnasproject.vercel.app` (auto-targets the Render backend). Run `npm run verify:live` to check `/health`, the deployed bundle and a real WebSocket join/ping round trip.

> **Note:** On free-tier Render services, local disk storage in `./tmp/uploads` is ephemeral and the service sleeps after inactivity. Uploaded tracks are automatically cleaned when rooms expire.

---

## বাংলা ডকুমেন্টেশন (Bengali)

### মূল ফিচারসমূহ
- **Beatsync-স্টাইল UI:** ডার্ক নিউট্রাল থিম, Inter + Geist ফন্ট, OTP রুম-কোড জয়েন কার্ড, লাইভ লিসেনার কাউন্টার, সিঙ্ক ক্যালিব্রেশন ওভারলে, টপ স্ট্যাটাস বার, ডেস্কটপে তিন-কলাম ড্যাশবোর্ড ও মোবাইলে Session / Music / Fun ট্যাব।
- **লগইন ছাড়াই রুম তৈরি ও জয়েন:** এক ক্লিকে ৬-সংখ্যার রুম কোড তৈরি করুন অথবা `/room/CODE` লিংক শেয়ার করে সরাসরি জয়েন করুন (পুরোনো ৪–১০ অক্ষরের লিংকও কাজ করে)।
- **র‍্যান্ডম ইউজারনেম ও রিজেনারেট বাটন:** প্রতিটি ব্রাউজার ট্যাবে আলাদা ইউজারনেম ও ডিভাইস আইডি তৈরি হয়; **Regenerate** বাটনে ক্লিক করেই নাম পরিবর্তন করা যায়।
- **Playing Now ডিসকভারি:** হোম পেজে এখন যেসব পাবলিক রুমে গান চলছে সেগুলোর তালিকা (লিসেনার অ্যাভাটার, ট্র্যাকের নাম, ট্র্যাক সংখ্যা) প্রতি ৫ সেকেন্ডে আপডেট হয়।
- **অডিও আপলোড ও প্লেলিস্ট:** `MP3`, `WAV`, `OGG`, `M4A`, `AAC`, `FLAC` বা `WebM` ফাইল ড্র্যাগ-অ্যান্ড-ড্রপ করে আপলোড করুন। দুটি বিল্ট-ইন ডেমো বিট (`Neon Pulse`, `Aurora Drift`), লোকাল কিউ ফিল্টার (`⌘K`) এবং সব ডিভাইসে সিঙ্ক হওয়া শাফল মোড আছে।
- **একসাথে Play, Pause ও Seek:** সার্ভার ভবিষ্যৎ টাইমস্ট্যাম্প (`+400ms`) পাঠিয়ে সব ডিভাইসে একসাথে অডিও চালু করে। Space চেপে Play/Pause করা যায়।
- **NTP-স্টাইল ক্লক সিঙ্ক ও Web Audio API:** `PING`/`PONG` রাউন্ড-ট্রিপ থেকে সবচেয়ে কম ল্যাটেন্সির স্যাম্পল নিয়ে অফসেট বের করে, অটো ড্রিফট কারেকশন করে, ±10/50/100ms টাইমিং নাজ (সর্বোচ্চ ±200ms), সিঙ্কড বিট-ফ্ল্যাশ মেট্রোনোম ও আউটপুট ল্যাটেন্সি দেখায়।
- **রুম চ্যাট:** ডান প্যানেলে (মোবাইলে Fun ট্যাবে) রিয়েল-টাইম চ্যাট — স্যানিটাইজড টেক্সট, ১০০ মেসেজ হিস্ট্রি ও ৫০০ অক্ষরের সীমা।
- **QR ও লিংক শেয়ার:** স্ক্যানযোগ্য QR কোড, রুম কোড ও কপি করার ফুল URL সহ শেয়ার ডায়ালগ।
- **কানেক্টেড ডিভাইসের তালিকা:** Creator / You / Connected ব্যাজ, লাইভ RTT, অফসেট, অডিও স্ট্যাটাস এবং চাইলে শুধু হোস্ট কন্ট্রোল করার টগল।
- **Fun / Effects ট্যাব:** লাইভ আউটপুট ভিজুয়ালাইজার, ক্লক রি-সিঙ্ক, ল্যাটেন্সি স্ট্যাটস ও ইউজারনেম রিরোল। SyncBeat-এ spatial অডিও রাউটিং নেই বলে ভুয়া কন্ট্রোলের বদলে এখানে বাস্তব লোকাল ফিচার দেখানো হয়।
- **মোবাইল-ফার্স্ট রেসপন্সিভ ডিজাইন:** ৩২০px থেকে ১৪৪০px+ সব প্রস্থে অনুভূমিক overflow নেই; CSS-চালিত অ্যানিমেশন ও reduced-motion সাপোর্ট।

### লোকালে চালানোর নিয়ম
```bash
npm install
cp .env.example .env.local   # ঐচ্ছিক — কোনো API key দরকার নেই
npm run dev
```
- ওয়েবসাইট খুলুন: `http://localhost:3000`
- **Create new room** চাপুন → **Synchronization Complete** এলে **Start System** চাপুন → **Load default tracks** লোড করুন → একসাথে Play / Pause / Seek টেস্ট করুন।

### ফ্রিতে ডিপ্লয় করার উপায়
- **সবচেয়ে সহজ (একক সার্ভিস - Render):** GitHub রিপো কানেক্ট করে Build command `npm install && npm run build` এবং Start command `npm start` দিন, Health Check path `/health`।
- **বেস্ট ফ্রি কম্বো (Vercel + Render):** WebSocket সার্ভারটি Render-এ (`npm run build:server` ও `npm run start:server`) এবং Next.js ফ্রন্টএন্ডটি Vercel-এ (`NEXT_PUBLIC_WS_URL` ও `NEXT_PUBLIC_API_URL` সেট করে) ডিপ্লয় করুন।

---

## Credits & License
- **License:** [MIT License](./LICENSE)
- **Design & UI reference:** The Beatsync-style interface is adapted from [Beatsync](https://github.com/freeman-jiang/beatsync) by freeman-jiang, used under the MIT License (Copyright (c) 2025 freeman-jiang). See [NOTICE.md](./NOTICE.md) for the attribution and license text.
- **Original SyncBeat parts:** Server-authoritative playback scheduling, NTP-style clock sync, Web Audio engine, audio upload/streaming API, synthesized demo audio and tests are SyncBeat's own implementation, extended with chat, shuffle, discovery APIs, QR sharing and timing tools.
- **Open-Source Libraries Used:** Next.js (MIT), React (MIT), TypeScript (Apache-2.0), Tailwind CSS (MIT), `ws` (MIT), `busboy` (MIT), `qrcode` (MIT), `lucide-react` (ISC).
