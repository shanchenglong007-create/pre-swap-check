const form = document.getElementById('form');
const input = document.getElementById('mint');
const statusEl = document.getElementById('status');
const resultEl = document.getElementById('result');
const goBtn = document.getElementById('go');
const searchInput = document.getElementById('search');
const searchBtn = document.getElementById('searchBtn');
const searchResultsEl = document.getElementById('searchResults');

let buyAmountUsd = 100;
let lastData = null;

function fmtUsd(v) {
  if (v == null || !Number.isFinite(v)) return 'unknown';
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}
function fmtPct(v) {
  if (v == null || !Number.isFinite(v)) return 'unknown';
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}
function fmtDate(iso) {
  if (!iso) return 'unknown';
  return new Date(iso).toLocaleString();
}
// Escape anything that came from an upstream API (token name/symbol,
// pool names, error text) before it goes into innerHTML — a token
// whose name contains HTML must not be able to run code in the page.
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function verdictClass(r) {
  if (r.incomplete) return 'warn';
  const score = r.score;
  if (score >= 80) return 'ok';
  if (score >= 60) return 'warn';
  if (score >= 40) return 'bad';
  return 'very-bad';
}
function row(label, value, note) {
  return `<tr><th>${esc(label)}</th><td>${esc(value)}</td><td class="note">${esc(note || '')}</td></tr>`;
}
// Constant-product estimate, same formula as the server (lib/risk.js):
// impact = amount / (amount + reserve/2) — reserve is both sides of the
// pool, the side you buy into holds about half. Labelled an estimate, never a quote.
function impactPct(amount, reserve) {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!Number.isFinite(reserve) || reserve <= 0) return null;
  return (amount / (amount + reserve / 2)) * 100;
}
function impactText(amount, reserve) {
  const p = impactPct(amount, reserve);
  if (p == null) return 'unknown — no pool reserve to estimate against';
  if (p < 0.01) return `about 0.00% — a $${amount.toLocaleString()} trade barely moves this pool (estimate)`;
  return `about ${p.toFixed(2)}% — a $${amount.toLocaleString()} trade would move the price by roughly this much in the top pool (estimate, not a swap quote)`;
}

