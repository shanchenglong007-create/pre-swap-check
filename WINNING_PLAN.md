# Winning plan — Pre-swap Check, Consumer Apps track

Track: **Long Tail: Consumer Apps with Coingecko Data**
Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
Deadline: **15 Dec 2026, 23:59:59 UTC** (results 22 Dec). Prizes: 1st $3,000 /
2nd $2,000 / 3rd $1,250 USDC + 1-year CoinGecko API Lite. 4th/5th are API
plans only, no cash. This plan was written 2026-12-05 UTC after a fresh
re-read of the listing page (fetched 2026-12-05 19:01 UTC) and a fresh
live smoke run (2026-12-05 19:02–19:03 UTC, SMOKE OK). Nothing in it
rests on the 12-03 research.

## 1. Why this track, and why this exact idea

The listing's idea #1 is, word for word, what this app is:

> "Pre-swap token check. Paste a Solana token address into a Blink,
> extension or Telegram bot and get liquidity, pool age, mint and freeze
> authority, holder concentration and recent sell pressure, in plain
> language, before you buy. Data: Token Info (security), top holders,
> the token's top pools, recent trades."

We implement idea #1 literally, including its data list (Token Info,
top holders, top pools, recent trades — all four are in the response).
That matters because it removes interpretation risk: judges do not have
to decide whether the project fits the track. The track lens is
"could someone new to crypto use it without help?" — one input, one
button, one verdict, plus name search so a newcomer never needs a mint
address at all.

The other tracks are worse fits for the same effort:

- **Analytics**: same prizes, but the work is turning data into
  something people read and share; a narrative board needs ongoing
  editorial judgement to demo well. (Our Analytics entry exists, but
  it is the second horse, not the first.)
- **Trading**: needs historical OHLCV depth and a backtester/LP
  planner to be trustworthy; "numbers must be right, risk must be
  visible" is a higher bar than a single-token check.
- **AI Agents**: needs a genuinely autonomous agent whose every
  number is traceable; a checker tool is not an agent.
- **Seeker Mobile Apps** (added 4 Dec): native Android only; a web
  app cannot enter. Not an option.

The other open bounties are worse still, from their own listing pages:
MultiHopper needs ≥ $100,000 verified production volume to qualify
(the $5,000 is conditional on $2M aggregate volume); OOBE/Steve
Capital needs ≥ 20 USDC funded into an agent wallet, deployment on
Steve Capital, 30 days of Arena XP and X posts. Both need real users
and real money, not hours of code.

## 2. What judges look for, and where we stand

The listing's five criteria, scored honestly:

| Criterion (listing wording) | Our standing | Evidence |
|---|---|---|
| Usefulness: a real problem for a specific user; would someone use it next week? | Strong | The problem is the exact moment before a swap. Buy-impact answers the question people actually lose money on: can I sell it back? Live: $2,000 of BONK moves the price 2.32% (smoke 2026-12-05 19:02 UTC). |
| CoinGecko data at work: the data drives the product, and it's used well | Strong | Every number on the results page comes from CoinGecko (token, top pools by 24h volume, Token Info holders/authorities, search, SOL reference price). The v3 Onchain path with a key is implemented; the no-key GeckoTerminal path is the one live-verified. |
| Execution: it works end to end, and a judge can run it from the README | Strong, **once live** | Zero dependencies, `npm start`, README quick start. `npm test` 10/10, smoke SMOKE OK twice on 2026-12-05 UTC (18:45 and 19:02). The gap is only the missing live link (see §5). |
| Solana integration: meaningful use of Solana | Adequate, not maximal | Onchain data via JSON-RPC (authorities, supply, largest holders) as the fallback, plus CoinGecko onchain data for Solana pools. The listing explicitly allows "Solana onchain data" as the integration — no wallet or signing is required. We do not claim more than that. |
| Design and demo: clear UX and a clear 3-minute story | **Weakest — currently unproven** | UX is one input + one verdict, which fits the lens. But there is no video and no screenshots yet, so a judge cannot see the story without running it. This is the item that decides 1st vs 4th. |

## 3. The killer features (each one answers a judging risk)

1. **The v1 failure is fixed, with numbers.** In v1 the public Solana
   RPC rate-limited `getTokenLargestAccounts`, so every good token
   scored 59/100 "Incomplete" — exactly what a judge would hit on
   their first run. v2 reads holders and authorities from CoinGecko
   Token Info first (live-verified 2026-12-05 UTC). Fresh smoke
   19:02 UTC: USDC **90/100** (9,694,292 holders, top-10 39.55%),
   BONK **80/100** (1,015,128 holders, top-10 40.78%), Wrapped SOL
   **80/100** (top-10 59.51%), `unknown=[]` on all three.
2. **The established-token rule is principled, not a whitelist.**
   Pool age ≥ 90 days AND liquidity ≥ $1M AND holders ≥ 10,000 →
   mint/freeze authority deducts 0 (issuer-managed, e.g. USDC);
   miss any one and the full −25/−15 applies. No token is exempted
   by name. Unit tests cover both directions (established USDC-shape
   ≥ 80; young thin token with the same flags < 40).
3. **Buy impact is the money question.** $25/$100/$500/$2,000
   selector, `amount / (amount + reserve/2)` — the reserve/2
   correction was caught in review (full reserve understated impact
   ~2x) and is documented with its CLMM limitation in the README.
   The README says plainly where the estimate understates.
