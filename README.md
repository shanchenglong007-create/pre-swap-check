# Pre-swap Check — Solana token safety in plain language

Paste a Solana token mint address. Get liquidity, pool age, mint / freeze
authority, holder concentration and sell pressure — in plain language,
before you buy. A score out of 100, every deduction explained, and
"unknown" is never shown as safe.

Built from scratch on 3 December 2026 for the Superteam Earn **Long Tail**
hackathon, **Consumer Apps** track (build window 1–15 Dec 2026). It is a
new project, not an existing project with a new feature.

- Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
- Idea implemented: the listing's own idea #1, "Pre-swap token check"
- Track lens: could someone new to crypto use it without help? One input,
  one button, one verdict in plain language.

## Demo

Live demo: https://haru-node.duckdns.org:10444/ — hosted on our own
Japan server (systemd service, nginx TLS on port 10444). Verified
2026-12-05 19:39 UTC: homepage HTTP 200, `/api/health` ok, live USDC
check returns real data (9,694,376 holders, top-10 39.56%, top-pool
liquidity $13.16M, pool age 218.8 days; deployment check scored USDC
90/100 with no unknown core checks). Render was abandoned: its free
tier requires a card for identity verification, so no card was added
and no Render service was created.
Run it locally in 30 seconds (below), then try USDC
`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, Wrapped SOL
`So11111111111111111111111111111111111111112`, or BONK
`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`.

Demo video (up to 3 minutes): _not recorded yet — script in
[DEMO_SCRIPT.md](DEMO_SCRIPT.md), build it with
`./scripts/make-video.sh` once the 5 screenshots exist (the script was
verified on test frames; it refuses to run without real frames)._

Screenshots: _not captured yet — the 5 shots are defined in
[screenshots/CAPTURE.md](screenshots/CAPTURE.md); this machine has no
usable standalone browser (see that file for why and how). The shots
are: (1) empty state, (2) USDC result, (3) BONK result, (4) BONK with
a $2,000 buy amount showing the price impact, (5) the scoring table
from this README (what makes a thin pool score low)._

## Quick start

Requires Node.js 18+ (tested on Node 24.22.1). No dependencies — no
`npm install` needed.

```bash
cp .env.example .env   # optional; only needed for a CoinGecko API key
npm start              # serves http://localhost:3000
```

Then open http://localhost:3000, paste a mint address, press Check.

```bash
npm test               # 10 unit tests for the risk scorer
node scripts/smoke.mjs # live smoke test against the running server
```

## What changed in v2 (2026-12-05 UTC)

The v1 weakness was holder concentration: the public Solana RPC
rate-limited `getTokenLargestAccounts`, so every good token scored
59/100 "Incomplete". v2 fixes it with a different CoinGecko source
(see below) and adds three features judges of the Consumer track
asked for in spirit — search by name, buy-amount price impact, and a
handoff to actually swap:

- **Holders from CoinGecko, not Solana RPC.** `GET /api/v2/networks/
  solana/tokens/{mint}/info` (GeckoTerminal, no key) returns holder
  count, top-10 / 11–20 / 21–40 / rest distribution, mint and freeze
  authority, and a GT score. Live-verified 2026-12-05 UTC: USDC
  9,694,121 holders, top-10 39.54%; BONK 1,015,128 holders, top-10
  40.78%; Wrapped SOL 4,355,643 holders, top-10 59.51%. The Solana RPC
  is now only a fallback; a check is "Incomplete" only when *both*
  sources fail to answer.
- **Established tokens are not punished for having an issuer.**
  If a token has pool age ≥ 90 days, top-pool liquidity ≥ $1M and
  ≥ 10,000 holders, mint/freeze authority still existing is treated
  as issuer-managed (USDC keeps mint/freeze so Circle can freeze
  stolen funds) and deducts 0, with the reason shown. Any token
  missing one of the three still loses −25/−15. No token is exempted
  by name — the rule is the same three numbers for every mint.
- **Buy-amount price impact.** Pick $25 / $100 / $500 / $2,000 before
  or after a check; the app estimates how much that buy moves the
  price (`amount / (amount + reserve / 2)`, constant-product estimate,
  labelled as an estimate, not a swap quote) and shows the same for
  selling back. A token you cannot exit is the real risk.
- **Search by name** (`/api/search`, GeckoTerminal pool search) so a
  newcomer can type "BONK" instead of pasting a mint, plus **Open on
  Jupiter**, **Copy plain-English summary**, Solscan and CoinGecko
  links, and a shareable `?mint=…&amount=…` link that auto-runs the
  check.
- **Upstream rate-limit handling.** GeckoTerminal rate-limits bursts;
  the server spaces its own GeckoTerminal calls ≥ 2s apart (capping
  the whole app at ~30/min, the public limit) and retries a 429 or a
  timeout once; per-IP checks are capped at 10/min. The smoke script
  spaces checks 20s apart. Repeated rapid re-runs can still hit the
  public per-minute limit — the app then says so instead of inventing
  a score.

## How CoinGecko API is used

CoinGecko API data is the core of the product — every number on the
results page comes from it (or from Solana, see below):

- **Token data** — name, symbol, decimals, price (USD), market cap, FDV,
  24h volume, total supply.
- **Top pools** — the most-traded pool for the token (ranked by 24h
  volume, not reserve — see note below), its reserve in USD (liquidity),
  24h volume, 24h price change, pool creation date (pool age), and 24h
  buys vs sells (sell pressure).
- **Token info (holders & authorities, v2)** — holder count and
  top-10 / 11–20 / 21–40 / rest distribution, mint and freeze
  authority, and GT score, from GeckoTerminal
  `/api/v2/networks/solana/tokens/{mint}/info` (no key). This is the
  primary source for holder concentration and authorities; the Solana
  RPC is the fallback. Live-verified 2026-12-05 UTC (see "Verification").
- **Search by name** — GeckoTerminal `/api/v2/search/pools?query=…
  &network=solana`, live-verified 2026-12-05 UTC (BONK → 5 results).
- **SOL reference price** — CoinGecko simple price, no key required.

Two CoinGecko paths, chosen at runtime:

1. **With `COINGECKO_API_KEY` set** — CoinGecko API v3 Onchain endpoints
   (`/onchain/networks/solana/tokens/{mint}` and `.../pools`), with
   `x-cg-demo-api-key` (or `x-cg-pro-api-key` if `COINGECKO_API_BASE` is
   the Pro base). This path is implemented from the CoinGecko docs and
   was **not live-tested here** — the v3 onchain endpoints returned
   `401 "Requests without API key are not allowed for this endpoint"`
   without a key, and no key was available to this build. Claim the free
   hackathon Analyst key via the access form on the listing (deadline
   12 Dec 2026, 23:59 UTC) to use it.
2. **Without a key (default)** — CoinGecko's **GeckoTerminal API**
   (`api.geckoterminal.com/api/v2/networks/solana/tokens/{mint}` and
   `.../pools`), which needs no key and was **live-verified from the
   build machine on 2026-12-03** (USDC and BONK token + pools returned
   live data). GeckoTerminal is CoinGecko's own onchain/DEX data
   service, same company and same JSON:API shape as the v3 Onchain
   endpoints; the UI names the source actually used on every check.

Attribution: "Data: CoinGecko API" is shown on the page wherever data is
shown, per the CoinGecko attribution guide.

Note on pool ranking: pools are ranked by 24h volume, not reserve.
Verified 2026-12-03: ranking by reserve picks a 2-day-old GRAM/USDC
pool reporting a $9.1B reserve, while the most-traded SOL/USDC pool has
a $17.7M reserve and $87M 24h volume. Volume picks the pool people
actually trade in.

## How Solana is used

Solana onchain data, via JSON-RPC (`SOLANA_RPC_URL`, default the public
`https://api.mainnet-beta.solana.com`). Since v2 it is the **fallback**
for holder concentration and authorities — CoinGecko Token Info answers
first, and the RPC is only consulted when it does not:

- `getAccountInfo` (jsonParsed) — mint authority and freeze authority
  on the mint account. Revoked = good; still present = the creator can
  mint more / freeze accounts.
- `getTokenSupply` — total supply.
- `getTokenLargestAccounts` — top-10 holder share (holder concentration).

Each RPC call is independent: if one is rate-limited, the others still
report. A failed call is shown as **unknown**, never as safe — and if
mint/freeze authority, liquidity or holder concentration is unknown
from *both* CoinGecko and Solana, the score is capped at 59 and the
verdict becomes "Incomplete check — cannot confirm safe".

**Live-verification limit (honest):** the public Solana RPC was
flaky from the build machine — a direct curl timed out at 60s, and in
smoke runs `getTokenLargestAccounts` returned "Too many requests for a
specific RPC call". That is exactly why v2 reads holders and
authorities from CoinGecko first. The app never invents a value when
an upstream is unavailable.

## Scoring (transparent, in `lib/risk.js`)

Start at 100. Deductions, each shown with its reason:

| Check | Deduction |
|---|---|
| Top-pool liquidity < $10k / < $50k / < $250k | −30 / −20 / −10 |
| Pool age < 1 day / < 7 days | −20 / −10 |
| Mint authority still exists (unless established, see below) | −25 |
| Freeze authority still exists (unless established, see below) | −15 |
| Top-10 holders > 50% / > 30% of supply | −20 / −10 |
| Sells > 65% / > 60% of 24h trades | −15 / −8 |
| 24h volume < 5% of pool liquidity (dead pool) | −10 |
| Price down > 30% in 24h | −10 |
| A core check could not run (both sources) | score capped at 59, verdict "Incomplete" |

