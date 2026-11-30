// Token Radar radar-3: a plain dashboard. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the board, the detail view, the method and the comparators. No network: every
// byte it shows is in data.js. Views are hash-routed so each screenshot is one real state:
// #board (the board), #detail=<slug> (one protocol), #filter=<category> (a filtered board).

var DATA = window.RADAR;

function $(id) { return document.getElementById(id); }

function money(n) {
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

function moneyFull(n) { return '$' + Math.round(n).toLocaleString('en-US'); }

function pct(n) {
  if (n === null || n === undefined) return '—';
  var s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  return '<span class="' + (n > 0 ? 'pos' : n < 0 ? 'neg' : '') + '">' + s + '</span>';
}

function ageFmt(a) { return a === null || a === undefined ? 'unknown' : a + ' d'; }

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

var flagText = {};
DATA.integrity.forEach(function (f) { flagText[f.key] = f.text; });

function oddsEntry(cat) {
  for (var i = 0; i < DATA.odds_by_category.length; i++) {
    if (DATA.odds_by_category[i].category === (cat || '')) return DATA.odds_by_category[i];
  }
  return null;
}

// ---------------------------------------------------------------- header strips

(function header() {
  $('asof').textContent = DATA.as_of;
  var top = DATA.rows[0];
  $('head-meta').innerHTML =
    'Snapshot <b>' + DATA.as_of + '</b><br>Model <b>' + esc(DATA.model_version) + '</b> · ' +
    esc(DATA.winner) + '<br>Top: <b>' + esc(top ? top.name : '') + '</b> ' + (top ? money(top.implied_value_usd) : '');
  var c = DATA.coverage;
  $('stats').innerHTML =
    '<span><b>' + c.total + '</b> protocols in the snapshot</span>' +
    '<span><b>' + c.ranked + '</b> ranked</span>' +
    '<span><b>' + c.watchlist + '</b> on the watchlist, all covered</span>' +
    '<span><b>' + c.recordsToken + '</b> already record a token</span>';
  var win = null;
  DATA.bakeoff.forEach(function (r) { if (r.variant === DATA.winner) win = r; });
  $('modelstrip').innerHTML =
    'Implied value = <b>exp(' + DATA.fit.alpha + ' + ' + DATA.fit.beta + ' · ln TVL) × growth × maturity</b> — ' +
    'a log-log fit on <b>' + DATA.fit.peers + ' live-token peers</b>. ' +
    'Held out twice, median error <b>' + (win ? win.h1_to_h2 : '?') + ' / ' + (win ? win.h2_to_h1 : '?') + '</b> (log points; ' +
    'a flat 0.25× scores worse both ways). Launch odds come from each category\u2019s own record.';
  $('integrity').innerHTML = DATA.integrity.length === 0
    ? 'Integrity: no data flags on any protocol.'
    : 'Integrity: ' + DATA.integrity.map(function (f) {
        return '<span class="flag">' + f.count + '× ' + esc(f.key) + '</span>';
      }).join(' · ') + ' — flagged rows are still ranked; the flag says what to doubt.';
})();

// ---------------------------------------------------------------- board

var state = { q: '', cat: '', wl: false, flg: false, sort: 'implied', shown: 25 };

function filtered() {
  var q = state.q.toLowerCase();
  return DATA.rows.filter(function (r) {
    if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
    if (state.cat && (r.category || '') !== state.cat) return false;
    if (state.wl && !r.watchlist) return false;
    if (state.flg && r.integrity.length === 0) return false;
    return true;
  });
}

var SORTS = {
  rank: function (a, b) { return a.rank - b.rank; },
  name: function (a, b) { return a.name < b.name ? -1 : 1; },
  category: function (a, b) { return (a.category || '') < (b.category || '') ? -1 : 1; },
  tvl: function (a, b) { return b.tvl_usd - a.tvl_usd; },
  change: function (a, b) { return (b.change_7d === null ? -1e9 : b.change_7d) - (a.change_7d === null ? -1e9 : a.change_7d); },
  age: function (a, b) { return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days); },
  implied: function (a, b) { return b.implied_value_usd - a.implied_value_usd; },
  odds: function (a, b) { return b.odds - a.odds; },
  expected: function (a, b) { return b.expected_value_usd - a.expected_value_usd; },
  cost: function (a, b) { return b.farm.totalGasUsd12w - a.farm.totalGasUsd12w; },
  breakeven: function (a, b) { return b.farm.breakevenUsdPerHour - a.farm.breakevenUsdPerHour; },
  verdict: function (a, b) { return a.farm.verdict < b.farm.verdict ? -1 : 1; },
};

