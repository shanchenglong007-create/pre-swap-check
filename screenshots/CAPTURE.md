# Screenshots — how to capture them (real running app only)

Status: captured 2026-12-05 20:03–20:08 UTC — 5 real PNGs in this
folder, all 1280px wide, taken from the live demo
https://haru-node.duckdns.org:10444/ with headless Google Chrome 158
(downloaded .deb from dl.google.com, installed with dpkg) driven by
puppeteer-core. No mockup, drawing, or AI image is in this folder.
USDC 90/100, BONK 80/100, BONK $2,000 impact about 2.30%, Scoring
table from the GitHub README. First BONK attempt capped at 59
(CoinGecko Token Info answered 429 at that moment); re-shot minutes
later at 80/100 once the limit cleared — the capped frame was
discarded, not kept. The capture scripts live outside the repo at
~/workspace/superteam-earn/.shot/ (shot.mjs, reshot.mjs); the Chrome
.deb is there too. Note: /tmp is wiped on VM restart, so keep capture
tooling under ~/workspace, not /tmp.

How the shots were taken (for re-shoots): this machine originally had
no usable standalone browser.
`/opt/meta-chromium/chrome` is the Muse browser shell and refuses to
start headless ("Hatch WebGL domain policy is required for browser
startup"); there is no other chromium/firefox/playwright on the machine,
and installing one needs an external download approval. Do not fake it.

**Never put test frames in this folder.** A previous video-pipeline
test briefly left 4 solid-colour test PNGs and a truncated demo.mp4
here; they were deleted 2026-12-05 18:35 UTC. Test frames belong in
/tmp only (`scripts/make-video.sh` was verified there: 150.0s, valid
mp4). If you run the script, check `git status` afterwards — this
folder must contain only real captures and this file.

## How to capture (parent agent browser task, ~5 minutes)

Prerequisite: the app must be live first (see SUBMISSION.md — deploy
to Render, or run it where the browser can reach it). Localhost on this
machine is NOT reachable from the device/cloud browser.

1. Open the live app URL in the browser.
2. Screenshot 1 — empty state: the landing page before any check.
   Save as `01-empty.png` (1280px wide or wider).
3. Screenshot 2 — USDC: open `<live-url>/?mint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=100`
   Wait for the 90/100 verdict to render. Save as `02-usdc.png`.
   Wait ~20 seconds before the next shot (GeckoTerminal rate-limits
   bursts; the server already spaces its own calls, but the browser
   shots are separate checks).
4. Screenshot 3 — BONK: open `<live-url>/?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&amount=100`
   Wait for the 80/100 verdict. Save as `03-bonk.png`.
   Wait ~20 seconds.
5. Screenshot 4 — buy impact: open `<live-url>/?mint=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&amount=2000`
   The "If you buy $2,000" section must be visible (about 2.3% impact).
   Save as `04-buy-2000.png`.
   Wait ~20 seconds.
6. Screenshot 5 — how it works: open the README on GitHub (after the
   repo is pushed) and screenshot the "Scoring" table section, or
   screenshot the same table rendered locally. This frame shows the
   deduction ladder — what makes a thin, day-old pool score low.
   Save as `05-how-it-works.png`.
7. Screenshot 6 (optional, voiceover version only) — the low-score
   counterexample: use the in-app search to pick a real thin-pool
   token live (under $10k liquidity; the GRAM/USDC pool cited in
   the README is one candidate), run the check, screenshot the low
   score and its reasons. Save as `06-low-score.png`. After
   capturing, write the real mint, score and reasons into
   DEMO_SCRIPT.md. **Do not write a mint or a score before
   recording it.**

## After capture

- Drop the 5 PNGs in this folder (plus `06-low-score.png` if you
  captured it), then run `./scripts/make-video.sh` from the repo
  root — it assembles `demo.mp4` (150s, 1280x720; 165s with the
  6th frame) from those exact frames and stops if any required
  frame is missing. Verify with `ffprobe demo.mp4` (duration 150.0
  or 165.0, must play) before uploading.
  **Also verify the captions in `scripts/make-video.sh` against the
  screenshots** (scores, holder %, impact %) — the captions are
  hard-coded text; if a re-shot changes a number, update the caption
  to match the frame before building.
- Reference the 5 files in README.md (Screenshots section) and put
  the video link in SUBMISSION.md.
