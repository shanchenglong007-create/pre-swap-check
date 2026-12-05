import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreCheck, buyImpactPct, isEstablished, adjudicateAuthority } from '../lib/risk.js';

test('healthy token scores high', () => {
  const r = scoreCheck({
    liquidityUsd: 2_000_000, poolAgeDays: 400,
    mintAuthority: false, freezeAuthority: false,
    top10Share: 0.15, sellRatio: 0.5,
    volume24hUsd: 500_000, priceChange24hPct: 2,
  });
  assert.ok(r.score >= 80, `expected >=80, got ${r.score}`);
  assert.equal(r.unknown.length, 0);
});

test('thin, fresh, authority-held token scores very low', () => {
  const r = scoreCheck({
    liquidityUsd: 5_000, poolAgeDays: 0.2,
    mintAuthority: 'SomeAuthority11111111111111111111111111', freezeAuthority: 'SomeAuthority11111111111111111111111111',
    top10Share: 0.7, sellRatio: 0.8,
    volume24hUsd: 100, priceChange24hPct: -50,
  });
  assert.ok(r.score < 40, `expected <40, got ${r.score}`);
  assert.equal(r.verdict, 'Very high risk');
});

test('unknown core checks cap the score — unknown is not safe', () => {
  const r = scoreCheck({});
  assert.ok(r.score <= 59, `expected <=59, got ${r.score}`);
  assert.equal(r.verdict, 'Incomplete check — cannot confirm safe');
  assert.equal(r.incomplete, true);
  assert.ok(r.unknown.includes('mint authority'));
  assert.ok(r.unknown.includes('liquidity'));
});

test('mid-risk token lands in Caution', () => {
  const r = scoreCheck({
    liquidityUsd: 100_000, poolAgeDays: 30,
    mintAuthority: false, freezeAuthority: false,
    top10Share: 0.35, sellRatio: 0.62,
    volume24hUsd: 20_000, priceChange24hPct: -5,
  });
  assert.ok(r.score >= 40 && r.score < 80, `expected 40-79, got ${r.score}`);
});

// v2: established tokens are not punished for issuer-managed authority.
// USDC-shaped inputs (live 2026-12-05: top10 37.3%, holders 9.6M,
// liquidity $13.4M, pool age ~219d, mint+freeze present) must score
// Looks OK, not 50 and not Incomplete.
test('established token with authority present is not punished for it', () => {
  const r = scoreCheck({
    liquidityUsd: 13_400_000, poolAgeDays: 219,
    mintAuthority: 'CircleAuthority', freezeAuthority: 'CircleAuthority',
    top10Share: 0.3954, holdersCount: 9_694_121, sellRatio: 0.5,
    volume24hUsd: 1_000_000_000, priceChange24hPct: 0,
  });
  assert.ok(r.score >= 80, `expected >=80, got ${r.score}: ${JSON.stringify(r.reasons)}`);
  assert.equal(r.incomplete, false);
  assert.ok(r.reasons.some((x) => x.label.includes('issuer-managed')));
});

// Same authority flags, young/thin/narrow token: full deduction applies.
test('young thin token with authority present is still punished', () => {
  const r = scoreCheck({
    liquidityUsd: 8_000, poolAgeDays: 2,
    mintAuthority: 'SomeAuthority11111111111111111111111111', freezeAuthority: 'SomeAuthority11111111111111111111111111',
    top10Share: 0.65, holdersCount: 200, sellRatio: 0.7,
    volume24hUsd: 500, priceChange24hPct: -10,
  });
  assert.ok(r.score < 40, `expected <40, got ${r.score}`);
});

// BONK-shaped inputs (live 2026-12-05: mint/freeze revoked, top10 40.8%,
// liquidity ~$172k, age ~219d) land at 80 — Looks OK, not Incomplete.
test('BONK-shaped token scores 80 with holder data present', () => {
  const r = scoreCheck({
    liquidityUsd: 172_000, poolAgeDays: 219,
    mintAuthority: false, freezeAuthority: false,
    top10Share: 0.408, holdersCount: 1_015_123, sellRatio: 0.5,
    volume24hUsd: 800_000, priceChange24hPct: -12,
  });
  assert.equal(r.score, 80, `expected 80, got ${r.score}`);
  assert.equal(r.incomplete, false);
});

test('isEstablished needs all three: age, liquidity, holders', () => {
  assert.equal(isEstablished({ poolAgeDays: 219, liquidityUsd: 13_400_000, holdersCount: 9_694_121 }), true);
  assert.equal(isEstablished({ poolAgeDays: 219, liquidityUsd: 13_400_000, holdersCount: 100 }), false);
  assert.equal(isEstablished({ poolAgeDays: 10, liquidityUsd: 13_400_000, holdersCount: 9_694_121 }), false);
  assert.equal(isEstablished({ poolAgeDays: 219, liquidityUsd: 100_000, holdersCount: 9_694_121 }), false);
});

test('buy impact: $100 into $13.4M is ~0%, into $172k is ~0.12%', () => {
  assert.ok(buyImpactPct(100, 13_400_000) < 0.01);
  const bonk = buyImpactPct(100, 172_000);
  assert.ok(bonk > 0.11 && bonk < 0.12, `expected ~0.116, got ${bonk}`);
  assert.ok(buyImpactPct(2000, 10_000) > 28 && buyImpactPct(2000, 10_000) < 29);
  assert.equal(buyImpactPct(100, null), null);
  assert.equal(buyImpactPct(0, 172_000), null);
});

test('adjudicateAuthority: Token Info first, RPC fallback, disagreement is unknown', () => {
  // Primary answers, RPC silent or agreeing: primary wins.
  assert.deepEqual(adjudicateAuthority(true, null), { present: true, conflict: false });
  assert.deepEqual(adjudicateAuthority(false, true), { present: false, conflict: false });
  // Primary silent: RPC decides (revoked=true means absent).
  assert.deepEqual(adjudicateAuthority(null, true), { present: false, conflict: false });
  assert.deepEqual(adjudicateAuthority(null, false), { present: true, conflict: false });
  // Both answer and disagree: unknown + conflict, neither wins.
  assert.deepEqual(adjudicateAuthority(true, true), { present: null, conflict: true });
  assert.deepEqual(adjudicateAuthority(false, false), { present: null, conflict: true });
  // Both silent: unknown, no conflict.
  assert.deepEqual(adjudicateAuthority(null, null), { present: null, conflict: false });
});