4. **Honesty is built in, not bolted on.** Unknown is capped at 59
   and labelled "Incomplete — cannot confirm safe", never "safe".
   Two sources disagreeing on authority → unknown, shown in the UI
   and used by the score (same adjudicated value both places —
   final-review fix, 2026-12-05). Errors are not cached; a search
   upstream failure is a 502, not an empty result. This directly
   answers the listing's disqualifier: "leaked keys or fabricated
   results take an entry out of the running."
5. **It runs from the README.** Zero dependencies, Node ≥ 18,
   `npm start`. No key, no wallet, no funds needed to try it.

## 4. What the listing explicitly rejects — and how we avoid each

- "Slides, mock-ups or a concept video without a working build" —
  working build, live-verified twice on 2026-12-05 UTC.
- "Projects that mention Coingecko but don't use the API in a
  meaningful way" — CoinGecko is the data core; the README's "How
  CoinGecko API is used" lists every endpoint.
- "A template, starter or Builder Kit recipe with a new skin" —
  built from scratch 2026-12-03, own scorer, own server, own UI.
- "Leaked API keys, fabricated results" — no key in the repo (see
  §6 checklist), no fabricated numbers anywhere; unknowns are shown.

## 5. What is still missing — and why it decides the prize

The code is submission-ready. The submission is not. Four items are
missing, all needing a browser / the user, none doable from this
machine:

1. **Public GitHub repo** — local repo ready (HEAD e6f4c5d + final
   fix, see §6), no remote. Connector `create_repository` → 403,
   `gh` CLI not logged in. Only way left: browser at
   github.com/new, Google sign-in as shanchenglong007@gmail.com,
   public repo `pre-swap-check`, then the two commands in
   PUSH_INSTRUCTIONS.md.
2. **Live demo link** — `render.yaml` + `Dockerfile` prepared,
   deploy needs a hosting login.
3. **Demo video ≤ 3 min** — script in DEMO_SCRIPT.md (2:45 target),
   `scripts/make-video.sh` assembles it from 5 real screenshots.
   **There is no mp4 in this repo.** An earlier "165s / 150s"
   claim was only a pipeline test on solid-colour test frames in
   /tmp, deleted afterwards; it is not a demo video and must never
   be described as one.
4. **2–4 screenshots in the README** — `screenshots/` holds only
   CAPTURE.md, 0 real images. This machine has no usable standalone
   browser; capture in a real browser once the app is live.

Without 1–4 the entry cannot be submitted at all, however good the
code is. With them, the entry is complete on every line of the
listing's "What to submit".

## 6. Final-review checklist (official list, item by item)

- [x] Live app or demo link — **NOT YET** (see §5.2; render.yaml +
      Dockerfile ready, not deployed).
- [x] Public GitHub repo — **NOT YET** (see §5.1).
- [x] Demo video ≤ 3 min — **NOT YET** (see §5.3; script + build
      script ready, no mp4 in repo).
- [x] README: setup steps — yes; `.env.example` (no real keys) —
      yes; "How Coingecko API is used" — yes; "How Solana is used" —
      yes; 2–4 screenshots/GIFs — **NOT YET** (see §5.4);
      "built from 1 Dec" — n/a, new project built 2026-12-03.
- [x] CoinGecko attribution wherever data is shown — yes ("Data:
      CoinGecko API" on the page; README attribution section).
- [x] LICENSE — MIT, `LICENSE` in repo root, copyright 2026 Shan
      Cheng Long.
- [x] render.yaml — Render free web service, `healthCheckPath:
      /api/health`, `NODE_VERSION 24`, no secrets in file.
- [x] Dockerfile — `node:24-alpine`, non-root `USER node`,
      `HEALTHCHECK` on `${PORT:-3000}/api/health`, `.dockerignore`
      present.
- [x] No secrets in repo — checked 2026-12-05: no API key, no
      `.env` file (`.env.example` has a placeholder only); server
      never logs keys or sends one to the browser; `/api/health`
      returns booleans only.
- [x] Tests — `npm test` 10/10 (2026-12-05, re-run after final
      fix); smoke SMOKE OK 2026-12-05 19:02–19:03 UTC.
- [ ] CoinGecko Analyst key — optional; claim by **12 Dec 2026,
      23:59 UTC** via the listing's access form. The v3 Onchain
      path is implemented but **not live-tested** without a key.
- [ ] Submit on Superteam Earn — not done; costs 1 credit
      (account has 3); needs the logged-in account + Google 2FA
      on the user's phone.

## 7. Risks a judge could still hit (stated, not hidden)

- **GeckoTerminal 429 bursts.** Public API intermittently 429s
  under repeated runs; mitigated by a 2s server-side gap, one
  retry, and 20s spacing in the smoke script — but a judge
  hammering refresh can still see a transient failure. The app
  then says Incomplete instead of inventing a score.
- **Pool age is a lower bound.** All three top pools report age
  218.8 days (created 2026-05-01 per GeckoTerminal) — that is
  the date the upstream reports, not necessarily the true
  on-chain creation date of a years-old pool. README says so.
- **Buy impact is an approximation for CLMM pools.** Most big
  SOL pools are concentrated-liquidity; half the nominal reserve
  is not the effective depth. README documents this and the
  formula's direction of error.
- **Solana integration is data-level.** If a judge weighs
  wallet/signing more heavily than onchain data, this is the
  weakest of the five criteria — but it is exactly what the
  listing allows, and the lens question ("could someone new to
  crypto use it without help?") argues against requiring a
  wallet for a pre-swap check.
