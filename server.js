// Pre-swap token check — zero-dependency Node server (Node >= 18).
// Serves the UI and proxies the data APIs so no key ever reaches the browser.
//
// Data flow (all live, nothing fabricated — if an upstream fails, that
// section is reported as "unknown", never filled in with made-up numbers):
//  1. CoinGecko API — token + top pools.
//     - If COINGECKO_API_KEY is set: CoinGecko API v3 Onchain endpoints
//       (api.coingecko.com/api/v3/onchain/... or the Pro base from env).
//       NOTE: this key path is implemented from the CoinGecko docs and was
//       NOT live-tested here — the v3 onchain endpoints returned 401
//       without a key, and no key was available to this build.
//     - Without a key: CoinGecko's GeckoTerminal API
//       (api.geckoterminal.com/api/v2/...), which needs no key and was
//       live-verified from this machine on 2026-12-03 (USDC token + pools).
//     - CoinGecko simple price (no key) is used only as a SOL reference.
//  2. Solana JSON-RPC — mint/freeze authority, supply, largest holders.
//     Default: https://api.mainnet-beta.solana.com (SOLANA_RPC_URL to change).
//     NOTE: this path is partially live-verified — in smoke runs
//     getAccountInfo and getTokenSupply succeeded, while
//     getTokenLargestAccounts was rate-limited (429) on the public
//     endpoint. The app treats an RPC failure as "unknown", never
//     as "safe".
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreCheck, buyImpactPct, adjudicateAuthority } from './lib/risk.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

// --- tiny .env loader (no dependency) ---
for (const name of ['.env']) {
  const p = path.join(__dirname, name);
  if (!existsSync(p)) continue;
  const text = await readFile(p, 'utf8');
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const PORT = Number(process.env.PORT || 3000);
const CG_KEY = (process.env.COINGECKO_API_KEY || '').trim();
const CG_BASE = (process.env.COINGECKO_API_BASE || 'https://api.coingecko.com/api/v3').replace(/\/$/, '');
const CG_IS_PRO = CG_BASE.includes('pro-api');
const DEFAULT_SOLANA_RPC = 'https://api.mainnet-beta.solana.com';
const SOLANA_RPC = process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC;
// Never log or return the full RPC URL: a dedicated endpoint often
// carries an API key in its query string, and /api/health is public.
const SOLANA_RPC_IS_CUSTOM = SOLANA_RPC !== DEFAULT_SOLANA_RPC;
const CACHE_TTL_MS = 60_000;
const cache = new Map();

// --- helpers ---
// GeckoTerminal rate-limits bursts: several checks in a few seconds
// (token + pools + info per check) can 429 the later calls, which used
// to turn a good token into "Incomplete". Serialize GeckoTerminal calls
// with a minimum gap and retry a 429 once after a short backoff.
let lastGeckoCallAt = 0;
// 2s between GeckoTerminal calls: the public limit is ~30/min and the
// server serialises ALL Gecko calls globally, so 2s caps the whole
// app at 30/min even under concurrent checks.
const GECKO_MIN_GAP_MS = 2000;
async function fetchJson(url, { timeoutMs = 10_000, headers = {} } = {}) {
  const isGecko = url.includes('geckoterminal.com');
  if (isGecko) {
    const wait = GECKO_MIN_GAP_MS - (Date.now() - lastGeckoCallAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastGeckoCallAt = Date.now();
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: ctrl.signal });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* keep null */ }
      if (res.status === 429 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      return { ok: res.ok, status: res.status, json, text: text.slice(0, 500) };
    } catch (err) {
      // A timeout / network error gets the same one retry as a 429.
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      return { ok: false, status: 0, json: null, error: String(err?.message || err) };
    } finally {
      clearTimeout(t);
    }
  }
  return { ok: false, status: 429, json: null, error: 'Rate limited by upstream after retry' };
}