**Established-token rule:** a token is "established" when pool age
≥ 90 days **and** top-pool liquidity ≥ $1M **and** holders ≥ 10,000.
For established tokens, mint/freeze authority still existing deducts
0 (issuer-managed, e.g. USDC) and the reason is shown. Missing any one
of the three, the old −25/−15 applies. No token is exempted by name:
the rule is the same three numbers for every mint, and there is no
name whitelist anywhere in the code.

**Buy impact (not a deduction):** for a chosen buy amount,
`amount / (amount + top-pool reserve / 2)` is shown as an estimated
price move for buying and for selling the same amount back — labelled
as a constant-product estimate, never as a swap quote. The reserve is
halved because the reported pool reserve is both sides of the pair
and the side you buy into holds about half; using the full reserve
would understate the impact by ~2x. Convention note: the formula is
`amount / (amount + reserve/2)`, the realised execution-vs-spot move,
not the textbook `amount / (reserve/2)` — for a $2,000 buy into a
$10k pool that is 28.6% vs 40%, so large buys into thin pools are
still understated. It is also an approximation for concentrated-
liquidity pools (most big SOL pools are Orca/Raydium CLMM), where
half the nominal reserve is not the effective depth.

Verdicts: ≥80 Looks OK (still DYOR) · 60–79 Caution · 40–59 High risk ·
<40 Very high risk · incomplete if a core check is missing.

## Verification (what was actually run)

- `npm test` — 10/10 pass (2026-12-05 UTC), including 6 new v2 tests:
  established-token authority exemption, young thin token still
  penalised, BONK-shaped token scores 80, all three established
  conditions required, buy-impact math (with the reserve/2 correction
  — see below).
- `node scripts/smoke.mjs` against a locally running server, live
  data, 2026-12-05 18:45–18:46 UTC (SMOKE OK, exit 0):
  - USDC — HTTP 200, top pool SOL/USDC, liquidity $13,181,759,
    pool age 218.8 days, 24h volume $238,856,257, 24h change 0.00%,
    buys 132,546 / sells 120,547, holders 9,694,121, top-10 39.54%,
    mint and freeze present (established → 0 deduction), buy $100
    impact 0.0015%. Verdict: **90/100, "Looks OK"**, unknown=[].
  - BONK — HTTP 200, top pool Bonk/SOL, liquidity $168,111, pool
    age 218.8 days, 24h volume $867,145, 24h change −13.28%,
    buys 11,799 / sells 13,949, holders 1,015,128, top-10 40.78%,
    mint and freeze revoked, buy $100 impact 0.1188%, buy $2,000
    impact 2.3241%. Verdict: **80/100, "Looks OK"**, unknown=[].
  - Wrapped SOL — HTTP 200, top pool SOL/USDC, liquidity
    $13,181,759, pool age 218.8 days, 24h volume $238,856,257,
    24h change −10.99%, buys 120,547 / sells 132,546, holders
    4,355,643, top-10 59.51% (−20), mint and freeze revoked, buy
    $100 impact 0.0015%. Verdict: **80/100, "Looks OK"**,
    unknown=[].
  - Search "BONK" — HTTP 200, 5 results, first is the BONK mint.
  - BONK with amount=2000 — returns its own impact (2.3241%), not
    the cached $100 value (cache key includes the amount).
  - Invalid mint — HTTP 400, rejected, not scored.
