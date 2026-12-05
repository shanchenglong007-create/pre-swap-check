# Submission pack — Long Tail: Consumer Apps with Coingecko Data

## The bounty picked

- **Title:** Long Tail: Consumer Apps with Coingecko Data
- **Sponsor:** Coingecko (via Superteam Earn)
- **Listing:** https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
- **Prizes (USDC only for 1st–3rd; the rest is an API plan, not cash):**
  - 1st: $3,000 USDC + 1-year CoinGecko API Lite plan (worth $5,988)
  - 2nd: $2,000 USDC + 1-year CoinGecko API Lite plan (worth $5,988)
  - 3rd: $1,250 USDC + 1-year CoinGecko API Lite plan (worth $5,988)
  - 4th / 5th: 1-year CoinGecko API Analyst plan only, no USDC
- **Deadline:** 15 December 2026, 23:59 UTC (results 22 December 2026)
  — 12 days from 3 Dec 2026, so it meets the ≥7-day requirement.
- **Submission count for this track:** not published on the listing page
  I fetched — **not verified, do not assume it is low**.
- **What to submit (from the listing):**
  - A link to the live app or demo (a repo link alone counts only if
    there is no UI; this has a UI, so a live link is expected)
  - A public GitHub repo
  - A demo video of up to 3 minutes (YouTube, Loom or X), viewable by
    anyone with the link
  - A README with setup steps and a `.env.example` (no real keys), a
    "How Coingecko API is used" section, a "How Solana is used"
    section, 2–4 screenshots or GIFs, and — for an existing project —
    what was built from 1 Dec onwards (this is a new project, so n/a)
  - CoinGecko API data attributed wherever it is shown
- **Eligibility (from the listing):** open worldwide (subject to
  Superteam Earn terms and CoinGecko regional eligibility); project
  must be built during the hackathon (1–15 Dec); one project, one
  track; CoinGecko API data must be a core part; the project must use
  Solana (onchain data, wallet, signing, payment, or a program).
  Never commit API keys; leaked keys or fabricated results take an
  entry out of the running.
- **"Build in public"** (share progress on X, tag @coingecko_api and
  @superteam) is listed under "How to get started", not under
  "What to submit" — so it is a suggested step, not a documented
  submission requirement. Whether judges expect it is **not verified**.
- **CoinGecko Analyst key:** claim via the access form on the listing
  by **12 Dec 2026, 23:59 UTC** for a free key until 31 Dec. Not done
  here — no form was filled in and no account was logged into.

## Why this one

Checked against the open-bounty mirror (Nexusol, crawled 2026-12-03
07:15 UTC) plus the full listing pages:

| Candidate | Why not picked |
|---|---|
| MultiHopper Build & Route, $5,000 guaranteed (up to $50,000) | Requires **≥ $100,000 verified production volume** to qualify; the $5,000 is conditional on $2M aggregate volume. Not doable in hours. |
| OOBE / Steve Capital, $500 total (main 1st only $125) | Requires funding an agent wallet with **≥ 20 USDC**, deploying on Steve Capital, 30 days of sustained Arena XP, and X posts tagging sponsors. Not a few-hours code deliverable; requires spending + X. |
| Raenest $13,000 | Writing / video / animation — excluded by task. 374 submissions. |
| TokenPocket $500 | 3 days left, 355 submissions — fails the ≥7-day rule. |
| CapsGame $500 / Aqevu $450 / Anna $250 | Video or X thread; Anna has 849 submissions. Excluded by task. |
| PumpCat $80 | 1 day left, below the $500 floor. |
| Long Tail: AI Agents | **Already submitted by this account** — excluded by task. |
| Long Tail: Analytics, Data & Media | Same prizes/deadline, but launchpad-survival / narrative-rotation work needs far more data wrangling to demo in hours. |
| Long Tail: Trading & Financial Markets | Same prizes/deadline, but a backtester/LP planner needs historical OHLCV depth and is harder to make trustworthy in hours. |
| **Long Tail: Consumer Apps — Pre-swap token check** | **Picked.** Listing's own idea #1, single focused tool, code + live demo, no funding, no wallet, no X post in the submission list, $3,000/$2,000/$1,250 USDC, deadline 15 Dec. |