function renderBoard() {
  var rows = filtered().sort(SORTS[state.sort] || SORTS.implied);
  var shown = rows.slice(0, state.shown);
  $('showing').textContent = 'Showing ' + shown.length + ' of ' + rows.length + ' ranked protocols' +
    (rows.length !== DATA.rows.length ? ' (filtered from ' + DATA.rows.length + ')' : '') +
    ' · click a row for its detail view.';
  $('rows').innerHTML = shown.map(function (r) {
    var flags = r.integrity.length ? '<span class="badge fl" title="' + esc(r.integrity.map(function (k) { return flagText[k] || k; }).join('; ')) + '">' + r.integrity.length + ' flag' + (r.integrity.length > 1 ? 's' : '') + '</span>' : '';
    return '<tr data-slug="' + esc(r.slug) + '">' +
      '<td>' + r.rank + '</td>' +
      '<td><b>' + esc(r.name) + '</b>' + (r.watchlist ? '<span class="badge wl">watchlist</span>' : '') + flags +
      '<span class="sub2">' + esc(r.slug) + ' · ' + esc((r.chains || []).slice(0, 3).join(', ')) + '</span></td>' +
      '<td>' + esc(r.category || '—') + '</td>' +
      '<td class="num">' + money(r.tvl_usd) + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + ageFmt(r.age_days) + '</td>' +
      '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
      '<td class="num">' + Math.round(r.odds * 100) + '%</td>' +
      '<td class="num">' + money(r.expected_value_usd) + '</td>' +
      '<td class="num">$' + r.farm.totalGasUsd12w.toFixed(2) + ' · $' + r.farm.breakevenUsdPerHour.toFixed(2) + '/h</td>' +
      '<td>' + esc(r.farm.verdict) + '</td></tr>';
  }).join('');
  $('more').style.display = rows.length > state.shown ? '' : 'none';
}

$('rows').addEventListener('click', function (e) {
  var tr = e.target.closest('tr');
  if (tr) location.hash = '#detail=' + tr.getAttribute('data-slug');
});

document.querySelectorAll('#board-table thead th').forEach(function (th) {
  th.addEventListener('click', function () {
    var k = th.getAttribute('data-k');
    if (SORTS[k]) { state.sort = k; $('sort').value = k; renderBoard(); }
  });
});

$('q').addEventListener('input', function () { state.q = $('q').value; state.shown = 25; renderBoard(); });
$('cat').addEventListener('change', function () { state.cat = $('cat').value; state.shown = 25; renderBoard(); });
$('wl').addEventListener('change', function () { state.wl = $('wl').checked; state.shown = 25; renderBoard(); });
$('flg').addEventListener('change', function () { state.flg = $('flg').checked; state.shown = 25; renderBoard(); });
$('sort').addEventListener('change', function () { state.sort = $('sort').value; renderBoard(); });
$('more').addEventListener('click', function () { state.shown += 25; renderBoard(); });

(function categories() {
  var cats = [];
  DATA.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
  cats.sort();
  cats.forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    $('cat').appendChild(o);
  });
})();

// ---------------------------------------------------------------- detail

