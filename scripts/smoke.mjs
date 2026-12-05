// Live smoke test: expects the server already running (npm start).
// Checks three real mints against live CoinGecko data and prints the verdict.
// v2: holder concentration now comes from CoinGecko Token Info (no key),
// so USDC / BONK / Wrapped SOL must all score a real verdict (>=80),
// not 59 "Incomplete". Usage: PORT=3000 node scripts/smoke.mjs
const base = `http://localhost:${process.env.PORT || 3000}`;
const mints = {
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  BONK: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  WSOL: 'So11111111111111111111111111111111111111112',
};
let failed = false;
for (const [name, mint] of Object.entries(mints)) {
  // GeckoTerminal's public API rate-limits bursts: space checks out,
  // otherwise a later mint can 429 and look like a product failure.
  if (name !== 'USDC') await new Promise((r) => setTimeout(r, 20_000));
  const res = await fetch(`${base}/api/check?mint=${mint}&amount=100`);
  const data = await res.json();
  console.log(`--- ${name} (${mint}) ---`);
  console.log(`HTTP ${res.status}  checkedAt=${data.checkedAt || 'n/a'}`);
  if (!res.ok || data.error) {
    console.log(`ERROR: ${data.error || res.status}`);
    failed = true;
    continue;
  }
  console.log(`token: ${data.token?.name} (${data.token?.symbol}) price=$${data.token?.priceUsd}`);
  console.log(`top pool: ${data.topPool?.name || 'n/a'} liquidity: $${data.topPool?.reserveUsd}  ageDays=${data.topPool?.poolAgeDays?.toFixed(1)} vol24h=$${data.topPool?.volume24hUsd} change24h=${data.topPool?.priceChange24hPct}% buys=${data.topPool?.buys24h} sells=${data.topPool?.sells24h}`);
  console.log(`holders: count=${data.tokenInfo?.holdersCount} top10=${data.tokenInfo?.top10Share} source=${data.solana?.holderSource} gtScore=${data.tokenInfo?.gtScore}`);
  console.log(`authority: mint=${data.tokenInfo?.mintAuthorityPresent} freeze=${data.tokenInfo?.freezeAuthorityPresent} source=${data.solana?.authoritySource} solana RPC available=${data.solana?.available}`);
  console.log(`buy $100 impact: ${data.buyImpactPct != null ? `${data.buyImpactPct.toFixed(4)}%` : 'unknown'}`);
  console.log(`risk: ${data.risk?.score}/100 — ${data.risk?.verdict}  unknown=[${(data.risk?.unknown || []).join(', ')}]`);
  console.log(`sources: ${(data.sources || []).map((s) => `${s.ok ? 'ok' : 'FAIL'}:${s.name}`).join(' | ')}`);
  if (!data.token?.priceUsd || !data.topPool) failed = true;
  if (data.tokenInfo?.top10Share == null) { console.log('FAIL: holder concentration still unknown'); failed = true; }
  if (data.risk?.incomplete) { console.log('FAIL: verdict is Incomplete, expected a real score'); failed = true; }
  if (data.risk?.score < 80) { console.log(`FAIL: expected score >=80 for ${name}, got ${data.risk?.score}`); failed = true; }
}
// Search by name must resolve BONK to its mint.
const search = await fetch(`${base}/api/search?q=BONK`);
const searchData = await search.json();
console.log(`--- search BONK --- HTTP ${search.status} results=${(searchData.results || []).length}`);
if (!searchData.results?.some((r) => r.mint === mints.BONK)) { console.log('FAIL: search did not return BONK mint'); failed = true; }
// Same mint, different buy amount must return that amount's impact,
// not the cached $100 one (cache key includes amount).
await new Promise((r) => setTimeout(r, 20_000));
const big = await fetch(`${base}/api/check?mint=${mints.BONK}&amount=2000`);
const bigData = await big.json();
console.log(`--- BONK amount=2000 --- HTTP ${big.status} buyAmountUsd=${bigData.buyAmountUsd} buyImpactPct=${bigData.buyImpactPct}`);
if (bigData.buyAmountUsd !== 2000 || bigData.buyImpactPct == null || bigData.buyImpactPct < 2.0 || bigData.buyImpactPct > 2.6) { console.log('FAIL: amount=2000 did not return its own impact (~2.32%)'); failed = true; }
// Invalid mint must be rejected, not scored.
const bad = await fetch(`${base}/api/check?mint=not-a-mint`);
console.log(`--- invalid mint --- HTTP ${bad.status} (expect 400)`);
if (bad.status !== 400) failed = true;
if (failed) { console.error('SMOKE FAILED'); process.exit(1); }
console.log('SMOKE OK');
