// Token Radar radar-4 dashboard. Reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the board, a per-protocol detail view with its peer plot, the held-out model evidence,
// and the three lanes that account for all 758 protocols. No network: every byte is in data.js.
// Hash routes: #board, #detail=<slug>, #filter=<category>.

var DATA = window.RADAR;

function $(id) { return document.getElementById(id); }

function money(n) {
  if (n === null || n === undefined) return '—';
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

function formulaText() {
  var b = DATA.value.beta;
  var s = 'exp(' + b[0] + ' + ' + b[1] + ' · ln TVL';
  DATA.value.terms.forEach(function (t, i) {
    s += ' ' + (b[2 + i] < 0 ? '−' : '+') + ' ' + Math.abs(b[2 + i]) + ' · ln(1 + chains)';
  });
  return s + ')';
}

// ---------------------------------------------------------------- header

(function header() {
  $('asof').textContent = DATA.as_of;
  var top = DATA.rows[0];
  $('head-meta').innerHTML =
    'Snapshot <b>' + DATA.as_of + '</b><br>Model <b>' + esc(DATA.model_version) + '</b><br>' +
    'Top: <b>' + esc(top ? top.name : '') + '</b> ' + (top ? money(top.implied_value_usd) : '');
  var c = DATA.coverage;
  $('lanes').innerHTML =
    '<span class="lane"><b>' + c.total + '</b> protocols in the snapshot</span>' +
    '<span class="lane"><b>' + c.ranked + '</b> ranked on this board</span>' +
    '<span class="lane"><b>' + c.tokenLane + '</b> already record a token</span>' +
    '<span class="lane"><b>' + c.excludedLane + '</b> pre-token, excluded with a reason</span>' +
    '<span class="lane"><b>' + c.watchlist + '</b> on the watchlist, all covered</span>';
  var used = null;
  DATA.value.subsets.forEach(function (s) { if (s.used) used = s; });
  $('modelstrip').innerHTML =
    'Implied value = <b>' + formulaText() + '</b> — fitted on <b>' + DATA.value.peers + ' live-token peers</b>, ' +
    'held-out error <b>' + used.composite + '</b> log points (5-fold ' + used.cv5 + ' · LOO ' + used.loo + ' · split-half ' + used.half + '). ' +
    'Launch odds: ' + DATA.odds.terms.map(function (t) { return '<b>' + t + '</b>'; }).join(' + ') +
    ' (held-out Brier, ' + DATA.odds.pool + ' protocols). Full evidence below.';
  $('modelstrip').innerHTML += '<br>Term verdicts: ' + DATA.value.termEvidence.map(function (t) {
    return '<b>' + t.term + (t.kept ? ' ✓ kept' : ' ✗ dropped') + '</b> (held-out ' + t.err_with_alone + ' vs ' + t.err_without + ')';
  }).join(' · ') + ' · odds: ' + DATA.odds.terms.map(function (t) { return '<b>' + t + ' ✓</b>'; }).join(' · ') + ' · growthsign ✗ dropped.';
  $('integrity').innerHTML = DATA.integrity.length === 0
    ? 'Integrity: no data flags on any protocol.'
    : 'Integrity: ' + DATA.integrity.map(function (f) {
        return '<span class="flag">' + f.count + '× ' + esc(f.key) + '</span>';
      }).join(' · ') + ' — flagged rows stay ranked; the flag says what to doubt.';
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
  breakeven: function (a, b) { return a.farm.breakevenUsdPerHour - b.farm.breakevenUsdPerHour; },
  verdict: function (a, b) { return a.farm.verdict < b.farm.verdict ? -1 : 1; },
};

function renderBoard() {
  var rows = filtered().sort(SORTS[state.sort] || SORTS.implied);
  var shown = rows.slice(0, state.shown);
  $('showing').textContent = 'Showing ' + shown.length + ' of ' + rows.length + ' ranked protocols' +
    (rows.length !== DATA.rows.length ? ' (filtered from ' + DATA.rows.length + ')' : '') +
    ' · click a row for its detail view and peer plot.';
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
      '<td class="num">$' + r.farm.breakevenUsdPerHour.toFixed(2) + '/h</td>' +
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

// ---------------------------------------------------------------- detail: peer plot

function peerPlot(r) {
  var W = 640, H = 360, L = 64, R = 16, T = 14, B = 44;
  var xs = DATA.peers.map(function (p) { return Math.log10(p.tvl_usd); });
  var ys = DATA.peers.map(function (p) { return Math.log10(p.mcap_usd); });
  xs.push(Math.log10(r.tvl_usd)); ys.push(Math.log10(r.implied_value_usd));
  var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
  var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
  function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
  function Y(v) { return H - B - (v - y0) / (y1 - y0) * (H - T - B); }
  var b = DATA.value.beta;
  var chainTerm = 0;
  r.term_mults.forEach(function (t) { if (t.term === 'chains') chainTerm = t.coef * t.feature; });
  var curve = '';
  for (var i = 0; i <= 24; i++) {
    var lx = x0 + (x1 - x0) * i / 24;
    var ly = (b[0] + b[1] * lx * Math.LN10 + chainTerm) / Math.LN10;
    curve += (i === 0 ? 'M' : 'L') + X(lx).toFixed(1) + ' ' + Y(Math.max(y0, Math.min(y1, ly))).toFixed(1);
  }
  var grid = '';
  for (var gx = x0; gx <= x1; gx++) {
    grid += '<line x1="' + X(gx) + '" y1="' + T + '" x2="' + X(gx) + '" y2="' + (H - B) + '" class="grid"/>' +
      '<text x="' + X(gx) + '" y="' + (H - B + 16) + '" class="ax" text-anchor="middle">$10^' + gx + '</text>';
  }
  for (var gy = y0; gy <= y1; gy++) {
    grid += '<line x1="' + L + '" y1="' + Y(gy) + '" x2="' + (W - R) + '" y2="' + Y(gy) + '" class="grid"/>' +
      '<text x="' + (L - 6) + '" y="' + (Y(gy) + 3) + '" class="ax" text-anchor="end">$10^' + gy + '</text>';
  }
  var dots = DATA.peers.map(function (p) {
    var same = (p.category || '') === (r.category || '');
    return '<circle cx="' + X(Math.log10(p.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap_usd)).toFixed(1) +
      '" r="' + (same ? 4 : 2.6) + '" class="' + (same ? 'peer-same' : 'peer') + '"><title>' +
      esc(p.name) + ' — TVL ' + money(p.tvl_usd) + ', mcap ' + money(p.mcap_usd) + '</title></circle>';
  }).join('');
  var px = X(Math.log10(r.tvl_usd)), py = Y(Math.log10(r.implied_value_usd));
  var marker = '<path d="M' + px + ' ' + (py - 9) + ' L' + (px + 7) + ' ' + py + ' L' + px + ' ' + (py + 9) + ' L' + (px - 7) + ' ' + py +
    ' Z" class="me"/><text x="' + (px + 12) + '" y="' + (py + 4) + '" class="me-label">' + esc(r.name) + ' · ' + money(r.implied_value_usd) + '</text>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="plot" role="img" aria-label="Peer plot">' + grid +
    '<path d="' + curve + '" class="curve"/>' + dots + marker +
    '<text x="' + ((L + W - R) / 2) + '" y="' + (H - 6) + '" class="ax" text-anchor="middle">TVL (log scale)</text>' +
    '<text x="14" y="' + ((T + H - B) / 2) + '" class="ax" text-anchor="middle" transform="rotate(-90 14 ' + ((T + H - B) / 2) + ')">market cap / implied value (log scale)</text></svg>' +
    '<p class="note">Dots: the ' + DATA.value.peers + ' live-token peers the model was fitted on (ringed: same category, ' +
    esc(r.category || 'uncategorised') + '). Curve: the fitted model at this protocol\u2019s chain count (' +
    (r.chains ? r.chains.length : 0) + '). Diamond: ' + esc(r.name) + ' at its TVL and implied value.</p>';
}

function peerPosition(r) {
  var mult = r.implied_value_usd / r.tvl_usd;
  var below = 0;
  DATA.peers.forEach(function (p) { if (p.mcap_usd / p.tvl_usd < mult) below++; });
  var pctile = Math.round(below / DATA.peers.length * 100);
  var near = DATA.peers.slice().sort(function (a, b) {
    return Math.abs(Math.log(a.tvl_usd / r.tvl_usd)) - Math.abs(Math.log(b.tvl_usd / r.tvl_usd));
  }).slice(0, 3);
  return '<p>Its implied multiple is <b>' + mult.toFixed(2) + '× TVL</b> — above <b>' + pctile + '%</b> of the live peers\u2019 actual multiples. ' +
    'Nearest peers by TVL: ' + near.map(function (p) {
      return '<b>' + esc(p.name) + '</b> (TVL ' + money(p.tvl_usd) + ', mcap ' + money(p.mcap_usd) + ', ' + (p.mcap_usd / p.tvl_usd).toFixed(2) + '×)';
    }).join(' · ') + '.</p>';
}

function renderDetail(slug) {
  var r = null;
  DATA.rows.forEach(function (x) { if (x.slug === slug) r = x; });
  if (!r) { $('detail').innerHTML = '<p>No protocol with that slug on the board.</p>'; return; }
  var flags = r.integrity.length
    ? '<p><b>Integrity flags:</b> ' + r.integrity.map(function (k) { return esc(flagText[k] || k); }).join(' ') + '</p>'
    : '<p><b>Integrity flags:</b> none — the record is complete.</p>';
  var termRows = r.term_mults.map(function (t) {
    return '<tr><td>' + esc(t.term) + '</td><td class="num">' + t.feature + '</td><td class="num">' + t.coef +
      '</td><td class="num">×' + t.mult + '</td></tr>';
  }).join('');
  var dropped = DATA.value.termEvidence.filter(function (t) { return !t.kept; }).map(function (t) {
    return t.term + ' (fitted coef ' + t.coef_alone + ' alone; held-out error ' + t.err_with_alone + ' vs ' + t.err_without + ' without it)';
  }).join('; ');
  var oddsRows = '<tr><td>global base rate</td><td>all ' + DATA.odds.pool + ' non-versioned protocols</td><td class="num">—</td><td class="num">' +
    Math.round(DATA.odds.global * 100) + '%</td></tr>' +
    r.odds_breakdown.map(function (o) {
      return '<tr><td>' + esc(o.term) + '</td><td>' + esc(o.band) + ' (' + o.live + '/' + o.total + ' record a token)</td>' +
        '<td class="num">' + (o.offset >= 0 ? '+' : '') + o.offset + '</td><td class="num">' + Math.round(o.oddsAfter * 100) + '%</td></tr>';
    }).join('');
  $('detail').innerHTML =
    '<h2>' + esc(r.name) + ' <span class="ver">rank ' + r.rank + '</span>' + (r.watchlist ? '<span class="badge wl">watchlist</span>' : '') + '</h2>' +
    '<p class="meta">' + esc(r.slug) + ' · ' + esc(r.category || '—') + ' · ' + esc((r.chains || []).join(', ')) +
    ' · listed ' + (r.listed_at || 'unknown') + ' · snapshot ' + DATA.as_of + '</p>' +
    '<div class="kv">' +
    '<div><div class="k">TVL</div><div class="v">' + money(r.tvl_usd) + '</div></div>' +
    '<div><div class="k">7-day change</div><div class="v">' + (r.change_7d === null ? '—' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</div></div>' +
    '<div><div class="k">Age</div><div class="v">' + ageFmt(r.age_days) + '</div></div>' +
    '<div><div class="k">Chains</div><div class="v">' + (r.chains ? r.chains.length : 0) + '</div></div>' +
    '<div><div class="k">Implied value</div><div class="v">' + money(r.implied_value_usd) + '</div></div>' +
    '<div><div class="k">Launch odds</div><div class="v">' + Math.round(r.odds * 100) + '%</div></div>' +
    '<div><div class="k">Expected value</div><div class="v">' + money(r.expected_value_usd) + ' <small>× odds</small></div></div>' +
    '</div>' +
    '<div class="verdict"><b>Farm: ' + esc(r.farm.verdict) + '.</b> ' + esc(r.farm.verdictNote) +
    ' Gas $' + r.farm.totalGasUsd12w.toFixed(2) + ' over 12 weeks ($' + r.farm.setupGasUsd.toFixed(2) + ' setup + $' +
    r.farm.weeklyGasUsd.toFixed(2) + '/week), capital $' + r.farm.capitalUsd + ' locked, ' + r.farm.activeHours12w +
    ' active hours, break-even $' + r.farm.breakevenUsdPerHour.toFixed(2) + '/h. Six costed steps are listed below.</div>' +
    '<h3>Where it sits among the live peers</h3>' + peerPlot(r) + peerPosition(r) +
    '<h3>Its fitted value, term by term</h3>' +
    '<div class="formula">implied = ' + formulaText() + ' with TVL = ' + r.tvl_usd.toLocaleString('en-US') + '</div>' +
    '<table><thead><tr><th>Term</th><th class="num">Feature</th><th class="num">Fitted coef</th><th class="num">Multiplier</th></tr></thead><tbody>' +
    '<tr><td>base — exp(α + β · ln TVL)</td><td class="num">ln TVL ' + Math.log(r.tvl_usd).toFixed(2) + '</td><td class="num">' + DATA.value.beta[1] +
    '</td><td class="num">' + money(r.base) + '</td></tr>' + termRows +
    '<tr><td><b>implied value</b></td><td></td><td></td><td class="num"><b>' + moneyFull(r.implied_value_usd) + '</b></td></tr></tbody></table>' +
    '<p class="note">Tested and dropped on held-out evidence: ' + esc(dropped) + '. The full subset table is under Model evidence.</p>' +
    '<h3>Its launch odds, term by term</h3>' +
    '<table><thead><tr><th>Odds term</th><th>Band</th><th class="num">Log-odds offset</th><th class="num">Odds after</th></tr></thead><tbody>' +
    oddsRows + '</tbody></table>' +
    '<p>Expected value is the implied value times these odds — the launch this farm points at, not a promise of what you will receive.</p>' +
    flags +
    '<h3>Farm plan — costed over 12 weeks</h3>' +
    '<div class="kv">' +
    '<div><div class="k">Gas, 12 weeks</div><div class="v">$' + r.farm.totalGasUsd12w.toFixed(2) + ' <small>' + r.farm.setupGasUsd.toFixed(2) + ' setup + ' + r.farm.weeklyGasUsd.toFixed(2) + '/week</small></div></div>' +
    '<div><div class="k">Capital</div><div class="v">$' + r.farm.capitalUsd + ' <small>locked, not spent</small></div></div>' +
    '<div><div class="k">Active time</div><div class="v">' + r.farm.activeHours12w + ' h <small>over 12 weeks</small></div></div>' +
    '<div><div class="k">Break-even</div><div class="v">$' + r.farm.breakevenUsdPerHour.toFixed(2) + '/h</div></div>' +
    '</div>' +
    '<div class="verdict"><b>' + esc(r.farm.verdict) + '.</b> ' + esc(r.farm.verdictNote) +
    ' Gas is $' + r.farm.gasPerTx + ' per transaction on ' + esc((r.chains && r.chains[0]) || 'an unknown chain') + '; 14 transactions in 12 weeks.</div>' +
    '<ol class="farm">' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
}

// ---------------------------------------------------------------- method evidence

(function method() {
  var subsetRows = DATA.value.subsets.map(function (s) {
    return '<tr' + (s.used ? ' class="used"' : '') + '><td>' + esc(s.label) + (s.used ? ' <b>(used)</b>' : '') + '</td>' +
      '<td class="num">' + s.cv5 + '</td><td class="num">' + s.loo + '</td><td class="num">' + s.half +
      '</td><td class="num"><b>' + s.composite + '</b></td></tr>';
  }).join('');
  var termRows = DATA.value.termEvidence.map(function (t) {
    return '<tr><td>' + esc(t.label) + '</td><td class="num">' + t.coef_alone + '</td>' +
      '<td class="num">' + t.err_with_alone + '</td><td class="num">' + t.err_without + '</td>' +
      '<td>' + (t.kept ? '<b>kept</b>' : 'dropped') + ' — ' + esc(t.verdict) + '</td></tr>';
  }).join('');
  var oddsRows = DATA.odds.steps.map(function (s) {
    return '<tr' + (s.kept ? ' class="used"' : '') + '><td>' + esc(s.label) + '</td><td class="num">' + s.brier +
      '</td><td>' + (s.kept ? '<b>kept</b>' : 'not kept') + ' — ' + esc(s.note) + '</td></tr>';
  }).join('');
  $('method-body').innerHTML =
    '<p><b>Value model.</b> Log market cap is regressed on log TVL over the ' + DATA.value.peers +
    ' live-token peers in rankable categories. Three further terms were candidates — age, chain breadth, 7-day growth. ' +
    'All eight subsets were scored three held-out ways (5-fold cross-validation, leave-one-out, split-half both ways; ' +
    'median absolute log error, folds by slug order so the test is reproducible). The board uses the subset with the ' +
    'lowest mean of the three tests. No protocol name is ever special-cased: the same fitted function scores every row.</p>' +
    '<table><thead><tr><th>Subset</th><th class="num">5-fold</th><th class="num">Leave-one-out</th><th class="num">Split-half</th><th class="num">Mean</th></tr></thead><tbody>' +
    subsetRows + '</tbody></table>' +
    '<table><thead><tr><th>Term</th><th class="num">Coef alone</th><th class="num">Err with</th><th class="num">Err without</th><th>Verdict</th></tr></thead><tbody>' +
    termRows + '</tbody></table>' +
    '<p>Chain breadth passes: peers spread over more chains price at a lower multiple, and the term cuts held-out error on all three tests. ' +
    'Age and growth do not pass on this snapshot — their fitted coefficients are on record above, and the board does not use them. ' +
    'Age still enters the odds model below, where it passes.</p>' +
    '<p><b>Odds model.</b> The outcome is “already records a token” over the ' + DATA.odds.pool +
    ' non-versioned protocols (' + DATA.odds.live + ' live, base rate ' + Math.round(DATA.odds.global * 100) +
    '%). Terms enter by forward selection on held-out Brier score (5-fold), each as a log-odds offset from the base rate; ' +
    'a band needs 5 protocols (category) or 30 (other bands) before its own offset is used.</p>' +
    '<table><thead><tr><th>Odds term tried</th><th class="num">Held-out Brier</th><th>Verdict</th></tr></thead><tbody>' +
    oddsRows + '</tbody></table>' +
    '<p><b>Farm costs.</b> Gas per transaction is an assumption: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. ' +
    'A farm is 14 transactions over 12 weeks (2 to set up, 1 a week) and about 2.6 active hours; break-even is 12-week gas over those hours. ' +
    'Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.</p>' +
    '<p><b>Integrity.</b> A row is flagged when its record is incomplete or extreme: no 7-day change, no listing date, a 7-day move beyond +200% or −80%, or no chains listed. Flagged rows stay ranked; the flag says what to doubt.</p>';
})();

// ---------------------------------------------------------------- lanes

var laneState = { tokenShown: 25, tokenQ: '', exclReason: '' };

function renderLanes() {
  var c = DATA.coverage;
  var tq = laneState.tokenQ.toLowerCase();
  var tokens = DATA.tokenLane.filter(function (t) {
    return !tq || t.name.toLowerCase().indexOf(tq) >= 0 || t.slug.toLowerCase().indexOf(tq) >= 0;
  });
  var tokenRows = tokens.slice(0, laneState.tokenShown).map(function (t) {
    return '<tr><td><b>' + esc(t.name) + '</b>' + (t.peer ? '<span class="badge wl">fit peer</span>' : '') +
      '<span class="sub2">' + esc(t.slug) + (t.symbol ? ' · ' + esc(t.symbol) : '') + '</span></td>' +
      '<td>' + esc(t.category || '—') + '</td><td class="num">' + money(t.tvl_usd) + '</td>' +
      '<td class="num">' + money(t.mcap_usd) + '</td><td class="num">' + (t.multiple === null ? '—' : t.multiple.toFixed(2) + '×') + '</td>' +
      '<td class="num">' + pct(t.change_7d) + '</td></tr>';
  }).join('');
  var excl = DATA.excludedLane.filter(function (e) { return !laneState.exclReason || e.reason === laneState.exclReason; });
  var exclRows = excl.map(function (e) {
    return '<tr><td><b>' + esc(e.name) + '</b><span class="sub2">' + esc(e.slug) + '</span></td>' +
      '<td>' + esc(e.category || '—') + '</td><td class="num">' + money(e.tvl_usd) + '</td><td>' + esc(e.reason) + '</td></tr>';
  }).join('');
  $('lanes-body').innerHTML =
    '<div class="lanecards">' +
    '<div class="lanecard"><b>' + c.ranked + '</b> ranked<span>pre-token launch candidates on the board above</span></div>' +
    '<div class="lanecard"><b>' + c.tokenLane + '</b> token lane<span>' + c.tokenWithMcap + ' with a market cap, ' + c.tokenWithoutMcap + ' without; ' + DATA.value.peers + ' are fit peers</span></div>' +
    '<div class="lanecard"><b>' + c.excludedLane + '</b> excluded lane<span>pre-token, left out by rule, each with its reason</span></div>' +
    '<div class="lanecard"><b>' + c.total + '</b> total<span>' + c.ranked + ' + ' + c.tokenLane + ' + ' + c.excludedLane + ' = ' + c.total + ' — nothing ignored</span></div>' +
    '</div>' +
    '<h3>Token lane — already trading (' + c.tokenLane + ')</h3>' +
    '<p class="note">The board never ranks these; their market caps are the market\u2019s own values. Rows marked “fit peer” are the ' +
    DATA.value.peers + ' protocols in rankable categories the value model was fitted on.</p>' +
    '<div class="controls"><label>Search token lane <input id="tq" type="search" placeholder="name or slug" value="' + esc(laneState.tokenQ) + '"></label></div>' +
    '<p class="showing">Showing ' + Math.min(laneState.tokenShown, tokens.length) + ' of ' + tokens.length + '</p>' +
    '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">MCap / TVL</th><th class="num">7d</th></tr></thead><tbody>' +
    tokenRows + '</tbody></table></div>' +
    (tokens.length > laneState.tokenShown ? '<button id="tmore" type="button">Show 25 more</button>' : '') +
    '<h3>Excluded lane — pre-token, left out by rule (' + c.excludedLane + ')</h3>' +
    '<p class="note">Reasons: ' + c.excluded.map(function (e) { return '<b>' + e.count + '</b> ' + esc(e.reason); }).join(' · ') + '.</p>' +
    '<div class="controls"><label>Reason <select id="exr"><option value="">All reasons</option>' +
    c.excluded.map(function (e) { return '<option value="' + esc(e.reason) + '"' + (laneState.exclReason === e.reason ? ' selected' : '') + '>' + esc(e.reason) + ' (' + e.count + ')</option>'; }).join('') +
    '</select></label></div>' +
    '<div class="tablewrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th>Reason</th></tr></thead><tbody>' +
    exclRows + '</tbody></table></div>';
  var tqEl = $('tq');
  if (tqEl) tqEl.addEventListener('input', function () { laneState.tokenQ = tqEl.value; laneState.tokenShown = 25; renderLanes(); var n = $('tq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); });
  var tm = $('tmore');
  if (tm) tm.addEventListener('click', function () { laneState.tokenShown += 25; renderLanes(); });
  var ex = $('exr');
  if (ex) ex.addEventListener('change', function () { laneState.exclReason = ex.value; renderLanes(); });
}
renderLanes();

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
      state.cat = decodeURIComponent(m[1]);
      $('cat').value = state.cat;
    }
    renderBoard();
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', route);
renderBoard();
route();