async function rpc(method, params, timeoutMs = 8_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(SOLANA_RPC, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: ctrl.signal,
    });
    const json = await res.json();
    return { ok: res.ok && !json.error, json };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  } finally {
    clearTimeout(t);
  }
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function isValidMint(mint) {
  if (typeof mint !== 'string' || mint.length < 32 || mint.length > 44) return false;
  if (![...mint].every((c) => BASE58.includes(c))) return false;
  // Decode base58 and require exactly 32 bytes (a Solana mint address).
  let bytes = [0];
  for (const ch of mint) {
    let carry = BASE58.indexOf(ch);
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * 58;
      bytes[i] = carry % 256;
      carry = Math.floor(carry / 256);
    }
    while (carry > 0) { bytes.push(carry % 256); carry = Math.floor(carry / 256); }
  }
  let leading = 0;
  for (const ch of mint) { if (ch === '1') leading++; else break; }
  return leading + bytes.length === 32;
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Normalise a CoinGecko v3 Onchain / GeckoTerminal token+pools payload.
function normaliseOnchain(tokenJson, poolsJson) {
  const t = tokenJson?.data?.attributes || null;
  if (!t) return null;
  const pools = (poolsJson?.data || [])
    .map((p) => {
      const a = p.attributes || {};
      const buys = num(a.transactions?.h24?.buys);
      const sells = num(a.transactions?.h24?.sells);
      return {
        address: a.address || p.id?.split('_').pop() || null,
        dex: a.dex_id || null,
        name: a.name || null,
        // Base token of the pool, if the API reports it.
        baseTokenMint: p.relationships?.base_token?.data?.id?.split('_').pop() || null,
        reserveUsd: num(a.reserve_in_usd),
        volume24hUsd: num(a.volume_usd?.h24),
        priceChange24hPct: num(a.price_change_percentage?.h24),
        poolCreatedAt: a.pool_created_at || null,
        buys24h: buys,
        sells24h: sells,
      };
    })
    // Rank by 24h trading volume, NOT by reserve: GeckoTerminal's
    // reserve_in_usd can be absurdly large for brand-new pools
    // (verified 2026-12-03: a 2-day-old GRAM/USDC pool reported a
    // $9.1B reserve while the most-traded SOL/USDC pool had $17.7M).
    // Volume picks the pool people actually trade in.
    .filter((p) => p.volume24hUsd != null || p.reserveUsd != null)
    .sort((a, b) => (b.volume24hUsd || 0) - (a.volume24hUsd || 0) || (b.reserveUsd || 0) - (a.reserveUsd || 0));
  return {
    name: t.name || null,
    symbol: t.symbol || null,
    decimals: num(t.decimals),
    priceUsd: num(t.price_usd),
    fdvUsd: num(t.fdv_usd),
    marketCapUsd: num(t.market_cap_usd),
    volume24hUsd: num(t.volume_usd?.h24),
    totalSupply: num(t.normalized_total_supply ?? t.total_supply),
    imageUrl: t.image_url || null,
    topPools: pools.slice(0, 5),
  };
}

// Parse a CoinGecko Token Info payload (v3 Onchain /info or the
// GeckoTerminal /info endpoint, same JSON:API shape, no key needed on
// GeckoTerminal). Live-verified 2026-12-05 UTC: USDC, BONK and Wrapped SOL
// all return holders.count, holders.distribution_percentage
// (top_10 / 11_20 / 21_40 / rest, percent strings), mint_authority and
// freeze_authority ("yes"/"no"), gt_score and coingecko_coin_id.
// This is the primary source for holder concentration and authority:
// the Solana RPC getTokenLargestAccounts is rate-limited (429) on the
// public endpoint, and this endpoint is not. The v3 /top_holders
// endpoint is Analyst-plan only and is deliberately NOT used here.
function parseTokenInfo(infoJson) {
  const a = infoJson?.data?.attributes || null;
  if (!a) return null;
  const dist = a.holders?.distribution_percentage || null;
  // distribution_percentage.top_10 is documented as a percent string
  // ("37.3033"), but accept a 0..1 fraction too so a format change
  // cannot silently shrink the share 100x; anything outside 0..1 is
  // treated as unknown, never as a clean bill of health.
  const rawTop10 = dist?.top_10 != null ? num(dist.top_10) : null;
  const top10 = rawTop10 == null ? null : rawTop10 > 1 ? rawTop10 / 100 : rawTop10;
  const yesNo = (v) => (v === 'yes' ? true : v === 'no' ? false : null);
  return {
    holdersCount: num(a.holders?.count),
    top10Share: top10 != null && Number.isFinite(top10) && top10 >= 0 && top10 <= 1 ? top10 : null,
    top10Label: top10 != null && Number.isFinite(top10) && top10 >= 0 && top10 <= 1 ? `${(top10 * 100).toFixed(2)}%` : null,
    holdersUpdatedAt: a.holders?.last_updated || null,
    mintAuthorityPresent: yesNo(a.mint_authority),
    freezeAuthorityPresent: yesNo(a.freeze_authority),
    gtScore: num(a.gt_score),
    isHoneypot: a.is_honeypot ?? null,
    coingeckoCoinId: a.coingecko_coin_id || null,
    developerHoldingPct: num(a.developer_holding_percentage),
  };
}