## What is built (in this folder)

`long-tail-consumer-apps-pre-swap-check/` — "Pre-swap Check", Node.js,
zero dependencies:

- `server.js` — serves the UI; `/api/check?mint=…&amount=…` proxies
  CoinGecko (v3 Onchain with a key, else GeckoTerminal, no key) +
  Solana RPC as fallback. GeckoTerminal calls are spaced ≥ 2s apart
  with one 429 retry; `/api/search?q=…` searches pools by name.
- `public/` — single-page UI: paste a mint or search by name, pick a
  buy amount ($25/$100/$500/$2,000), get a 0–100 score, verdict,
  every deduction explained, full numbers table, buy/sell price
  impact, sources + timestamp, Open on Jupiter, Copy summary,
  Solscan / CoinGecko links, shareable `?mint=…&amount=…` link.
- `lib/risk.js` — deterministic scorer; unknown is capped, never
  "safe"; established-token rule (pool age ≥ 90 days, liquidity
  ≥ $1M, holders ≥ 10,000 → issuer-managed authorities deduct 0).
- `test/risk.test.js` — 10 unit tests, all passing (2026-12-05 UTC).
- `scripts/smoke.mjs` — live smoke test (USDC + BONK + WSOL + search
  + invalid mint), SMOKE OK 2026-12-05 18:45–18:46 UTC (latest full run; see Verification in README).
- `scripts/make-video.sh` — builds `demo.mp4` (~2:30) from 5 real
  screenshots; verified working on test frames in /tmp (refuses to
  run without the real frames — no mockup frames were shipped).
  **Built for real on 2026-12-05 20:11 UTC**: `demo.mp4`, 150.0s,
  1280x720, h264, from the 5 captured frames; captions checked
  against the frames (USDC 90/100, BONK 80/100, holders 40.8%,
  $2,000 about 2.3%). The mp4 is a binary and is not in the repo —
  it needs uploading to YouTube/Loom/X from a logged-in browser
  session before the link can go in the submission.
- `screenshots/CAPTURE.md` — exact steps to capture the 5 real shots
  in a browser once the app is live.
- `README.md`, `.env.example`, `DEMO_SCRIPT.md`, this file.

Verified live on 2026-12-05 UTC (SMOKE OK 18:45–18:46 UTC; re-run
SMOKE OK 19:02–19:03 UTC, same verdicts): USDC
90/100 (holders 9,694,121, top-10 39.54%, buy $100 impact 0.0015%);
BONK 80/100 (holders 1,015,128, top-10 40.78%, buy $100 impact
0.1188%, buy $2,000 impact 2.3241% at 18:45, 2.316% at 19:02); Wrapped SOL 80/100 (holders
4,355,643, top-10 59.51%); search "BONK" 5 results; invalid mint
rejected with HTTP 400. CoinGecko GeckoTerminal token /
pools / token-info / search work without a key; CoinGecko v3 onchain
returns 401 without a key.

## Final review (2026-12-05 UTC, HEAD e6f4c5d + 1 fix)