async function run(mint) {
  statusEl.textContent = 'Checking live data…';
  resultEl.hidden = true;
  goBtn.disabled = true;
  try {
    const res = await fetch(`/api/check?mint=${encodeURIComponent(mint)}&amount=${buyAmountUsd}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    lastData = data;
    render(data);
    statusEl.textContent = `Checked at ${fmtDate(data.checkedAt)} · Source: ${data.onchainSource || '—'}`;
    const u = new URL(window.location);
    u.searchParams.set('mint', mint);
    u.searchParams.set('amount', String(buyAmountUsd));
    window.history.replaceState(null, '', u);
  } catch (err) {
    statusEl.textContent = `Could not check this token: ${err.message}`;
  } finally {
    goBtn.disabled = false;
  }
}

function plainSummary(d) {
  const t = d.token || {};
  const r = d.risk || {};
  const lines = [
    `${t.name || 'Unknown token'} (${t.symbol || '?'}) — ${r.score}/100, ${r.verdict}.`,
    ...(r.reasons || []).map((x) => `- ${x.label}${x.delta ? ` (${x.delta})` : ''}: ${x.detail}`),
    `Price: ${t.priceUsd != null ? `$${t.priceUsd}` : 'unknown'}. Top pool liquidity: ${d.topPool?.reserveUsd != null ? `$${Math.round(d.topPool.reserveUsd).toLocaleString()}` : 'unknown'}.`,
    `Checked ${d.checkedAt} — data: CoinGecko API. Not financial advice.`,
  ];
  return lines.join('\n');
}

function render(d) {
  const t = d.token || {};
  const p = d.topPool || {};
  const s = d.solana || {};
  const ti = d.tokenInfo || {};
  const r = d.risk || { score: 0, verdict: 'unknown', reasons: [], unknown: [] };
  const sellPct = p.sellRatio != null ? `${(p.sellRatio * 100).toFixed(0)}% sells` : 'unknown';
  const buysSells = (p.buys24h != null && p.sells24h != null)
    ? `${p.buys24h.toLocaleString()} buys / ${p.sells24h.toLocaleString()} sells (24h)`
    : 'unknown';
  const authority = (revoked, addr) =>
    revoked === true ? 'Revoked ✓' : revoked === false ? `Still exists${addr ? ` — ${addr}` : ''}` : 'Unknown — could not check';
  // Authority display must use the SAME adjudicated value as the score
  // (server: adjudicateAuthority — Token Info first, RPC fallback, a
  // disagreement between the two is unknown). Rendering one source
  // here while the score used another made the page contradict itself.
  // Adjudicated value only. Do NOT fall back to the raw Token Info
  // value here: when the two sources disagree the adjudicated value
  // is null (unknown) by design, and showing one side's raw value
  // would contradict both the score and the conflict note below.
  const mintPresent = s.mintAuthorityPresent ?? (s.mintAuthorityRevoked == null ? null : !s.mintAuthorityRevoked);
  const freezePresent = s.freezeAuthorityPresent ?? (s.freezeAuthorityRevoked == null ? null : !s.freezeAuthorityRevoked);
  const mintRevoked = mintPresent == null ? null : !mintPresent;
  const freezeRevoked = freezePresent == null ? null : !freezePresent;
  // No source answered: the label is "—", not a source name.
  const authoritySource = s.authoritySource || '—';
  const authorityNote = s.authorityConflict ? 'CoinGecko and Solana disagree — treated as unknown' : authoritySource;
  // Show the authority address only when the value came from the RPC
  // (Token Info reports yes/no, not the address).
  const mintAddr = mintPresent === false && ti.mintAuthorityPresent == null ? s.mintAuthority : null;
  const freezeAddr = freezePresent === false && ti.freezeAuthorityPresent == null ? s.freezeAuthority : null;
  const fmtPrice = (v) => {
    if (v == null || !Number.isFinite(v)) return 'unknown';
    if (v >= 1) return `$${v.toFixed(2)}`;
    if (v >= 0.01) return `$${v.toFixed(4)}`;
    return `$${Number(v.toPrecision(3))}`;
  };
  const top10 = ti.top10Share != null ? ti.top10Share : s.top10Share;
  const top10Text = top10 != null ? `${(top10 * 100).toFixed(1)}% of supply` : 'unknown';
  const top10Note = ti.top10Share != null
    ? `CoinGecko Token Info (${ti.holdersCount != null ? `${ti.holdersCount.toLocaleString()} holders` : 'holder count unknown'})`
    : s.top10Share != null ? 'Solana onchain (fallback)' : (s.error ? `Solana RPC unavailable: ${s.error}` : 'Could not check');
  const jupiterUrl = `https://jup.ag/swap/SOL-${encodeURIComponent(d.mint)}`;
  const solscanUrl = `https://solscan.io/token/${encodeURIComponent(d.mint)}`;
  const cgUrl = t.coingeckoCoinId ? `https://www.coingecko.com/en/coins/${encodeURIComponent(t.coingeckoCoinId)}` : null;
  resultEl.innerHTML = `
    <div class="verdict ${verdictClass(r)}">
      <div class="score">${r.score}<span>/100</span></div>
      <div><h2>${esc(t.name || 'Unknown token')} (${esc(t.symbol || '?')}) — ${esc(r.verdict)}</h2>
      <p class="mint">${esc(d.mint)}</p></div>
    </div>

    <h3>The short version</h3>
    <ul class="reasons">
      ${r.reasons.map((x) => `<li><strong>${esc(x.label)}</strong>${x.delta ? ` (${x.delta})` : ''} — ${esc(x.detail)}</li>`).join('')}
      ${r.unknown.length ? `<li><strong>Could not check:</strong> ${r.unknown.map(esc).join(', ')} — treated as unknown, not as safe.</li>` : ''}
    </ul>

    <h3>If you buy $${buyAmountUsd.toLocaleString()}</h3>
    <p>Buying: ${esc(impactText(buyAmountUsd, p.reserveUsd))}</p>
    <p>Selling it back: ${esc(impactText(buyAmountUsd, p.reserveUsd))} — same estimate, same pool. If the impact is large, exiting is expensive even if the price does not move.</p>

    <div class="actions">
      <a class="btn" href="${esc(jupiterUrl)}" target="_blank" rel="noopener">Open on Jupiter</a>
      <button type="button" id="copyBtn">Copy plain-English summary</button>
      <a class="btn" href="${esc(solscanUrl)}" target="_blank" rel="noopener">Solscan</a>
      ${cgUrl ? `<a class="btn" href="${esc(cgUrl)}" target="_blank" rel="noopener">CoinGecko</a>` : ''}
    </div>
    <p id="copyStatus" class="status"></p>

    <h3>Numbers (live, as of ${fmtDate(d.checkedAt)})</h3>
    <table>
      ${row('Price', t.priceUsd != null ? fmtPrice(t.priceUsd) : 'unknown', 'CoinGecko')}
      ${row('Market cap / FDV', `${fmtUsd(t.marketCapUsd)} / ${fmtUsd(t.fdvUsd)}`, '')}
      ${row('24h volume (token)', fmtUsd(t.volume24hUsd), 'CoinGecko')}
      ${row('Top pool (most traded, 24h volume)', p.name || 'unknown', p.dex ? `DEX: ${p.dex}` : '')}
      ${row('Top pool liquidity', fmtUsd(p.reserveUsd), 'Reserve in USD')}
      ${row('Top pool age', p.poolAgeDays != null ? `${p.poolAgeDays.toFixed(1)} days (created ${fmtDate(p.poolCreatedAt)})` : 'unknown', '')}
      ${row('Top pool 24h volume', fmtUsd(p.volume24hUsd), '')}
      ${row('Top pool 24h price change', fmtPct(p.priceChange24hPct), '')}
      ${row('Buys vs sells (24h, top pool)', `${sellPct} — ${buysSells}`, 'Sell pressure')}
      ${row('Mint authority', authority(mintRevoked, mintAddr), authorityNote)}
      ${row('Freeze authority', authority(freezeRevoked, freezeAddr), authorityNote)}
      ${row('Top 10 holders', top10Text, top10Note)}
      ${row('Holders (total)', ti.holdersCount != null ? ti.holdersCount.toLocaleString() : 'unknown', 'CoinGecko Token Info')}
      ${row('CoinGecko GT score', ti.gtScore != null ? ti.gtScore.toFixed(1) : 'unknown', 'CoinGecko trust score, for reference only — not part of the 0–100 score')}
      ${row('Total supply', t.totalSupply != null ? Number(t.totalSupply).toLocaleString() : (s.supply != null ? Number(s.supply).toLocaleString() : 'unknown'), '')}
      ${row('SOL price (reference)', d.solPriceUsd != null ? fmtPrice(d.solPriceUsd) : 'unknown', 'CoinGecko simple price')}
    </table>

    <h3>Sources</h3>
    <ul class="sources">
      ${(d.sources || []).map((x) => `<li>${x.ok ? '✓' : '✗'} ${esc(x.name)}${x.detail ? ` — ${esc(x.detail)}` : ''}</li>`).join('')}
    </ul>
    <p class="disclaimer">${esc(d.disclaimer || '')}</p>`;
  resultEl.hidden = false;
  const copyBtn = document.getElementById('copyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const text = plainSummary(d);
      const status = document.getElementById('copyStatus');
      try {
        await navigator.clipboard.writeText(text);
        if (status) status.textContent = 'Summary copied — paste it to a friend.';
      } catch {
        if (status) status.textContent = text;
      }
    });
  }
}

