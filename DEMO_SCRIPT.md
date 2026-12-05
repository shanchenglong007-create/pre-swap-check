# Demo script — 3 minutes max

Status: **demo video built 2026-12-05 20:11 UTC — `demo.mp4`, 150.0s,
1280x720, h264, from the 5 real screenshots** (captured 20:03–20:08
UTC from the live demo; captions verified against the frames: USDC
90/100, BONK 80/100, holders 40.8%, $2,000 about 2.3%). The mp4 is
local only — upload to YouTube/Loom/X for a public link is still
pending (needs a logged-in browser session). The earlier 150s / 165s
figures were pipeline tests on solid-colour frames in /tmp, not a
recording of this app; they were deleted and are not this video.

Record the screen with voiceover. No face, no personal account needed.
Target: 2:45, not 3:00 — the checks below are live queries and
any one can stall for seconds. Keep 15 seconds of slack. The video can
also be built without a screen recorder: capture the screenshots in
`screenshots/CAPTURE.md`, then run `./scripts/make-video.sh` — it
assembles the same five sections in the same order with captions at
2:30 (2:45 if the optional low-score frame is captured). The two
versions tell the same story in the same order; the voiceover version
adds two live checks the stills cannot show (invalid address, and a
low-score token picked live). Either way, the frames must be the real
app, live data, never a mockup.

## 0:00–0:20 — The problem
Show the empty page.
> "Before you swap into a Solana token, you usually have to open three
> explorers and guess what the numbers mean. This is Pre-swap Check:
> paste a mint address — or just type the name — get one
> plain-language answer."

## 0:20–0:50 — USDC
Click the USDC example button. Wait for the result.
> "USDC. Price about a dollar. The most-traded pool is SOL/USDC,
> about $13 million in it, 218 days old, 9.7 million holders, top ten
> hold about 40 percent. 90 out of 100 — Looks OK. The mint and freeze
> authority are still there, and that is fine here: USDC is an
> established token, so the app treats that as issuer-managed and
> does not punish it. A new token with the same authorities would
> lose 40 points."

## 0:50–1:25 — BONK, and what the score means
Click the BONK example button.
> "BONK. Smaller pool, about $170k, same pool age, one million
> holders, top ten hold 41 percent. Mint and freeze are revoked.
> 80 out of 100 — Looks OK. Every deduction is listed with its
> reason — liquidity, pool age, authorities, holders, sell pressure.
> Nothing is a black box."

## 1:25–1:55 — The part people actually lose money on
Switch the buy amount to $2,000 on BONK. Wait for the impact to
recompute (it is instant — no new network call).
> "Now the question that matters: if I buy two thousand dollars of
> BONK, can I sell it back? The app estimates the price impact from
> the pool reserve — about two percent on the way in, about the same
> on the way out. On a thin pool that number is where people get
> stuck."

## 1:55–2:10 — Handoff
Click "Open on Jupiter", then "Copy summary". Then type "BONK" in
the search box and pick the result — no mint address needed.
> "One click opens the swap on Jupiter, or copies the whole verdict
> in plain English to send to a friend. And you do not need a mint
> address at all — type the name, pick the pool."

## 2:10–2:20 — Guardrails
Paste an invalid address such as `not-a-mint` and show the
rejection.
> "An invalid address is rejected outright, not scored. And if an
> API fails, the section says unknown — the app never invents a
> number. Inventing numbers would disqualify an entry, so unknown
> is built in, not bolted on."

## 2:20–2:35 — The counterexample: a token that scores low
Pick a real thin-pool token live at recording time — use the in-app
search for a pool with under $10k liquidity (the GRAM/USDC pool
cited in the README is one candidate, or any pool the search turns
up). Run the check, show the low score and the reasons.
> "And this is what the tool is for. [Name the score and the top
> reasons on screen.] Thin liquidity, a day-old pool, mint authority
> still there — the score says so before any money moves. Do not
> name the token a scam on the basis of this tool alone."
After recording, write the real mint, score and reasons into this
script and into `screenshots/CAPTURE.md`, and capture the frame as
`06-low-score.png` so the silent video can include it. **Do not
write a mint or a score here before recording it.**

## 2:35–2:45 — How it works
Show the README sections "How CoinGecko API is used" and
"How Solana is used", then the repo.
> "CoinGecko API drives the token, pool, holder and search data;
> Solana RPC is the fallback for authorities and holders. Node,
> zero dependencies, README has the setup. Links are in the
> submission."

## Recording checklist
- [ ] App running against live data (not fixtures).
- [ ] Show the checked-at timestamp and the sources list on screen.
- [ ] Keep it under 3:00; upload to YouTube / Loom / X as an
      unlisted-or-public link anyone with the link can view.
- [ ] Do not show any API key on screen at any point.
- [ ] Do not name a token a scam on the basis of this tool alone.
- [ ] Low-score segment recorded live; real mint/score written back
      into this script and CAPTURE.md afterwards.