async function checkMint(mint, buyAmountUsd = null) {
  // Cache key includes the buy amount: the cached response carries
  // buyAmountUsd/buyImpactPct for that amount, and returning a $100
  // impact for a $2,000 query would be wrong.
  const cacheKey = `${mint}:${buyAmountUsd ?? ''}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.data;

  const sources = [];
  let onchain = null;
  let onchainSource = null;

  // 1) CoinGecko v3 Onchain — only when a key is configured.
  if (CG_KEY) {
    const headers = CG_IS_PRO
      ? { 'x-cg-pro-api-key': CG_KEY }
      : { 'x-cg-demo-api-key': CG_KEY };
    const [tok, pools] = await Promise.all([
      fetchJson(`${CG_BASE}/onchain/networks/solana/tokens/${mint}`, { headers }),
      fetchJson(`${CG_BASE}/onchain/networks/solana/tokens/${mint}/pools`, { headers }),
    ]);
    const parsed = normaliseOnchain(tok.json, pools.json);
    if (parsed) {
      onchain = parsed;
      onchainSource = 'CoinGecko API v3 Onchain (key)';
      sources.push({ name: onchainSource, ok: true });
    } else {
      sources.push({ name: 'CoinGecko API v3 Onchain (key)', ok: false, status: tok.status, detail: tok.json?.status?.error_message || tok.error || tok.text || 'no token data' });
    }
  }

  // 2) GeckoTerminal (CoinGecko's onchain/DEX data API, no key needed).
  if (!onchain) {
    const [tok, pools] = await Promise.all([
      fetchJson(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}`),
      fetchJson(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/pools`),
    ]);
    const parsed = normaliseOnchain(tok.json, pools.json);
    if (parsed) {
      onchain = parsed;
      onchainSource = 'CoinGecko GeckoTerminal API (no key)';
      sources.push({ name: onchainSource, ok: true });
    } else {
      sources.push({ name: 'CoinGecko GeckoTerminal API (no key)', ok: false, status: tok.status, detail: tok.json?.errors?.[0]?.detail || tok.error || tok.text || 'no token data' });
    }
  }

  if (!onchain) {
    const data = { mint, checkedAt: new Date().toISOString(), sources, error: 'No live token data. CoinGecko returned no usable token or pools for this mint — it may not exist on Solana, or the API is rate-limiting. Nothing was invented to fill the gap.' };
    // Errors are NOT cached: a transient 429 that produced "no data"
    // must not stick for a minute (a retry 30–60s later should pass).
    return data;
  }

  // 2b) CoinGecko Token Info — holder concentration + authority,
  // no key needed on GeckoTerminal. This is the primary source for
  // both fields; the Solana RPC below is only a fallback.
  let tokenInfo = null;
  let tokenInfoSource = null;
  const infoRes = await fetchJson(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/info`);
  const parsedInfo = parseTokenInfo(infoRes.json);
  if (parsedInfo) {
    tokenInfo = parsedInfo;
    tokenInfoSource = 'CoinGecko GeckoTerminal Token Info (no key)';
    sources.push({ name: tokenInfoSource, ok: true });
  } else {
    sources.push({ name: 'CoinGecko GeckoTerminal Token Info (no key)', ok: false, status: infoRes.status, detail: infoRes.error || infoRes.text || 'no token info' });
  }

  // 3) Solana RPC — authority, supply, largest holders. Each call is
  // independent: if one is rate-limited, the others still report.
  // Failures = unknown for that field only.
  const solana = { available: false, mintAuthority: null, freezeAuthority: null, mintAuthorityRevoked: null, freezeAuthorityRevoked: null, supply: null, top10Share: null, error: null };
  const [info, supply, largest] = await Promise.all([
    rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }]),
    rpc('getTokenSupply', [mint]),
    rpc('getTokenLargestAccounts', [mint]),
  ]);
  const rpcErrors = [];
  if (info.ok) {
    const parsedInfo = info.json?.result?.value?.data?.parsed?.info || null;
    solana.mintAuthority = parsedInfo ? (parsedInfo.mintAuthority ?? null) : null;
    solana.freezeAuthority = parsedInfo ? (parsedInfo.freezeAuthority ?? null) : null;
    // null = revoked/absent, a string = present, undefined/non-standard =
    // unknown (never "present" by default).
    solana.mintAuthorityRevoked = parsedInfo ? (parsedInfo.mintAuthority === null ? true : parsedInfo.mintAuthority == null ? null : false) : null;
    solana.freezeAuthorityRevoked = parsedInfo ? (parsedInfo.freezeAuthority === null ? true : parsedInfo.freezeAuthority == null ? null : false) : null;
    solana.available = true;
  } else {
    rpcErrors.push(`getAccountInfo: ${info.json?.error?.message || info.error || 'failed'}`);
  }
  if (supply.ok) {
    solana.supply = num(supply.json?.result?.value?.uiAmountString);
    solana.available = true;
  } else {
    rpcErrors.push(`getTokenSupply: ${supply.json?.error?.message || supply.error || 'failed'}`);
  }
  if (largest.ok) {
    const accounts = largest.json?.result?.value || [];
    const supplyForShare = solana.supply ?? num(supply.json?.result?.value?.uiAmountString);
    if (supplyForShare && accounts.length) {
      const top10 = accounts.slice(0, 10).reduce((s, a) => s + (num(a.uiAmountString) || 0), 0);
      solana.top10Share = top10 / supplyForShare;
    }
    solana.available = true;
  } else {
    rpcErrors.push(`getTokenLargestAccounts: ${largest.json?.error?.message || largest.error || 'failed'}`);
  }
  if (rpcErrors.length) {
    solana.error = rpcErrors.join('; ');
    sources.push({ name: 'Solana JSON-RPC', ok: solana.available, detail: solana.error });
  } else {
    sources.push({ name: 'Solana JSON-RPC', ok: true });
  }

  // 4) SOL reference price (CoinGecko simple price, no key).
  let solPriceUsd = null;
  const sol = await fetchJson('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
  if (sol.ok) solPriceUsd = num(sol.json?.solana?.usd);

  const top = onchain.topPools[0] || null;
  const poolAgeDays = top?.poolCreatedAt ? (Date.now() - Date.parse(top.poolCreatedAt)) / 86_400_000 : null;
  const buys = top?.buys24h, sells = top?.sells24h;
  const sellRatio = (buys != null && sells != null && buys + sells > 0) ? sells / (buys + sells) : null;

  // Holder concentration + authority: CoinGecko Token Info first
  // (no key, live-verified), Solana RPC only as a fallback. Either
  // source saying "revoked/absent" wins over the other saying "unknown";
  // if both are unknown, the field stays unknown and the score caps.
  const top10Share = tokenInfo?.top10Share ?? solana.top10Share ?? null;
  const holdersCount = tokenInfo?.holdersCount ?? null;
  // Authority: CoinGecko Token Info first, Solana RPC fallback — but a
  // disagreement between the two is unknown, not a silent win for one
  // side. The adjudicated value is what the score uses AND what the UI
  // renders (see solana.mintAuthorityPresent in the response).
  const mintAdj = adjudicateAuthority(tokenInfo?.mintAuthorityPresent ?? null, solana.mintAuthorityRevoked);
  const freezeAdj = adjudicateAuthority(tokenInfo?.freezeAuthorityPresent ?? null, solana.freezeAuthorityRevoked);
  const mintPresent = mintAdj.present;
  const freezePresent = freezeAdj.present;
  const authorityConflict = mintAdj.conflict || freezeAdj.conflict;
  if (mintAdj.conflict) {
    sources.push({ name: 'Mint authority: CoinGecko and Solana disagree — treated as unknown', ok: false });
  }
  if (freezeAdj.conflict) {
    sources.push({ name: 'Freeze authority: CoinGecko and Solana disagree — treated as unknown', ok: false });
  }
  if (tokenInfo?.top10Share != null && solana.top10Share != null && Math.abs(tokenInfo.top10Share - solana.top10Share) > 0.10) {
    sources.push({ name: `Holder concentration: CoinGecko (${(tokenInfo.top10Share * 100).toFixed(1)}%) and Solana (${(solana.top10Share * 100).toFixed(1)}%) disagree — showing CoinGecko`, ok: false });
  }
  const risk = scoreCheck({
    liquidityUsd: top?.reserveUsd ?? null,
    poolAgeDays,
    // scoreCheck: null = unknown, false = revoked, string = present.
    mintAuthority: mintPresent === null ? null : mintPresent ? 'authority-present' : false,
    freezeAuthority: freezePresent === null ? null : freezePresent ? 'authority-present' : false,
    top10Share,
    holdersCount,
    sellRatio,
    volume24hUsd: top?.volume24hUsd ?? null, // top pool only — never fall back to token-wide volume here, the dead-pool check compares one pool's volume against the same pool's liquidity
    priceChange24hPct: top?.priceChange24hPct ?? null,
  });

  const buyAmount = buyAmountUsd != null && Number.isFinite(buyAmountUsd) && buyAmountUsd > 0 ? buyAmountUsd : null;
  const buyImpact = buyAmount != null ? buyImpactPct(buyAmount, top?.reserveUsd) : null;

  const data = {
    mint,
    checkedAt: new Date().toISOString(),
    sources,
    onchainSource,
    token: {
      name: onchain.name, symbol: onchain.symbol, decimals: onchain.decimals,
      priceUsd: onchain.priceUsd, fdvUsd: onchain.fdvUsd,
      marketCapUsd: onchain.marketCapUsd, volume24hUsd: onchain.volume24hUsd,
      totalSupply: onchain.totalSupply, imageUrl: onchain.imageUrl,
      coingeckoCoinId: tokenInfo?.coingeckoCoinId || null,
    },
    tokenInfo: tokenInfo ? {
      holdersCount: tokenInfo.holdersCount, top10Share: tokenInfo.top10Share,
      top10Label: tokenInfo.top10Label, holdersUpdatedAt: tokenInfo.holdersUpdatedAt,
      mintAuthorityPresent: tokenInfo.mintAuthorityPresent,
      freezeAuthorityPresent: tokenInfo.freezeAuthorityPresent,
      gtScore: tokenInfo.gtScore, isHoneypot: tokenInfo.isHoneypot,
      developerHoldingPct: tokenInfo.developerHoldingPct, source: tokenInfoSource,
    } : null,
    topPool: top ? {
      address: top.address, dex: top.dex, name: top.name,
      reserveUsd: top.reserveUsd, volume24hUsd: top.volume24hUsd,
      priceChange24hPct: top.priceChange24hPct, poolCreatedAt: top.poolCreatedAt,
      poolAgeDays, buys24h: buys, sells24h: sells, sellRatio,
    } : null,
    otherPools: onchain.topPools.slice(1),
    solana: {
      available: solana.available,
      mintAuthority: solana.mintAuthority,
      mintAuthorityRevoked: solana.mintAuthorityRevoked ?? null,
      freezeAuthority: solana.freezeAuthority,
      freezeAuthorityRevoked: solana.freezeAuthorityRevoked ?? null,
      supply: solana.supply, top10Share: solana.top10Share, error: solana.error,
      holderSource: tokenInfo ? 'CoinGecko Token Info' : (solana.top10Share != null ? 'Solana RPC' : null),
      // Adjudicated values — the same numbers the score used. The UI
      // must render these, not re-derive authority from one source.
      mintAuthorityPresent: mintPresent,
      freezeAuthorityPresent: freezePresent,
      authorityConflict,
      // Authority source is only "Solana RPC" when getAccountInfo
      // actually answered (revoked true/false); any other RPC success
      // does not prove the authority fields were read.
      authoritySource: tokenInfo ? 'CoinGecko Token Info' : (solana.mintAuthorityRevoked != null || solana.freezeAuthorityRevoked != null ? 'Solana RPC' : null),
    },
    buyAmountUsd: buyAmount,
    buyImpactPct: buyImpact,
    solPriceUsd,
    risk,
    disclaimer: 'Not financial advice. Figures are live data as of checkedAt, from the sources listed. Unknown means the check could not be run — it does not mean safe.',
  };
  cache.set(cacheKey, { at: Date.now(), data });
  return data;
}

