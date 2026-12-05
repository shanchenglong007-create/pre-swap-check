// Pure, deterministic risk scoring. No network, no fabricated data:
// every input that is null/undefined is reported as "unknown" and is NOT
// counted as safe. Every deduction is explained in `reasons` so the UI can
// show exactly why a score moved.
//
// v2 change (2026-12-05 UTC): mint/freeze authority is contextual, not a flat
// penalty. An authority still existing is a rug signal when the token is
// young, thin and narrowly held — the creator can mint into a pool nobody
// can exit. When a token is old, deep and widely held, the authority is
// issuer-managed (a regulated stablecoin issuer, a wrapped asset, a DAO
// treasury): the same flag means something different, and penalising it
// the same way mislabels USDC as high-risk. The rule is observable and
// documented: poolAgeDays >= 90 AND top-pool liquidity >= $1,000,000 AND
// holdersCount >= 10,000. Below any one of those thresholds, the full
// deduction applies. No token is special-cased by name or symbol.

// Adjudicate one authority field from two sources. primaryPresent is
// CoinGecko Token Info (true = present, false = revoked, null =
// unknown); rpcRevoked is Solana RPC (true = revoked, false = present,
// null = unknown). If both answer and disagree, neither wins silently:
// the field becomes unknown and conflict is true, so the UI and the
// score show the same thing instead of contradicting each other.
export function adjudicateAuthority(primaryPresent, rpcRevoked) {
  if (primaryPresent == null) {
    return { present: rpcRevoked == null ? null : !rpcRevoked, conflict: false };
  }
  if (rpcRevoked == null) return { present: primaryPresent, conflict: false };
  if (!rpcRevoked !== primaryPresent) return { present: null, conflict: true };
  return { present: primaryPresent, conflict: false };
}

export function isEstablished({ poolAgeDays, liquidityUsd, holdersCount }) {
  return (
    poolAgeDays != null && Number.isFinite(poolAgeDays) && poolAgeDays >= 90 &&
    liquidityUsd != null && Number.isFinite(liquidityUsd) && liquidityUsd >= 1_000_000 &&
    holdersCount != null && Number.isFinite(holdersCount) && holdersCount >= 10_000
  );
}

// Estimated price impact of buying (or selling) `amountUsd` into a pool
// holding `reserveUsd`, constant-product approximation.
// `reserveUsd` is the pool's TOTAL liquidity (both sides of the pair);
// the side you buy into holds about half of it, so the effective
// reserve is reserveUsd / 2 and impact = amount / (amount + reserve/2).
// Using the full reserve would understate the impact by ~2x.
// Labelled an estimate wherever shown; it is not a swap quote.
export function buyImpactPct(amountUsd, reserveUsd) {
  const amount = Number(amountUsd);
  const reserve = Number(reserveUsd);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!Number.isFinite(reserve) || reserve <= 0) return null;
  return (amount / (amount + reserve / 2)) * 100;
}