function renderDetail(slug) {
  var r = null;
  DATA.rows.forEach(function (x) { if (x.slug === slug) r = x; });
  if (!r) { $('detail').innerHTML = '<p>No protocol with that slug on the board.</p>'; return; }
  var o = oddsEntry(r.category);
  var flags = r.integrity.length
    ? '<p><b>Integrity flags:</b> ' + r.integrity.map(function (k) { return esc(flagText[k] || k); }).join(' ') + '</p>'
    : '<p><b>Integrity flags:</b> none — the record is complete.</p>';
  $('detail').innerHTML =
    '<h2>' + esc(r.name) + ' <span class="ver">rank ' + r.rank + '</span>' + (r.watchlist ? '<span class="badge wl">watchlist</span>' : '') + '</h2>' +
    '<p class="meta">' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc((r.chains || []).join(', ')) +
    ' · listed ' + (r.listed_at || 'unknown') + ' · snapshot ' + DATA.as_of + '</p>' +
    '<div class="kv">' +
    '<div><div class="k">TVL</div><div class="v">' + money(r.tvl_usd) + '</div></div>' +
    '<div><div class="k">7-day change</div><div class="v">' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</div></div>' +
    '<div><div class="k">Age</div><div class="v">' + ageFmt(r.age_days) + '</div></div>' +
    '<div><div class="k">Implied value</div><div class="v">' + money(r.implied_value_usd) + '</div></div>' +
    '<div><div class="k">Launch odds</div><div class="v">' + Math.round(r.odds * 100) + '%</div></div>' +
    '<div><div class="k">Expected value</div><div class="v">' + money(r.expected_value_usd) + ' <small>implied × odds</small></div></div>' +
    '</div>' +
    '<div class="formula">implied = exp(' + DATA.fit.alpha + ' + ' + DATA.fit.beta + ' · ln(' + r.tvl_usd.toLocaleString('en-US') + ')) × ' + r.growth_multiplier + ' (growth) × ' + r.maturity_multiplier + ' (maturity)<br>' +
    'base <b>' + money(r.base) + '</b> × growth <b>' + r.growth_multiplier + '</b> × maturity <b>' + r.maturity_multiplier + '</b> = <b>' + moneyFull(r.implied_value_usd) + '</b></div>' +
    '<p>Launch odds of <b>' + Math.round(r.odds * 100) + '%</b> come from ' + esc(r.category || 'uncategorised') + '’s own record' +
    (o ? ' (' + o.live + ' of ' + o.total + ' protocols in the category already record a token' + (o.fallback ? '; too thin, so the global share is used' : '') + ')' : '') +
    '. Expected value is the implied value times those odds — the launch this farm points at, not a promise of what you will receive.</p>' +
    flags +
    '<h3>Farm plan — costed over 12 weeks</h3>' +
    '<div class="kv">' +
    '<div><div class="k">Gas, 12 weeks</div><div class="v">$' + r.farm.totalGasUsd12w.toFixed(2) + ' <small>' + r.farm.setupGasUsd.toFixed(2) + ' setup + ' + r.farm.weeklyGasUsd.toFixed(2) + '/week</small></div></div>' +
    '<div><div class="k">Capital</div><div class="v">$' + r.farm.capitalUsd + ' <small>locked, not spent</small></div></div>' +
    '<div><div class="k">Active time</div><div class="v">' + r.farm.activeHours12w + ' h <small>over 12 weeks</small></div></div>' +
    '<div><div class="k">Break-even</div><div class="v">$' + r.farm.breakevenUsdPerHour.toFixed(2) + '/h</div></div>' +
    '</div>' +
    '<div class="verdict"><b>' + esc(r.farm.verdict) + '.</b> ' + esc(r.farm.verdictNote) +
    ' Gas is ' + (r.chains && r.chains[0] === 'Ethereum' ? '$8' : r.chains && r.chains[0] === 'Solana' ? '$0.10' : '$0.50') +
    ' per transaction on ' + esc((r.chains && r.chains[0]) || 'an unknown chain') + '; 14 transactions in 12 weeks.</div>' +
    '<ol class="farm">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
}

// ---------------------------------------------------------------- method, comparators, coverage