Verdict: **PASS — submission-ready on code, not yet submittable**
(the four missing items above are the only blockers). Update
2026-12-06 03:39 UTC: two of the four are now done — public repo
pushed (7f16a9d) and live demo deployed on the Japan server
(https://haru-node.duckdns.org:10444/). Update 2026-12-05 20:11 UTC:
the other two are now done locally too — 5 real screenshots captured
(20:03–20:08 UTC, all 1280px wide, USDC 90 / BONK 80 / $2,000 impact
2.30%) and `demo.mp4` built from them (150.0s, 1280x720, ffprobe
verified). What is left is only browser work: upload the 5 PNGs and
`demo.mp4` (binaries — the GitHub connector only pushes text files),
upload the video to YouTube/Loom/X for a public link, then submit on
Superteam Earn.
- `npm test` 10/10, re-run after the fix; smoke re-run SMOKE OK
  19:02–19:03 UTC.
- A2 round 3 (R1–R8) closed item by item against the code: shared
  adjudicated authority, search 502, XFF last-entry + RATE_MAX 10 +
  2s Gecko gap, no error caching, path-sep traversal guard, timeout
  retry, HEALTHCHECK `${PORT:-3000}`, README formula + CLMM note,
  10th unit test — all present and verified.
- One genuine gap found in final review and fixed: when CoinGecko
  and Solana disagreed on authority, the UI fell back to the raw
  Token Info value while the score treated it as unknown. The
  fallback is removed — the UI now shows only the adjudicated
  value, plus the conflict note. See WINNING_PLAN.md §3.4.
- Two stale counts fixed: README and SUBMISSION.md said "9 tests"
  / "9/9" in places; the suite is 10/10.
- Winning plan: see [WINNING_PLAN.md](WINNING_PLAN.md).

## What is still missing before submitting

- [x] **Public GitHub repo** — done 2026-12-06 03:14 UTC:
  https://github.com/shanchenglong007-create/pre-swap-check (public,
  branch `main`, snapshot commit 7f16a9d, 21 files, no secrets).
  Repo was created in the browser with Google sign-in
  (shanchenglong007@gmail.com) and pushed with the GitHub connector
  `push_files` (the connector `create_repository` 403 and the
  un-logged-in `gh` CLI were both dead ends, as before).
- [x] **Live demo link** — done 2026-12-06 03:39 UTC:
  https://haru-node.duckdns.org:10444/ (Japan server
  /opt/pre-swap-check, systemd pre-swap-check.service, nginx 10444
  TLS; homepage 200, `/api/health` ok, live USDC check 90/100,
  unknown empty). Render was tried and abandoned: its free tier
  requires a card for identity verification, so no card was added
  and no Render service was created; the Japan server needs no card.
- [x] **Demo video ≤ 3 min** — built 2026-12-05 20:11 UTC:
      `demo.mp4`, 150.0s, 1280x720, h264, from the 5 real screenshots
      (`./scripts/make-video.sh`, captions verified against the
      frames). Not yet uploaded: a public YouTube/Loom/X link still
      needs a browser and a logged-in account, and the mp4 itself is
      a binary that the GitHub connector cannot push.
- [x] **2–4 screenshots / GIFs in the README** — captured
      2026-12-05 20:03–20:08 UTC from the live demo with headless
      Google Chrome 158 + puppeteer-core (installed for this; see
      `screenshots/CAPTURE.md`). All 5 PNGs are 1280px wide and in
      `screenshots/` locally; README embeds all 5. The PNGs are
      binaries, so they still need uploading to the repo through the
      GitHub web UI (browser) — the connector only pushes text
      files. First BONK attempt capped at 59 (CoinGecko Token Info
      429 at that moment); re-shot at 80/100 minutes later, the
      capped frame was discarded.
- [x] **Solana RPC reliability** — resolved in v2 (2026-12-05 UTC):
      holders and authorities now come from CoinGecko Token Info
      first; the public RPC is only a fallback. USDC/BONK/WSOL all
      return real scores (90/80/80) instead of capping at 59.
- [ ] **CoinGecko Analyst key** — optionally claim via the listing's
      access form by 12 Dec 2026, 23:59 UTC, and set
      `COINGECKO_API_KEY` when recording the demo, so the v3 Onchain
      path (not just GeckoTerminal) is shown working. The key path is
      implemented but **not live-tested** without a key. Claiming it
      needs the listing's access form in a browser — not done.
- [ ] **Submit on Superteam Earn** — not done, deliberately. Costs
      1 credit (account has 3). Requires the logged-in account; this
      build never logged in.

## Approval note — Solana RPC direct check

One action in this task was not performed: a direct `curl` to
`https://api.mainnet-beta.solana.com` (getTokenSupply /
getAccountInfo / getTokenLargestAccounts) ran 60s with no response and
its approval was not answered in time, so it was **not retried**.
Later smoke tests that reach the same RPC through the built server
were approved and did run, and showed the RPC responding (with
rate-limiting on `getTokenLargestAccounts`). If a fresh direct RPC
check is wanted, it still needs approval — do not assume it was done.