async function search(q) {
  searchResultsEl.innerHTML = '<p class="status">Searching…</p>';
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Search failed (${res.status})`);
    if (!data.results || !data.results.length) {
      searchResultsEl.innerHTML = '<p class="status">No Solana pools found for that name.</p>';
      return;
    }
    searchResultsEl.innerHTML = data.results.map((x) =>
      `<button type="button" class="search-hit" data-mint="${esc(x.mint)}">${esc(x.name || x.mint)} — ${esc(x.mint.slice(0, 8))}…${esc(x.mint.slice(-4))}${x.dex ? ` (${esc(x.dex)})` : ''}</button>`).join('');
    searchResultsEl.querySelectorAll('[data-mint]').forEach((b) => {
      b.addEventListener('click', () => {
        input.value = b.dataset.mint;
        searchResultsEl.innerHTML = '';
        run(b.dataset.mint);
      });
    });
  } catch (err) {
    searchResultsEl.innerHTML = `<p class="status">Search failed: ${esc(err.message)}</p>`;
  }
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const mint = input.value.trim();
  if (mint) run(mint);
});
document.querySelectorAll('[data-mint]').forEach((b) => {
  b.addEventListener('click', () => {
    input.value = b.dataset.mint;
    run(b.dataset.mint);
  });
});
document.querySelectorAll('[data-amount]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-amount]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    buyAmountUsd = Number(b.dataset.amount);
    if (lastData) render(lastData);
  });
});
if (searchBtn) {
  searchBtn.addEventListener('click', () => {
    const q = searchInput.value.trim();
    if (q) search(q);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (q) search(q);
    }
  });
}
// Shareable check link: /?mint=...&amount=... runs the check on load,
// which is also how screenshots are captured headlessly.
const params = new URLSearchParams(window.location.search);
const startMint = (params.get('mint') || '').trim();
const startAmount = Number(params.get('amount'));
if (Number.isFinite(startAmount) && startAmount > 0) {
  buyAmountUsd = startAmount;
  document.querySelectorAll('[data-amount]').forEach((x) => x.classList.toggle('active', Number(x.dataset.amount) === startAmount));
}
if (startMint) {
  input.value = startMint;
  run(startMint);
}