- Re-run 2026-12-05 19:02–19:03 UTC (final review, SMOKE OK, exit 0):
  same verdicts — USDC 90/100 (liquidity $13,234,508, holders
  9,694,292, top-10 39.55%), BONK 80/100 (liquidity $168,709,
  top-10 40.78%, buy $2,000 impact 2.316%), WSOL 80/100 (top-10
  59.51%); search "BONK" 5 results; invalid mint HTTP 400. The
  Solana RPC again rate-limited `getTokenLargestAccounts` on the
  USDC check ("Too many requests for a specific RPC call") and
  the check still scored 90 — CoinGecko Token Info covered it,
  which is the v2 design point.
- Live deployment verified 2026-12-05 19:39 UTC against
  https://haru-node.duckdns.org:10444/ : homepage HTTP 200,
  `/api/health` `{"ok":true}`, live USDC check returns real data
  (holders 9,694,376, top-10 39.56%, top-pool SOL/USDC liquidity
  $13,160,479, pool age 218.8 days, 24h volume $235,807,307). The
  public Solana RPC again rate-limited `getTokenLargestAccounts`
  on this check and the check still worked — CoinGecko Token Info
  covered it, which is the v2 design point.
- Pool-age note: all three top pools report age 218.8 days
  (created 2026-05-01 per GeckoTerminal). That is the date
  GeckoTerminal reports, not necessarily the true on-chain creation
  date of a years-old pool like SOL/USDC — treat pool age as a
  lower bound from the upstream, shown as reported.
- Buy-impact correction (2026-12-05 UTC, reviewer A): the first v2
  formula used the full pool reserve, understating impact ~2x. The
  reported reserve is both sides of the pair; the side you buy
  into holds about half, so the formula is now
  `amount / (amount + reserve/2)`. The numbers above are after
  the correction.
- Rate-limit note: GeckoTerminal's public API intermittently 429s
  under repeated runs — in three smoke runs on 2026-12-05 UTC, one
  check each time failed transiently (WSOL info, then USDC token,
  then BONK info) and passed on retry after 30–60s. The server
  spaces its own GeckoTerminal calls ≥ 2s apart and retries a 429
  once; the smoke script waits 20s between mints. When an upstream
  fails, the app says Incomplete instead of inventing a score.
- No keys, no wallet, no funds were used. No submission was made.

## Environment

See `.env.example`. Only `COINGECKO_API_KEY` is sensitive; never commit
a real `.env`. The server never logs keys and never sends a key to the
browser.

## Screenshots

Captured 2026-12-05 20:03–20:08 UTC from the live demo
https://haru-node.duckdns.org:10444/ with headless Google Chrome 158
+ puppeteer-core (installed for this capture; see
`screenshots/CAPTURE.md` for how). All 5 frames are 1280px wide, real
renders of the running app — no mockups. Numbers as shown on the day:
USDC 90/100 (top-pool liquidity $13.36M, Top-10 39.1%, 9,694,949
holders, pool age 218.8 days); BONK 80/100 (liquidity $169.8K, Top-10
40.8%, 1,015,128 holders, 218.8 days); BONK $2,000 buy/sell impact
about 2.30%. (Live data drifts slightly run to run; the figures in the
frames are the ones the app returned at capture time. The first BONK
attempt capped at 59 because CoinGecko Token Info answered 429 at
that moment; it was re-shot minutes later at 80/100 once the limit
cleared — the capped frame was discarded, not kept.)

![Empty state](screenshots/01-empty.png)
![USDC result, 90/100](screenshots/02-usdc.png)
![BONK result, 80/100](screenshots/03-bonk.png)
![BONK with a $2,000 buy amount, about 2.30% impact](screenshots/04-buy-2000.png)
![Scoring table from this README](screenshots/05-how-it-works.png)

Demo video: `demo.mp4` (150.0s, 1280x720) built from these 5 frames
with `./scripts/make-video.sh` on 2026-12-05 20:11 UTC; upload to
YouTube/Loom/X pending (needs a logged-in browser session).

## Licence

MIT.