export function scoreCheck(input = {}) {
  const {
    liquidityUsd = null,
    poolAgeDays = null,
    mintAuthority = null, // null = unknown, false = revoked/absent, string = present
    freezeAuthority = null,
    top10Share = null, // 0..1
    holdersCount = null,
    sellRatio = null, // sells / (buys + sells), 0..1
    volume24hUsd = null,
    priceChange24hPct = null,
  } = input;

  let score = 100;
  const reasons = [];
  const unknown = [];

  const deduct = (points, label, detail) => {
    score -= points;
    reasons.push({ label, delta: -points, detail });
  };

  const established = isEstablished({ poolAgeDays, liquidityUsd, holdersCount });

  // --- Liquidity (top pool reserve in USD) ---
  if (liquidityUsd == null || !Number.isFinite(liquidityUsd)) {
    unknown.push('liquidity');
  } else if (liquidityUsd < 10_000) {
    deduct(30, 'Very thin liquidity', `Top pool holds about $${Math.round(liquidityUsd).toLocaleString()} — easy to move the price, hard to exit.`);
  } else if (liquidityUsd < 50_000) {
    deduct(20, 'Thin liquidity', `Top pool holds about $${Math.round(liquidityUsd).toLocaleString()}.`);
  } else if (liquidityUsd < 250_000) {
    deduct(10, 'Modest liquidity', `Top pool holds about $${Math.round(liquidityUsd).toLocaleString()}.`);
  } else {
    reasons.push({ label: 'Liquidity looks adequate', delta: 0, detail: `Top pool holds about $${Math.round(liquidityUsd).toLocaleString()}.` });
  }

  // --- Pool age ---
  if (poolAgeDays == null || !Number.isFinite(poolAgeDays)) {
    unknown.push('pool age');
  } else if (poolAgeDays < 1) {
    deduct(20, 'Pool is less than a day old', `Top pool was created ${poolAgeDays.toFixed(2)} days ago.`);
  } else if (poolAgeDays < 7) {
    deduct(10, 'Pool is less than a week old', `Top pool was created ${poolAgeDays.toFixed(1)} days ago.`);
  } else {
    reasons.push({ label: 'Pool has some history', delta: 0, detail: `Top pool is ${poolAgeDays.toFixed(1)} days old.` });
  }

  // --- Mint / freeze authority ---
  // mintAuthority === false means revoked/absent. A non-empty string means
  // an authority still exists.
  if (mintAuthority === null || mintAuthority === undefined) {
    unknown.push('mint authority');
  } else if (mintAuthority) {
    if (established) {
      reasons.push({ label: 'Mint authority present — issuer-managed', delta: 0, detail: 'The mint authority still exists, but this token is old, deep and widely held (see Liquidity, Pool age and Holders), so the authority is issuer-managed rather than a unilateral rug lever. No deduction — the risk is already priced by liquidity and holder spread.' });
    } else {
      deduct(25, 'Mint authority still exists', 'The creator can mint more tokens. Supply is not fixed.');
    }
  } else {
    reasons.push({ label: 'Mint authority revoked', delta: 0, detail: 'No mint authority was found on the mint account.' });
  }
  if (freezeAuthority === null || freezeAuthority === undefined) {
    unknown.push('freeze authority');
  } else if (freezeAuthority) {
    if (established) {
      reasons.push({ label: 'Freeze authority present — issuer-managed', delta: 0, detail: 'The freeze authority still exists, but this token is old, deep and widely held, so it is issuer-managed rather than a unilateral rug lever. No deduction.' });
    } else {
      deduct(15, 'Freeze authority still exists', 'Token accounts can be frozen by the authority holder.');
    }
  } else {
    reasons.push({ label: 'Freeze authority revoked', delta: 0, detail: 'No freeze authority was found on the mint account.' });
  }

  // --- Holder concentration (top 10 largest token accounts) ---
  if (top10Share == null || !Number.isFinite(top10Share)) {
    unknown.push('holder concentration');
  } else if (top10Share > 0.5) {
    deduct(20, 'Top 10 holders own over half the supply', `Top 10 holders own ${(top10Share * 100).toFixed(1)}% of supply.`);
  } else if (top10Share > 0.3) {
    deduct(10, 'Top 10 holders own a large share', `Top 10 holders own ${(top10Share * 100).toFixed(1)}% of supply.`);
  } else {
    reasons.push({ label: 'Holder spread looks reasonable', delta: 0, detail: `Top 10 holders own ${(top10Share * 100).toFixed(1)}% of supply.` });
  }
  if (holdersCount != null && Number.isFinite(holdersCount)) {
    reasons.push({ label: 'Holder count', delta: 0, detail: `${Math.round(holdersCount).toLocaleString()} holders reported by CoinGecko.` });
  }

  // --- Sell pressure (24h buys vs sells in the top pool) ---
  if (sellRatio == null || !Number.isFinite(sellRatio)) {
    unknown.push('buy/sell balance');
  } else if (sellRatio > 0.65) {
    deduct(15, 'Sellers dominate the last 24h', `${(sellRatio * 100).toFixed(0)}% of 24h trades in the top pool were sells.`);
  } else if (sellRatio > 0.6) {
    deduct(8, 'Sells slightly outweigh buys (24h)', `${(sellRatio * 100).toFixed(0)}% of 24h trades in the top pool were sells.`);
  } else {
    reasons.push({ label: 'Buys and sells look balanced (24h)', delta: 0, detail: `${(sellRatio * 100).toFixed(0)}% of 24h trades in the top pool were sells.` });
  }

  // --- Dead pool: volume far below liquidity ---
  if (
    volume24hUsd != null && Number.isFinite(volume24hUsd) &&
    liquidityUsd != null && Number.isFinite(liquidityUsd) && liquidityUsd > 0 &&
    volume24hUsd / liquidityUsd < 0.05
  ) {
    deduct(10, 'Very low 24h volume for the pool size', `24h volume $${Math.round(volume24hUsd).toLocaleString()} vs about $${Math.round(liquidityUsd).toLocaleString()} in the pool.`);
  }

  // --- Sharp 24h fall: a warning, not a verdict on its own ---
  if (priceChange24hPct != null && Number.isFinite(priceChange24hPct) && priceChange24hPct < -30) {
    deduct(10, 'Price fell sharply in 24h', `Price is ${priceChange24hPct.toFixed(1)}% over the last 24 hours.`);
  }

  // Unknown is not safe: if a core safety check could not run, the score
  // is capped and the verdict becomes "incomplete" — NOT "high risk"
  // and never "looks OK" on missing data.
  const criticalUnknown = unknown.filter((u) =>
    ['liquidity', 'mint authority', 'freeze authority', 'holder concentration'].includes(u));
  let incomplete = false;
  if (criticalUnknown.length) {
    score = Math.min(score, 59);
    incomplete = true;
    reasons.push({
      label: 'Some safety checks could not run',
      delta: 0,
      detail: `Could not check: ${criticalUnknown.join(', ')}. Score capped at 59 until these checks run — unknown is not safe, and this is not a clean bill of health.`,
    });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const verdict = incomplete
    ? 'Incomplete check — cannot confirm safe'
    : score >= 80 ? 'Looks OK — still do your own research'
      : score >= 60 ? 'Caution'
        : score >= 40 ? 'High risk'
          : 'Very high risk';

  return { score, verdict, reasons, unknown, incomplete };
}