// --- HTTP server ---
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

// Basic per-IP rate limit for /api/check and /api/search: each check
// fans out to ~6 upstream requests, so one client must not be able to
// hammer it. RATE_MAX is 10/min per IP: one check is ~3 GeckoTerminal
// calls, so 10 checks/min ≈ the public GeckoTerminal limit of ~30/min.
// The client IP is the LAST X-Forwarded-For entry — the one appended
// by the closest trusted proxy (Render). The first entry is
// client-controlled and must never be trusted: a direct caller could
// otherwise rotate fake first entries to dodge the limit. Expired
// entries are pruned every minute so both maps stay bounded.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 10;
const rateSeen = new Map(); // ip -> timestamps[]
function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}
function rateLimited(ip) {
  const now = Date.now();
  const list = (rateSeen.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) return true;
  list.push(now);
  rateSeen.set(ip, list);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cache) if (now - v.at > CACHE_TTL_MS) cache.delete(k);
  for (const [ip, list] of rateSeen) {
    const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length) rateSeen.set(ip, fresh); else rateSeen.delete(ip);
  }
}, 60_000).unref();

const server = http.createServer(async (req, res) => {
  // Defence in depth (esc() already covers XSS in rendered strings).
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https:; connect-src 'self'; style-src 'self'; script-src 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, coingeckoKeyConfigured: Boolean(CG_KEY), solanaRpcCustom: SOLANA_RPC_IS_CUSTOM }));
      return;
    }
    if (url.pathname === '/api/search') {
      if (rateLimited(clientIp(req))) {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Too many searches. Wait a minute and try again.' }));
        return;
      }
      const q = (url.searchParams.get('q') || '').trim();
      if (!q || q.length < 2 || q.length > 100) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Search needs 2–100 characters.' }));
        return;
      }
      const r = await fetchJson(`https://api.geckoterminal.com/api/v2/search/pools?query=${encodeURIComponent(q)}&network=solana&page=1`);
      // An upstream failure is a 502, not an empty result: "no pools
      // found" must mean the search really ran and found nothing.
      if (!r.ok) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Search failed upstream (HTTP ${r.status}). Try again in a minute.` }));
        return;
      }
      const seen = new Map();
      for (const p of r.json?.data || []) {
        const mint = p.relationships?.base_token?.data?.id?.split('_').pop() || null;
        if (!mint || seen.has(mint)) continue;
        const name = (p.attributes?.name || '').split(' / ')[0] || null;
        seen.set(mint, { mint, name, poolName: p.attributes?.name || null, dex: p.attributes?.dex_id || p.relationships?.dex?.data?.id || null });
        if (seen.size >= 8) break;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ query: q, results: [...seen.values()], source: 'CoinGecko GeckoTerminal search (no key)' }));
      return;
    }
    if (url.pathname === '/api/check') {
      if (rateLimited(clientIp(req))) {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Too many checks. Wait a minute and try again.' }));
        return;
      }
      const mint = (url.searchParams.get('mint') || '').trim();
      if (!isValidMint(mint)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid Solana mint address. Paste a base58 mint address (32 bytes).' }));
        return;
      }
      const buyAmountUsd = num(url.searchParams.get('amount'));
      const data = await checkMint(mint, buyAmountUsd);
      res.writeHead(data.error ? 502 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    let file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const filePath = path.normalize(path.join(PUBLIC_DIR, file));
    if (!filePath.startsWith(PUBLIC_DIR + path.sep) || !existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    const body = await readFile(filePath); // read first, then writeHead, so a vanished file cannot double-send headers
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(body);
  } catch (err) {
    if (res.headersSent) { res.end(); return; }
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
});

server.listen(PORT, () => {
  console.log(`Pre-swap check running at http://localhost:${PORT}`);
  console.log(`CoinGecko key configured: ${Boolean(CG_KEY)} (without one, GeckoTerminal API is used)`);
  console.log(`Solana RPC: ${SOLANA_RPC_IS_CUSTOM ? 'custom endpoint configured' : 'public default'}`);
});