(function method() {
  var win = null;
  DATA.bakeoff.forEach(function (r) { if (r.variant === DATA.winner) win = r; });
  var rows = DATA.bakeoff.map(function (r) {
    return '<tr><td>' + esc(r.variant) + (r.variant === DATA.winner ? ' <b>(used)</b>' : '') + '</td>' +
      '<td class="num">' + r.h1_to_h2 + '</td><td class="num">' + r.h2_to_h1 + '</td><td class="num"><b>' + r.mean + '</b></td></tr>';
  }).join('');
  $('method-body').innerHTML =
    '<p><b>Value model.</b> The implied value is a log-log fit of market cap on TVL over the ' + DATA.fit.peers +
    ' live-token peers in rankable categories: implied = exp(' + DATA.fit.alpha + ' + ' + DATA.fit.beta + ' · ln TVL) × growth × maturity. ' +
    'Growth is 1 + clamp(7-day change, −60%, +120%) / 100 × 0.5; maturity is 0.6 + min(age, 1095 days) / 1095 × 0.4, with an unknown age read as 365 days. ' +
    'No protocol name is ever special-cased: the same function scores every row.</p>' +
    '<p><b>Held out twice.</b> The live peers were split by slug into two halves. Every candidate was fitted on one half and tested on the other, then the other way round. ' +
    'The winner, <b>' + esc(DATA.winner) + '</b>, had the lowest mean median log error (' + (win ? win.mean : '?') + ' log points, about ' +
    (win ? Math.exp(win.mean).toFixed(1) + '×' : '?') + ' off). A flat 0.25× multiple and per-category medians both scored worse on both halves, so the board does not use them.</p>' +
    '<table><thead><tr><th>Candidate</th><th class="num">Half 1 → 2</th><th class="num">Half 2 → 1</th><th class="num">Mean</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p><b>Launch odds.</b> For each category, the share of its non-versioned protocols that already record a token, smoothed by one protocol each way; a category with fewer than five protocols uses the global share (' +
    Math.round(DATA.odds_global * 100) + '%). Odds are a base rate from the peers’ record, not a prediction that a launch will happen.</p>' +
    '<p><b>Farm costs.</b> Gas per transaction is an assumption: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. A farm is 14 transactions over 12 weeks (2 to set up, 1 a week) and about 2.6 active hours. ' +
    'The break-even is the 12-week gas divided by those hours. Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.</p>' +
    '<p><b>Integrity.</b> A row is flagged when its record is incomplete or extreme: no 7-day change, no listing date, a 7-day move beyond +200% or −80%, or no chains listed. Flagged rows stay ranked; the flag says what to doubt.</p>';
  $('live-rows').innerHTML = DATA.live.map(function (p) {
    return '<tr><td><b>' + esc(p.name) + '</b><span class="sub2">' + esc(p.slug) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td><td class="num">' + money(p.tvl_usd) + '</td>' +
      '<td class="num">' + money(p.mcap_usd) + '</td><td class="num">' + p.multiple.toFixed(2) + '×</td>' +
      '<td class="num">' + pct(p.change_7d) + '</td></tr>';
  }).join('');
  var c = DATA.coverage;
  $('coverage').innerHTML =
    '<p>Of the <b>' + c.total + '</b> protocols in the snapshot: <b>' + c.ranked + '</b> are ranked on this board, ' +
    '<b>' + c.recordsToken + '</b> already record a token (' + c.withMcap + ' with a market cap, ' + c.withoutMcap + ' without one), and the rest are pre-token protocols the rules leave out:</p>' +
    '<ul>' + c.excluded.map(function (e) { return '<li><b>' + e.count + '</b> — ' + esc(e.reason) + '</li>'; }).join('') + '</ul>' +
    '<p>Nothing in the snapshot is ignored: every protocol is ranked, left out with a reason, or shown as a comparator.</p>';
})();

// ---------------------------------------------------------------- routing

function route() {
  var h = location.hash || '#board';
  var m;
  if ((m = h.match(/^#detail=(.+)$/))) {
    $('board-sec').hidden = true;
    $('detail-sec').hidden = false;
    renderDetail(decodeURIComponent(m[1]));
    window.scrollTo(0, 0);
  } else {
    $('detail-sec').hidden = true;
    $('board-sec').hidden = false;
    if ((m = h.match(/^#filter=(.+)$/))) {
      var cat = decodeURIComponent(m[1]);
      state.cat = cat;
      $('cat').value = cat;
    }
    renderBoard();
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', route);
renderBoard();
route();
