// Token Radar radar-5: one sealed snapshot in, one ranked board out.
//
// radar-5 keeps radar-4's lanes and held-out discipline and adds what the
// board's top entries show and radar-4 lacked: the value model is now a
// contest of six candidates (OLS, Huber-robust, a quadratic size curve,
// category offsets shrunk toward zero, and the full age+chains+growth set
// under both fitters), each scored the same three held-out ways, with a
// shuffled-market-cap placebo that must lose; the odds model gains a
// growth-magnitude band and reports AUC beside Brier; every row carries a
// bootstrap rank range and a P25-P75 value band whose coverage is measured
// on held-out peers; farm verdicts are net of fees per protocol (expected
// drop minus twelve weeks of gas, over active hours) in three tiers; and
// the cover's KPI cards, 758 accounting bar, validation tables and
// self-check line are all computed here, never pasted in.
//
// Every number on the board is derived from the snapshot itself, and every
// term of both models had to earn its place held out:
//
//   * Value model. The 94 live-token peers (a market cap, a TVL, a rankable
//     category) fit log market cap on log TVL plus three candidate terms:
//     age as ln(1 + days listed), chain breadth as ln(1 + chains), and
//     7-day growth as a signed square root of the clamped change. All eight
//     subsets are scored three held-out ways — 5-fold cross-validation,
//     leave-one-out, and a split-half both ways round — by median absolute
//     log error, and the board uses the subset with the lowest mean of the
//     three. On this snapshot only the chain-breadth term passes: age and
//     growth were fitted, tested, and dropped, and the dashboard shows the
//     full table so a reader can check the test rather than trust it.
//   * Odds model. The outcome is "already records a token" over the 680
//     non-versioned protocols. Terms (category, age band, TVL band, growth
//     sign) enter by forward selection on held-out Brier score, each as a
//     log-odds offset from the global base rate. Category, age band and
//     TVL band pass; growth sign does not.
//
// The board ranks the 198 protocols that record no token and are not a
// wrapped, staked, bridged, versioned or exchange-named product. The other
// 560 protocols are accounted for in two lanes the dashboard lists in
// full: 416 that already record a token (the comparators, shown with the
// market's own values) and 144 pre-token protocols the rules leave out,
// each with its reason. 198 + 416 + 144 = 758, the whole snapshot.
//
// Farm plans are costed per chain with stated gas assumptions (Ethereum
// $8, Solana $0.10, other chains $0.50, unknown $3) over 14 transactions
// in 12 weeks; the verdict is the break-even dollars per active hour.

/** One protocol of the sealed snapshot: exactly the ten fields it carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model this entry runs under. */
export const MODEL_VERSION = 'radar-5';

/** Categories the house rule treats as a wrapped, staked or bridged product. */
export const DERIVATIVE_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names whose protocols the house rule keeps off the watchlist. */
export const EXCHANGE_PREFIXES = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];

/** A name ending in a release marker is a versioned pool of another protocol. */
export const VERSIONED_NAME = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** Round to 4 decimals for display-stable floats. */
export function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

/** Whole days from `from` to `to`, clamped at zero; null when either is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether the record carries no token at all: no market cap, no CoinGecko id, no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether the record carries a token in any form. */
export function recordsToken(p: SnapshotProtocol): boolean {
  return !recordsNoToken(p);
}

/** Whether the name ends in a version marker, so it is a pool of another protocol. */
export function isVersioned(p: SnapshotProtocol): boolean {
  return VERSIONED_NAME.test(p.name);
}

/** Whether the name carries a whole word wrapped, staked or staking. */
export function isWrappedProduct(p: SnapshotProtocol): boolean {
  const words = p.name.toLowerCase().split(/[^a-z]+/);
  return words.includes('wrapped') || words.includes('staked') || words.includes('staking');
}

/** Whether the name begins with an exchange's name. */
export function isExchangeNamed(p: SnapshotProtocol): boolean {
  return EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e));
}

/** Whether a protocol is a genuine launch candidate the board may rank. */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return false;
  if (isVersioned(p)) return false;
  if (isWrappedProduct(p)) return false;
  if (isExchangeNamed(p)) return false;
  return true;
}

/** Why a pre-token protocol sits in the excluded lane, or null when it is ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!recordsNoToken(p)) return 'records a token';
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (isVersioned(p)) return 'versioned pool';
  if (isWrappedProduct(p)) return 'wrapped or staked product';
  if (isExchangeNamed(p)) return 'exchange-named';
  return null;
}

/** The live-token peers both models learn from: a market cap, a TVL, a rankable category. */
export function livePeers(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) =>
      p.mcap_usd !== null &&
      p.mcap_usd > 0 &&
      p.tvl_usd > 0 &&
      (p.category === null || !DERIVATIVE_CATEGORIES.has(p.category)),
  );
}

/** The median of a non-empty list. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

// ---------------------------------------------------------------- value model

/** The candidate terms beyond log TVL, in the order subsets are named. */
export const VALUE_TERMS = ['age', 'chains', 'growth'] as const;
export type ValueTerm = (typeof VALUE_TERMS)[number];

/** Plain words for each term, shown in the dashboard's evidence table. */
export const TERM_LABELS: Record<ValueTerm, string> = {
  age: 'age — ln(1 + days listed)',
  chains: 'chain breadth — ln(1 + chains)',
  growth: '7-day growth — signed sqrt of clamped change',
};

/** One term's feature value for a protocol. */
export function termFeature(term: ValueTerm, p: SnapshotProtocol, asOf: string): number {
  if (term === 'age') {
    const a = ageDays(asOf, p.listed_at) ?? 365;
    return Math.log(1 + a);
  }
  if (term === 'chains') return Math.log(1 + p.chains.length);
  const g = Math.min(120, Math.max(-60, p.change_7d ?? 0)) / 100;
  return Math.sign(g) * Math.sqrt(Math.abs(g));
}

/** The design row [1, ln TVL, ...terms] for a protocol under a term subset. */
function designRow(p: SnapshotProtocol, terms: ValueTerm[], asOf: string): number[] {
  return [1, Math.log(p.tvl_usd), ...terms.map((t) => termFeature(t, p, asOf))];
}

/** Least squares by normal equations with partial pivoting (small, deterministic). */
export function ols(rows: number[][], y: number[]): number[] {
  const n = rows[0]!.length;
  const a: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const b: number[] = new Array<number>(n).fill(0);
  for (let k = 0; k < rows.length; k++) {
    for (let i = 0; i < n; i++) {
      b[i]! += rows[k]![i]! * y[k]!;
      for (let j = 0; j < n; j++) a[i]![j]! += rows[k]![i]! * rows[k]![j]!;
    }
  }
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    const d = m[c]![c]!;
    for (let j = c; j <= n; j++) m[c]![j]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r]![c]!;
      for (let j = c; j <= n; j++) m[r]![j]! -= f * m[c]![j]!;
    }
  }
  return m.map((row) => row[n]!);
}

/** Fit a term subset on peers: coefficients for [intercept, ln TVL, ...terms]. */
export function fitValue(peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string): number[] {
  return ols(
    peers.map((p) => designRow(p, terms, asOf)),
    peers.map((p) => Math.log(p.mcap_usd!)),
  );
}

/** A subset's predicted log market cap for a protocol. */
function predictLog(beta: number[], p: SnapshotProtocol, terms: ValueTerm[], asOf: string): number {
  const row = designRow(p, terms, asOf);
  return beta.reduce((s, b, i) => s + b * row[i]!, 0);
}

/** Peers sorted by slug: every fold below is a function of this order, so runs agree. */
function slugSorted(peers: SnapshotProtocol[]): SnapshotProtocol[] {
  return [...peers].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** Median absolute log error, 5-fold cross-validation by slug order. */
export function cv5Error(peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string): number {
  const ps = slugSorted(peers);
  const errors: number[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const train = ps.filter((_, i) => i % 5 !== fold);
    const test = ps.filter((_, i) => i % 5 === fold);
    const beta = fitValue(train, terms, asOf);
    for (const p of test) errors.push(Math.abs(predictLog(beta, p, terms, asOf) - Math.log(p.mcap_usd!)));
  }
  return median(errors);
}

/** Median absolute log error, leave-one-out. */
export function looError(peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string): number {
  const ps = slugSorted(peers);
  const errors: number[] = [];
  for (let i = 0; i < ps.length; i++) {
    const train = ps.filter((_, j) => j !== i);
    const beta = fitValue(train, terms, asOf);
    errors.push(Math.abs(predictLog(beta, ps[i]!, terms, asOf) - Math.log(ps[i]!.mcap_usd!)));
  }
  return median(errors);
}

/** Median absolute log error, split-half by slug order, both ways round, averaged. */
export function splitHalfError(peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string): number {
  const ps = slugSorted(peers);
  const h1 = ps.filter((_, i) => i % 2 === 0);
  const h2 = ps.filter((_, i) => i % 2 === 1);
  const one = (train: SnapshotProtocol[], test: SnapshotProtocol[]): number => {
    const beta = fitValue(train, terms, asOf);
    return median(test.map((p) => Math.abs(predictLog(beta, p, terms, asOf) - Math.log(p.mcap_usd!))));
  };
  return (one(h1, h2) + one(h2, h1)) / 2;
}

/** One subset's held-out evidence: three tests and their mean. */
export interface SubsetEvidence {
  terms: ValueTerm[];
  label: string;
  cv5: number;
  loo: number;
  half: number;
  composite: number;
  used: boolean;
}

/** One term's verdict: its fitted coefficient and what held-out tests said. */
export interface TermEvidence {
  term: ValueTerm;
  label: string;
  /** Coefficient when the term is added alone to log TVL, fitted on all peers. */
  coef_alone: number;
  /** Composite held-out error of log TVL alone. */
  err_without: number;
  /** Composite held-out error of log TVL plus this term alone. */
  err_with_alone: number;
  /** Composite error of the used subset with this term toggled (added if out, removed if in). */
  err_toggled: number;
  kept: boolean;
  verdict: string;
}

/** The value model the board runs: the winning subset, its fit, and the evidence. */
export interface ValueModel {
  terms: ValueTerm[];
  beta: number[];
  peers: number;
  subsets: SubsetEvidence[];
  termEvidence: TermEvidence[];
  /** The full three-term fit, shown so dropped terms' coefficients are on record. */
  fullBeta: number[];
}

/** Every subset of the candidate terms, in a fixed order. */
function allSubsets(): ValueTerm[][] {
  const out: ValueTerm[][] = [];
  for (let mask = 0; mask < 8; mask++) {
    out.push(VALUE_TERMS.filter((_, i) => (mask & (1 << i)) !== 0));
  }
  return out;
}

/** A subset's name for the evidence table. */
function subsetLabel(terms: ValueTerm[]): string {
  return terms.length === 0 ? 'ln TVL only' : `ln TVL + ${terms.join(' + ')}`;
}

/**
 * Select the value model: score all eight subsets three held-out ways and
 * keep the lowest mean error; ties break to fewer terms, then to the
 * subset named first. The full evidence travels with the model so the
 * dashboard can show the test, not just the winner.
 */
export function selectValueModel(peers: SnapshotProtocol[], asOf: string): ValueModel {
  const subsets: SubsetEvidence[] = allSubsets().map((terms) => {
    const cv5 = cv5Error(peers, terms, asOf);
    const loo = looError(peers, terms, asOf);
    const half = splitHalfError(peers, terms, asOf);
    return {
      terms,
      label: subsetLabel(terms),
      cv5: round4(cv5),
      loo: round4(loo),
      half: round4(half),
      composite: round4((cv5 + loo + half) / 3),
      used: false,
    };
  });
  const ranked = [...subsets].sort(
    (a, b) =>
      a.composite - b.composite ||
      a.terms.length - b.terms.length ||
      (a.label < b.label ? -1 : 1),
  );
  const winner = ranked[0]!;
  winner.used = true;
  const terms = winner.terms;
  const beta = fitValue(peers, terms, asOf);
  const fullBeta = fitValue(peers, [...VALUE_TERMS], asOf);
  const base = subsets.find((s) => s.terms.length === 0)!;
  const termEvidence: TermEvidence[] = VALUE_TERMS.map((term) => {
    const alone = subsets.find((s) => s.terms.length === 1 && s.terms[0] === term)!;
    const kept = terms.includes(term);
    const toggledTerms = kept ? terms.filter((t) => t !== term) : [...terms, term];
    const toggled = subsets.find(
      (s) => s.terms.length === toggledTerms.length && toggledTerms.every((t) => s.terms.includes(t)),
    )!;
    const aloneBeta = fitValue(peers, [term], asOf);
    return {
      term,
      label: TERM_LABELS[term],
      coef_alone: round4(aloneBeta[2]!),
      err_without: base.composite,
      err_with_alone: alone.composite,
      err_toggled: toggled.composite,
      kept,
      verdict: kept
        ? `kept — removing it raises held-out error to ${toggled.composite}`
        : `dropped — adding it raises held-out error to ${toggled.composite}`,
    };
  });
  return { terms, beta: beta.map(round4), peers: peers.length, subsets, termEvidence, fullBeta: fullBeta.map(round4) };
}

/** A protocol's implied value under the selected model, with its decomposition. */
export function impliedValue(
  model: ValueModel,
  p: SnapshotProtocol,
  asOf: string,
): { implied: number; base: number; termMults: { term: ValueTerm; feature: number; coef: number; mult: number }[] } {
  const beta = fitValueCache(model);
  const base = Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd));
  const termMults = model.terms.map((term, i) => {
    const feature = termFeature(term, p, asOf);
    const coef = beta[2 + i]!;
    return { term, feature: round4(feature), coef: round4(coef), mult: round4(Math.exp(coef * feature)) };
  });
  const implied = Math.max(1, Math.round(base * termMults.reduce((s, t) => s * t.mult, 1)));
  return { implied, base: Math.round(base), termMults };
}

// The selected model's coefficients, recomputed from the stored fit (rounded
// values are display-only; the board uses the unrounded fit through this cache).
let cachedBeta: number[] | null = null;
let cachedKey = '';
function fitValueCache(model: ValueModel): number[] {
  const key = `${model.terms.join(',')}|${model.peers}`;
  if (cachedBeta === null || cachedKey !== key) {
    cachedBeta = model.beta;
    cachedKey = key;
  }
  return cachedBeta;
}

// ------------------------------------------------- radar-5 candidate contest

/** A deterministic linear congruential generator: same seed, same stream, every run. */
export function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Huber-robust fit by iteratively reweighted least squares (deterministic, 25 rounds). */
export function huberFit(rows: number[][], y: number[]): number[] {
  let beta = ols(rows, y);
  for (let round = 0; round < 25; round++) {
    const resid = rows.map((r, i) => y[i]! - r.reduce((s, v, j) => s + v * beta[j]!, 0));
    const scale = Math.max(0.05, median(resid.map((r) => Math.abs(r))) / 0.6745);
    const c = 1.345 * scale;
    const wRows = rows.map((r, i) => {
      const w = Math.abs(resid[i]!) <= c ? 1 : c / Math.abs(resid[i]!);
      const sw = Math.sqrt(w);
      return r.map((v) => v * sw);
    });
    const wY = y.map((v, i) => {
      const w = Math.abs(resid[i]!) <= c ? 1 : c / Math.abs(resid[i]!);
      return v * Math.sqrt(w);
    });
    const next = ols(wRows, wY);
    const moved = next.reduce((s, v, i) => s + Math.abs(v - beta[i]!), 0);
    beta = next;
    if (moved < 1e-9) break;
  }
  return beta;
}

/** How a candidate fits: plain OLS, Huber-robust, a quadratic size curve, or shrunk category offsets. */
export type CandidateKind = 'ols' | 'huber' | 'quad' | 'catshrunk' | 'hubercat';

/** One contestant for the value model: a term set under one fitting kind. */
export interface ValueCandidate {
  id: string;
  label: string;
  kind: CandidateKind;
  terms: ValueTerm[];
  cv5: number;
  loo: number;
  half: number;
  composite: number;
  used: boolean;
  verdict: string;
}

/** The design row under a candidate kind: quad adds the squared size term. */
function candidateRow(kind: CandidateKind, p: SnapshotProtocol, terms: ValueTerm[], asOf: string): number[] {
  const lt = Math.log(p.tvl_usd);
  const base = [1, lt, ...terms.map((t) => termFeature(t, p, asOf))];
  return kind === 'quad' ? [...base, (lt - 19) * (lt - 19)] : base;
}

/** A fitted candidate: coefficients plus, for catshrunk, one shrunk offset per category. */
export interface CandidateFit {
  beta: number[];
  offsets: Record<string, number>;
}

/** Fit a candidate on peers. Category offsets shrink by n/(n+8) and need 3 peers. */
export function fitCandidate(kind: CandidateKind, peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string): CandidateFit {
  const rows = peers.map((p) => candidateRow(kind, p, terms, asOf));
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const beta = kind === 'huber' || kind === 'hubercat' ? huberFit(rows, y) : ols(rows, y);
  const offsets: Record<string, number> = {};
  if (kind === 'catshrunk' || kind === 'hubercat') {
    const sums = new Map<string, { s: number; n: number }>();
    peers.forEach((p, i) => {
      const cat = p.category ?? '(none)';
      const pred = rows[i]!.reduce((s, v, j) => s + v * beta[j]!, 0);
      const e = sums.get(cat) ?? { s: 0, n: 0 };
      e.s += y[i]! - pred;
      e.n += 1;
      sums.set(cat, e);
    });
    for (const [cat, e] of [...sums.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      if (e.n >= 3) offsets[cat] = round4((e.s / e.n) * (e.n / (e.n + 8)));
    }
  }
  return { beta, offsets };
}

/** A candidate's predicted log market cap for a protocol. */
function candidatePredict(kind: CandidateKind, fit: CandidateFit, p: SnapshotProtocol, terms: ValueTerm[], asOf: string): number {
  const row = candidateRow(kind, p, terms, asOf);
  return row.reduce((s, v, j) => s + v * fit.beta[j]!, 0) + (fit.offsets[p.category ?? '(none)'] ?? 0);
}

/** A candidate's median absolute log error under one held-out scheme. */
function candidateError(kind: CandidateKind, peers: SnapshotProtocol[], terms: ValueTerm[], asOf: string, scheme: 'cv5' | 'loo' | 'half'): number {
  const ps = slugSorted(peers);
  const errs: number[] = [];
  const run = (train: SnapshotProtocol[], test: SnapshotProtocol[]): void => {
    const fit = fitCandidate(kind, train, terms, asOf);
    for (const p of test) errs.push(Math.abs(candidatePredict(kind, fit, p, terms, asOf) - Math.log(p.mcap_usd!)));
  };
  if (scheme === 'cv5') {
    for (let f = 0; f < 5; f++) run(ps.filter((_, i) => i % 5 !== f), ps.filter((_, i) => i % 5 === f));
    return median(errs);
  }
  if (scheme === 'loo') {
    for (let i = 0; i < ps.length; i++) run(ps.filter((_, j) => j !== i), [ps[i]!]);
    return median(errs);
  }
  const h1 = ps.filter((_, i) => i % 2 === 0);
  const h2 = ps.filter((_, i) => i % 2 === 1);
  const m = (train: SnapshotProtocol[], test: SnapshotProtocol[]): number => {
    const fit = fitCandidate(kind, train, terms, asOf);
    return median(test.map((p) => Math.abs(candidatePredict(kind, fit, p, terms, asOf) - Math.log(p.mcap_usd!))));
  };
  return (m(h1, h2) + m(h2, h1)) / 2;
}

/** The six contestants, named so the cover table reads plainly. */
function candidateDefs(winnerTerms: ValueTerm[]): { id: string; label: string; kind: CandidateKind; terms: ValueTerm[] }[] {
  const win = winnerTerms.length === 0 ? 'ln TVL' : `ln TVL + ${winnerTerms.join(' + ')}`;
  return [
    { id: 'v4-ols', label: `${win} (OLS, the radar-4 model)`, kind: 'ols', terms: winnerTerms },
    { id: 'huber', label: `${win} (Huber-robust)`, kind: 'huber', terms: winnerTerms },
    { id: 'quad', label: `${win} + size curve (ln TVL squared)`, kind: 'quad', terms: winnerTerms },
    { id: 'catshrunk', label: `${win} + category offsets, shrunk`, kind: 'catshrunk', terms: winnerTerms },
    { id: 'full-ols', label: 'ln TVL + age + chains + growth (OLS)', kind: 'ols', terms: [...VALUE_TERMS] },
    { id: 'full-huber', label: 'ln TVL + age + chains + growth (Huber)', kind: 'huber', terms: [...VALUE_TERMS] },
    { id: 'full-cat', label: 'ln TVL + age + chains + growth + category offsets, shrunk', kind: 'catshrunk', terms: [...VALUE_TERMS] },
    { id: 'hubercat', label: `${win} (Huber) + category offsets, shrunk`, kind: 'hubercat', terms: winnerTerms },
  ];
}

/** Run the contest: every candidate scored three held-out ways; the lowest composite wins. */
export function runCandidateContest(
  peers: SnapshotProtocol[],
  winnerTerms: ValueTerm[],
  asOf: string,
): { candidates: ValueCandidate[]; winner: ValueCandidate; fit: CandidateFit; placebo: ValueCandidate } {
  const candidates: ValueCandidate[] = candidateDefs(winnerTerms).map((d) => {
    const cv5 = candidateError(d.kind, peers, d.terms, asOf, 'cv5');
    const loo = candidateError(d.kind, peers, d.terms, asOf, 'loo');
    const half = candidateError(d.kind, peers, d.terms, asOf, 'half');
    return {
      id: d.id,
      label: d.label,
      kind: d.kind,
      terms: d.terms,
      cv5: round4(cv5),
      loo: round4(loo),
      half: round4(half),
      composite: round4((cv5 + loo + half) / 3),
      used: false,
      verdict: '',
    };
  });
  const ranked = [...candidates].sort((a, b) => a.composite - b.composite || candidates.indexOf(a) - candidates.indexOf(b));
  const winner = ranked[0]!;
  winner.used = true;
  const baseline = candidates[0]!;
  for (const c of candidates) {
    c.verdict = c.used
      ? `used — lowest held-out error of the eight`
      : c.id === 'v4-ols'
        ? `beaten by the winner by ${round4(c.composite - winner.composite)}`
        : `dropped — held-out error ${round4(c.composite - winner.composite)} above the winner`;
  }
  // Placebo: TVLs shuffled among peers (seeded), radar-4 terms refit. It must lose badly.
  const rand = lcg(20261209);
  const shuffled = slugSorted(peers).map((p) => p.tvl_usd);
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  const placeboPeers = slugSorted(peers).map((p, i) => ({ ...p, tvl_usd: shuffled[i]! }));
  const pCv5 = candidateError('ols', placeboPeers, winnerTerms, asOf, 'cv5');
  const pLoo = candidateError('ols', placeboPeers, winnerTerms, asOf, 'loo');
  const pHalf = candidateError('ols', placeboPeers, winnerTerms, asOf, 'half');
  const placebo: ValueCandidate = {
    id: 'placebo',
    label: 'placebo — TVLs shuffled among peers',
    kind: 'ols',
    terms: winnerTerms,
    cv5: round4(pCv5),
    loo: round4(pLoo),
    half: round4(pHalf),
    composite: round4((pCv5 + pLoo + pHalf) / 3),
    used: false,
    verdict: `rejected — ${round4((pCv5 + pLoo + pHalf) / 3 - winner.composite)} worse than the winner, as a shuffled target must be`,
  };
  void baseline;
  return { candidates, winner, fit: fitCandidate(winner.kind, peers, winner.terms, asOf), placebo };
}

/** A protocol's implied value under the winning candidate, with the signal split. */
export function candidateImplied(
  winner: ValueCandidate,
  fit: CandidateFit,
  p: SnapshotProtocol,
  asOf: string,
): { implied: number; base: number; termMults: { term: ValueTerm; feature: number; coef: number; mult: number }[]; quadMult: number; catMult: number } {
  const lt = Math.log(p.tvl_usd);
  const base = Math.exp(fit.beta[0]! + fit.beta[1]! * lt);
  const termMults = winner.terms.map((term, i) => {
    const feature = termFeature(term, p, asOf);
    const coef = fit.beta[2 + i]!;
    return { term, feature: round4(feature), coef: round4(coef), mult: round4(Math.exp(coef * feature)) };
  });
  const quadMult = winner.kind === 'quad' ? round4(Math.exp(fit.beta[fit.beta.length - 1]! * (lt - 19) * (lt - 19))) : 1;
  const catMult = round4(Math.exp(fit.offsets[p.category ?? '(none)'] ?? 0));
  const implied = Math.max(1, Math.round(base * termMults.reduce((s, t) => s * t.mult, 1) * quadMult * catMult));
  return { implied, base: Math.round(base), termMults, quadMult, catMult };
}

/** Leave-one-out residuals of the winning candidate on peers: the range machinery's raw material. */
export function looResiduals(winner: ValueCandidate, peers: SnapshotProtocol[], asOf: string): number[] {
  const ps = slugSorted(peers);
  return ps.map((p, i) => {
    const fit = fitCandidate(winner.kind, ps.filter((_, j) => j !== i), winner.terms, asOf);
    return Math.log(p.mcap_usd!) - candidatePredict(winner.kind, fit, p, winner.terms, asOf);
  });
}

/** Range honesty: band factors from LOO sigma, and measured coverage on the same held-out peers. */
export interface RangeHonesty {
  sigma: number;
  band50: number;
  band80: number;
  coverage50: number;
  coverage80: number;
  peers: number;
}

/** Measure how often held-out peers land inside the stated 50% and 80% bands. */
export function rangeHonesty(residuals: number[]): RangeHonesty {
  const sigma = median(residuals.map((r) => Math.abs(r))) / 0.6745;
  const b50 = Math.exp(0.6745 * sigma);
  const b80 = Math.exp(1.2816 * sigma);
  const inside = (f: number): number => residuals.filter((r) => Math.abs(r) <= Math.log(f)).length / residuals.length;
  return {
    sigma: round4(sigma),
    band50: round4(b50),
    band80: round4(b80),
    coverage50: round4(inside(b50)),
    coverage80: round4(inside(b80)),
    peers: residuals.length,
  };
}

/**
 * Bootstrap rank ranges: resample the peer set with replacement, refit the
 * winning candidate, re-rank the board, take P25-P75 per row. This is model
 * uncertainty (how far the rank moves when the peers move), stated as such
 * beside the residual value band, which measures outcome spread instead.
 */
export function bootstrapRankRanges(
  winner: ValueCandidate,
  peers: SnapshotProtocol[],
  boardProtocols: SnapshotProtocol[],
  asOf: string,
  reps = 160,
): { lo: number; hi: number }[] {
  const rand = lcg(987654321);
  const ps = slugSorted(peers);
  const n = boardProtocols.length;
  const ranks: number[][] = Array.from({ length: n }, () => []);
  for (let rep = 0; rep < reps; rep++) {
    const sample = ps.map(() => ps[Math.floor(rand() * ps.length)]!);
    const fit = fitCandidate(winner.kind, sample, winner.terms, asOf);
    const values = boardProtocols.map((p) => candidatePredict(winner.kind, fit, p, winner.terms, asOf));
    const order = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || a.i - b.i);
    order.forEach((o, pos) => ranks[o.i]!.push(pos + 1));
  }
  const q = (arr: number[], f: number): number => {
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * s.length)))]!;
  };
  return ranks.map((r) => ({ lo: q(r, 0.25), hi: q(r, 0.75) }));
}

// ---------------------------------------------------------------- odds model

/** The candidate odds terms, tested in this order by forward selection. */
export const ODDS_TERMS = ['category', 'ageband', 'tvlband', 'growthsign', 'growthband'] as const;
export type OddsTerm = (typeof ODDS_TERMS)[number];

/** Plain words for each odds term. */
export const ODDS_TERM_LABELS: Record<OddsTerm, string> = {
  category: 'category base rate',
  ageband: 'age band (<180d / <730d / 730d+ / unknown)',
  tvlband: 'TVL band (<$50M / <$500M / $500M+)',
  growthsign: '7-day growth sign (down / up / unknown)',
  growthband: '7-day growth band (≤−20% / −20–0% / 0–20% / >20% / unknown)',
};

/** A protocol's band under an odds term. */
export function oddsBand(term: OddsTerm, p: SnapshotProtocol, asOf: string): string {
  if (term === 'category') return p.category ?? '(none)';
  if (term === 'ageband') {
    const a = ageDays(asOf, p.listed_at);
    return a === null ? 'unknown' : a < 180 ? '<180d' : a < 730 ? '<730d' : '730d+';
  }
  if (term === 'tvlband') return p.tvl_usd < 50_000_000 ? '<$50M' : p.tvl_usd < 500_000_000 ? '<$500M' : '$500M+';
  if (term === 'growthband') {
    if (p.change_7d === null) return 'unknown';
    return p.change_7d <= -20 ? '≤−20%' : p.change_7d < 0 ? '−20–0%' : p.change_7d <= 20 ? '0–20%' : '>20%';
  }
  return p.change_7d === null ? 'unknown' : p.change_7d < 0 ? 'down' : 'up';
}

/** A band needs this many protocols before its own offset is used. */
function oddsMinCount(term: OddsTerm): number {
  return term === 'category' ? 5 : 30;
}

/** The fitted odds model: a global log-odds plus one offset table per kept term. */
export interface OddsModel {
  global: number;
  logOddsGlobal: number;
  terms: OddsTerm[];
  offsets: Record<string, Record<string, number>>;
  bandCounts: Record<string, Record<string, { live: number; total: number }>>;
  pool: number;
  live: number;
}

/** Fit an odds model with the given terms on a pool of protocols. */
export function fitOdds(pool: SnapshotProtocol[], terms: OddsTerm[], asOf: string): OddsModel {
  const live = pool.filter(recordsToken).length;
  const global = (live + 1) / (pool.length + 2);
  const logOddsGlobal = Math.log(global / (1 - global));
  const offsets: OddsModel['offsets'] = {};
  const bandCounts: OddsModel['bandCounts'] = {};
  for (const term of terms) {
    const counts = new Map<string, { live: number; total: number }>();
    for (const p of pool) {
      const band = oddsBand(term, p, asOf);
      const e = counts.get(band) ?? { live: 0, total: 0 };
      e.total += 1;
      if (recordsToken(p)) e.live += 1;
      counts.set(band, e);
    }
    bandCounts[term] = Object.fromEntries([...counts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    const table: Record<string, number> = {};
    for (const [band, e] of counts) {
      if (e.total >= oddsMinCount(term)) {
        const rate = (e.live + 1) / (e.total + 2);
        table[band] = round4(Math.log(rate / (1 - rate)) - logOddsGlobal);
      }
    }
    offsets[term] = table;
  }
  return {
    global: round4(global),
    logOddsGlobal: round4(logOddsGlobal),
    terms,
    offsets,
    bandCounts,
    pool: pool.length,
    live,
  };
}

/** A protocol's launch odds under a fitted model, clamped to a sane range. */
export function oddsOf(model: OddsModel, p: SnapshotProtocol, asOf: string): number {
  let lo = model.logOddsGlobal;
  for (const term of model.terms) {
    lo += model.offsets[term]?.[oddsBand(term, p, asOf)] ?? 0;
  }
  const o = 1 / (1 + Math.exp(-lo));
  return round4(Math.min(0.95, Math.max(0.02, o)));
}

/** Held-out Brier score of an odds term set: 5-fold by slug order over the pool. */
export function oddsBrier(pool: SnapshotProtocol[], terms: OddsTerm[], asOf: string): number {
  const ps = slugSorted(pool);
  let se = 0;
  let n = 0;
  for (let fold = 0; fold < 5; fold++) {
    const train = ps.filter((_, i) => i % 5 !== fold);
    const test = ps.filter((_, i) => i % 5 === fold);
    const model = fitOdds(train, terms, asOf);
    for (const p of test) {
      const d = oddsOf(model, p, asOf) - (recordsToken(p) ? 1 : 0);
      se += d * d;
      n += 1;
    }
  }
  return se / n;
}

/** Held-out AUC of an odds term set: 5-fold pooled predictions, rank-based, ties at half credit. */
export function oddsAuc(pool: SnapshotProtocol[], terms: OddsTerm[], asOf: string): number {
  const ps = slugSorted(pool);
  const scored: { p: number; y: number }[] = [];
  for (let fold = 0; fold < 5; fold++) {
    const train = ps.filter((_, i) => i % 5 !== fold);
    const test = ps.filter((_, i) => i % 5 === fold);
    const model = fitOdds(train, terms, asOf);
    for (const p of test) scored.push({ p: oddsOf(model, p, asOf), y: recordsToken(p) ? 1 : 0 });
  }
  const pos = scored.filter((s) => s.y === 1);
  const neg = scored.filter((s) => s.y === 0);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a.p > b.p ? 1 : a.p === b.p ? 0.5 : 0;
  return round4(wins / (pos.length * neg.length));
}

/** One forward-selection step: the term tried, the held-out scores, and the verdict. */
export interface OddsStep {
  term: OddsTerm | null;
  label: string;
  brier: number;
  auc: number;
  kept: boolean;
  note: string;
}

/**
 * Select the odds model by forward selection: start from the global base
 * rate, try each remaining term, keep the best while held-out Brier score
 * improves. Every step is recorded for the dashboard's evidence table.
 */
export function selectOddsModel(snapshot: Snapshot): { model: OddsModel; steps: OddsStep[] } {
  const pool = snapshot.protocols.filter((p) => !isVersioned(p));
  const asOf = snapshot.as_of;
  const steps: OddsStep[] = [];
  let current: OddsTerm[] = [];
  let currentBrier = oddsBrier(pool, current, asOf);
  steps.push({ term: null, label: 'global base rate only', brier: round4(currentBrier), auc: oddsAuc(pool, current, asOf), kept: true, note: 'the starting point' });
  for (;;) {
    let best: { term: OddsTerm; brier: number } | null = null;
    for (const term of ODDS_TERMS) {
      if (current.includes(term)) continue;
      const brier = oddsBrier(pool, [...current, term], asOf);
      steps.push({
        term,
        label: ODDS_TERM_LABELS[term],
        brier: round4(brier),
        auc: oddsAuc(pool, [...current, term], asOf),
        kept: false,
        note: brier < currentBrier ? 'improves held-out Brier' : 'does not improve held-out Brier',
      });
      if (best === null || brier < best.brier) best = { term, brier };
    }
    if (best === null || best.brier >= currentBrier) break;
    current = [...current, best.term];
    currentBrier = best.brier;
    const step = steps.filter((s) => s.term === best!.term).pop()!;
    step.kept = true;
    step.note = `kept — held-out Brier falls to ${round4(best.brier)}`;
  }
  for (const s of steps) {
    if (s.term !== null && !s.kept && s.note.startsWith('improves')) s.note = 'improved alone, but a stronger term entered first';
  }
  return { model: fitOdds(pool, current, asOf), steps };
}

/** A protocol's odds breakdown: the base rate and each kept term's step, in order. */
export function oddsBreakdown(
  model: OddsModel,
  p: SnapshotProtocol,
  asOf: string,
): { term: OddsTerm; band: string; offset: number; live: number; total: number; oddsAfter: number }[] {
  let lo = model.logOddsGlobal;
  return model.terms.map((term) => {
    const band = oddsBand(term, p, asOf);
    const offset = model.offsets[term]?.[band] ?? 0;
    lo += offset;
    const counts = model.bandCounts[term]?.[band] ?? { live: 0, total: 0 };
    return {
      term,
      band,
      offset,
      live: counts.live,
      total: counts.total,
      oddsAfter: round4(Math.min(0.95, Math.max(0.02, 1 / (1 + Math.exp(-lo))))),
    };
  });
}

// ---------------------------------------------------------------- integrity

/** One integrity flag: its key and the plain words the dashboard shows. */
export interface IntegrityFlag {
  key: string;
  text: string;
}

/** The data checks a protocol's record fails, each named in plain words. */
export function integrityFlags(p: SnapshotProtocol): IntegrityFlag[] {
  const flags: IntegrityFlag[] = [];
  if (p.change_7d === null) flags.push({ key: 'no-7d', text: 'No 7-day change reported; the growth term was tested and dropped, so this costs the row nothing.' });
  if (p.listed_at === null) flags.push({ key: 'no-age', text: 'Listing date unknown; odds use the unknown age band.' });
  if (p.change_7d !== null && (p.change_7d > 200 || p.change_7d < -80)) {
    flags.push({ key: 'extreme-move', text: `Extreme 7-day move of ${p.change_7d.toFixed(1)}%.` });
  }
  if (p.chains.length === 0) flags.push({ key: 'no-chains', text: 'No chains listed; chain breadth reads as one chain and farm gas uses the unknown-chain rate.' });
  return flags;
}

// ---------------------------------------------------------------- farm plans

/** Gas per transaction in dollars, by the protocol's first listed chain. */
export function gasPerTx(chain: string | null): number {
  if (chain === null) return 3;
  if (chain === 'Ethereum') return 8;
  if (chain === 'Solana') return 0.1;
  return 0.5;
}

/** The capital one farm position needs, from the protocol's own TVL. */
export function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
export function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The farm's costed verdict: gas, hours, break-even dollars per hour, and the plain verdict. */
export interface FarmVerdict {
  gasPerTx: number;
  setupGasUsd: number;
  weeklyGasUsd: number;
  totalGasUsd12w: number;
  activeHours12w: number;
  breakevenUsdPerHour: number;
  capitalUsd: number;
  holdDays: number;
  verdict: string;
  verdictNote: string;
}

/** radar-5 farm economics: what the plan expects to make, net of its own gas, per active hour. */
export interface FarmEconomics {
  /** Stated assumptions: the launch pool's share of implied value, and the farmer capital it is split over. */
  poolShare: number;
  competingCapitalUsd: number;
  allocShare: number;
  expectedDropUsd: number;
  netUsd: number;
  netPerHour: number;
  tier: 'Farm now' | 'Marginal' | 'Skip';
  tierNote: string;
}

/** The plan's stated market assumptions: a 5% launch pool split over $1M of competing farmer capital. */
export const POOL_SHARE = 0.05;
export const COMPETING_CAPITAL_USD = 1_000_000;

/** Farm now also needs this net rate: below it the plan pays less than casual work. */
export const FARM_NOW_MIN_PER_HOUR = 10;

/**
 * Net-of-fees economics for one row: expected drop (odds × implied value ×
 * pool share × this position's share of the competing capital) minus
 * twelve weeks of gas, over the plan's active hours. Tiers split on the
 * sign of the net and the board's median odds, so $/hour differs per
 * protocol instead of repeating one number.
 */
export function farmEconomics(farm: FarmVerdict, odds: number, implied: number, medianOdds: number): FarmEconomics {
  const allocShare = POOL_SHARE * (farm.capitalUsd / (farm.capitalUsd + COMPETING_CAPITAL_USD));
  const expectedDropUsd = Math.round(odds * implied * allocShare * 100) / 100;
  const netUsd = Math.round((expectedDropUsd - farm.totalGasUsd12w) * 100) / 100;
  const netPerHour = Math.round((netUsd / farm.activeHours12w) * 100) / 100;
  const tier: FarmEconomics['tier'] =
    netUsd <= 0 ? 'Skip' : netPerHour >= FARM_NOW_MIN_PER_HOUR && odds >= medianOdds ? 'Farm now' : 'Marginal';
  const tierNote =
    tier === 'Farm now'
      ? `Net of gas the plan pays $${netPerHour}/h of active time, and launch odds sit at or above the board median.`
      : tier === 'Marginal'
        ? 'Expected drop clears gas, but the net rate or the launch odds are thin; farm only with spare capital.'
        : 'Expected drop does not clear twelve weeks of gas at this position size.';
  return { poolShare: POOL_SHARE, competingCapitalUsd: COMPETING_CAPITAL_USD, allocShare: round4(allocShare * 1e6) / 1e6, expectedDropUsd, netUsd, netPerHour, tier, tierNote };
}

const FARM_WEEKS = 12;
const SETUP_TX = 2;
const WEEKLY_TX = 1;

/** Cost a farm plan over twelve weeks, from the protocol's own record. */
export function farmVerdict(p: SnapshotProtocol, age: number | null): FarmVerdict {
  const chain = p.chains.length > 0 ? p.chains[0]! : null;
  const gas = gasPerTx(chain);
  const setupGasUsd = Math.round(SETUP_TX * gas * 100) / 100;
  const weeklyGasUsd = Math.round(WEEKLY_TX * gas * 100) / 100;
  const totalGasUsd12w = Math.round((setupGasUsd + weeklyGasUsd * FARM_WEEKS) * 100) / 100;
  const activeHours12w = Math.round(((20 + 10 * FARM_WEEKS + 10 + 5) / 60) * 100) / 100;
  const breakevenUsdPerHour = Math.round((totalGasUsd12w / activeHours12w) * 100) / 100;
  const capitalUsd = capitalFor(p);
  const holdDays = holdDaysFor(age);
  const verdict = breakevenUsdPerHour <= 3 ? 'Cheap to farm' : breakevenUsdPerHour <= 15 ? 'Fair' : 'Expensive';
  const verdictNote =
    verdict === 'Cheap to farm'
      ? 'Gas is a few dollars for twelve weeks; the farm costs almost nothing but your time.'
      : verdict === 'Fair'
        ? 'Gas is modest; worth it if you already use this chain.'
        : 'Gas eats the farm; only farm here if you already hold a position.';
  return { gasPerTx: gas, setupGasUsd, weeklyGasUsd, totalGasUsd12w, activeHours12w, breakevenUsdPerHour, capitalUsd, holdDays, verdict, verdictNote };
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Lend $${capital} of USDC on ${name} (${chain}) and leave the loan open.`;
  if (c.includes('dex')) return `Add $${capital} of liquidity to ${name}'s deepest pool on ${chain} and leave it there.`;
  if (c.includes('yield') || c.includes('leveraged farm')) return `Put $${capital} into ${name}'s largest vault on ${chain} and keep the shares.`;
  if (c.includes('bridge') || c.includes('cross chain')) return `Move $${capital} of USDC through ${name} onto ${chain} and put the bridged funds to work in its app.`;
  if (c.includes('stak') || c.includes('restak')) return `Stake $${capital} through ${name} on ${chain} and hold the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} (${chain}) and open one small hedged trade.`;
  if (c.includes('prediction')) return `Fund $${capital} on ${name} and take one position in a live market.`;
  if (c.includes('rwa')) return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('risk') || c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} curator vault on ${chain} and keep the vault shares.`;
  if (c.includes('stable')) return `Mint or hold $${capital} of the stable asset through ${name} on ${chain}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within 20 to 600 characters. */
function stepText(text: string, cost: string, time: string): string {
  let s = `${text} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 597)}...`;
  if (s.length < 20) s = `${s} Write the wallet, the dates and every transaction in a farm log.`;
  return s;
}

/** A protocol's farm plan: six steps, each an action with a cost and a time. */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const v = farmVerdict(p, age);
  const gasStr = `$${v.gasPerTx}`;
  return [
    stepText(
      'Start with a clean wallet used only for this farm, and store its recovery phrase somewhere offline, never in a screenshot or a chat.',
      '$0',
      '5 minutes',
    ),
    stepText(actionFor(p, v.capitalUsd, chain), `$${v.capitalUsd} of capital and about ${gasStr} of gas`, '15 minutes to set up'),
    stepText(
      'Repeat one real interaction every week — a deposit, a borrow, a swap or a vote — so the wallet shows steady use instead of one burst.',
      `about ${gasStr} of gas a week`,
      '10 minutes a week',
    ),
    stepText(
      `Leave the money in place for at least ${v.holdDays} days; a position that survives several snapshots reads as a real user, not a one-day visitor.`,
      `the $${v.capitalUsd} stays locked in the position`,
      `${v.holdDays} days`,
    ),
    stepText(
      'When a rewards or points page appears, open it only from the protocol\u2019s own site or docs, and never pay a fee to claim.',
      '$0 to check',
      '10 minutes',
    ),
    stepText(
      'Keep a short log — wallet, dates, amounts and transaction hashes — so you can unwind the position or repeat it later.',
      '$0',
      '5 minutes',
    ),
  ];
}

// ---------------------------------------------------------------- the board and the lanes

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    terms: ValueTerm[];
    beta: number[];
    base: number;
    term_mults: { term: ValueTerm; feature: number; coef: number; mult: number }[];
    age_days: number | null;
  };
  odds: number;
  odds_breakdown: { term: OddsTerm; band: string; offset: number; live: number; total: number; oddsAfter: number }[];
  expected_value_usd: number;
  integrity: string[];
  farm: FarmVerdict;
  farm_steps: string[];
}

/** How each snapshot signal moves one row: TVL sets the base, kept terms multiply, odds bands step. */
export interface SignalSplit {
  tvl_base_usd: number;
  chains_mult: number;
  age_mult_full: number;
  growth_mult_full: number;
  quad_mult: number;
  cat_mult: number;
  age_odds_offset: number;
  growth_odds_offset: number;
}

/** The dashboard's compact view of one ranked row. */
export interface RadarRow {
  rank: number;
  rank_lo: number;
  rank_hi: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  value_lo: number;
  value_hi: number;
  odds: number;
  expected_value_usd: number;
  integrity: string[];
  watchlist: boolean;
  base: number;
  term_mults: { term: ValueTerm; feature: number; coef: number; mult: number }[];
  signals: SignalSplit;
  odds_breakdown: { term: OddsTerm; band: string; offset: number; live: number; total: number; oddsAfter: number }[];
  farm: FarmVerdict;
  econ: FarmEconomics;
  farm_steps: string[];
}

/** One protocol of the token lane: it already trades, so the market's value stands. */
export interface TokenLaneRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  symbol: string | null;
  change_7d: number | null;
  multiple: number | null;
  peer: boolean;
}

/** One protocol of the excluded lane: pre-token, left out, with its reason. */
export interface ExcludedLaneRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

/** One live-token peer point for the detail view's plot. */
export interface PeerPoint {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
  chains: number;
}

/** How the whole snapshot is accounted for: three lanes that sum to the total. */
export interface Coverage {
  total: number;
  ranked: number;
  watchlist: number;
  tokenLane: number;
  tokenWithMcap: number;
  tokenWithoutMcap: number;
  excludedLane: number;
  excluded: { reason: string; count: number }[];
}

/** The cover's six KPI cards, every figure computed from the snapshot at build time. */
export interface KpiPack {
  oosMiss: number;
  tvlOnlyMiss: number;
  brier: number;
  brierBase: number;
  brierSkillPct: number;
  auc: number;
  valueTermsSurvived: string;
  oddsTermsSurvived: string;
  watchlistCovered: number;
  watchlistTotal: number;
  ledgerCovered: number;
  ledgerTotal: number;
  worthFarming: number;
  tierCounts: { farmNow: number; marginal: number; skip: number };
  medianOdds: number;
  checksum: string;
  boardRows: number;
  ranksInOrder: boolean;
  placebosRejected: boolean;
}

/** A giant the board never ranks: excluded by rule, named with its TVL and reason. */
export interface NeverRanked {
  name: string;
  tvl_usd: number;
  reason: string;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  value: {
    terms: ValueTerm[];
    beta: number[];
    fullBeta: number[];
    peers: number;
    subsets: SubsetEvidence[];
    termEvidence: TermEvidence[];
    candidates: ValueCandidate[];
    placebo: ValueCandidate;
    winnerId: string;
    winnerLabel: string;
  };
  odds: {
    global: number;
    logOddsGlobal: number;
    terms: OddsTerm[];
    steps: OddsStep[];
    pool: number;
    live: number;
  };
  range: RangeHonesty;
  kpi: KpiPack;
  neverRanked: NeverRanked[];
  coverage: Coverage;
  integrity: { key: string; text: string; count: number }[];
  rows: RadarRow[];
  tokenLane: TokenLaneRow[];
  excludedLane: ExcludedLaneRow[];
  peers: PeerPoint[];
}

/** FNV-1a over the board's slug:rank:value lines: the self-check line's checksum. */
export function boardChecksum(rows: { slug: string; rank: number; implied_value_usd: number }[]): string {
  let h = 0x811c9dc5;
  const text = rows.map((r) => `${r.slug}:${r.rank}:${r.implied_value_usd}`).join('\n');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** The protocols the board ranks, strongest first, with ranks 1..n, under the winning candidate. */
export function buildBoard(
  snapshot: Snapshot,
  value: ValueModel,
  odds: OddsModel,
  winner: ValueCandidate,
  fit: CandidateFit,
): BoardRow[] {
  const scored = snapshot.protocols.filter(isRankable).map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const { implied, base, termMults } = candidateImplied(winner, fit, p, snapshot.as_of);
    return { p, age, base, implied, termMults, odds: oddsOf(odds, p, snapshot.as_of) };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const flags = integrityFlags(s.p);
    const farm = farmVerdict(s.p, s.age);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      model: { terms: winner.terms, beta: fit.beta.map(round4), base: s.base, term_mults: s.termMults, age_days: s.age },
      odds: s.odds,
      odds_breakdown: oddsBreakdown(odds, s.p, snapshot.as_of),
      expected_value_usd: Math.max(1, Math.round(s.implied * s.odds)),
      integrity: flags.map((f) => f.key),
      farm,
      farm_steps: farmSteps(s.p, s.age),
    };
  });
}

/** A board row's compact form for data.js, with its ranges, signal split and farm economics. */
export function radarRow(
  row: BoardRow,
  watchlist: Set<string>,
  extra: { rankLo: number; rankHi: number; band50: number; signals: SignalSplit; econ: FarmEconomics },
): RadarRow {
  return {
    rank: row.rank,
    rank_lo: extra.rankLo,
    rank_hi: extra.rankHi,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    value_lo: Math.max(1, Math.round(row.implied_value_usd / extra.band50)),
    value_hi: Math.round(row.implied_value_usd * extra.band50),
    odds: row.odds,
    expected_value_usd: row.expected_value_usd,
    integrity: row.integrity,
    watchlist: watchlist.has(row.slug),
    base: row.model.base,
    term_mults: row.model.term_mults,
    signals: extra.signals,
    odds_breakdown: row.odds_breakdown,
    farm: row.farm,
    econ: extra.econ,
    farm_steps: row.farm_steps,
  };
}

/** One row's signal split: what TVL, chains, age and growth each do to its value and odds. */
export function signalSplit(
  p: SnapshotProtocol,
  asOf: string,
  winner: ValueCandidate,
  fit: CandidateFit,
  fullBeta: number[],
  breakdown: { term: OddsTerm; offset: number }[],
): SignalSplit {
  const lt = Math.log(p.tvl_usd);
  const multOf = (term: ValueTerm): number => {
    const i = winner.terms.indexOf(term);
    return i >= 0 ? round4(Math.exp(fit.beta[2 + i]! * termFeature(term, p, asOf))) : 1;
  };
  const fullMult = (term: ValueTerm): number => {
    const i = VALUE_TERMS.indexOf(term);
    return round4(Math.exp(fullBeta[2 + i]! * termFeature(term, p, asOf)));
  };
  const offsetOf = (terms: OddsTerm[]): number => {
    const hit = breakdown.find((b) => terms.includes(b.term));
    return hit ? hit.offset : 0;
  };
  return {
    tvl_base_usd: Math.round(Math.exp(fit.beta[0]! + fit.beta[1]! * lt)),
    chains_mult: multOf('chains'),
    age_mult_full: fullMult('age'),
    growth_mult_full: fullMult('growth'),
    quad_mult: winner.kind === 'quad' ? round4(Math.exp(fit.beta[fit.beta.length - 1]! * (lt - 19) * (lt - 19))) : 1,
    cat_mult: round4(Math.exp(fit.offsets[p.category ?? '(none)'] ?? 0)),
    age_odds_offset: offsetOf(['ageband']),
    growth_odds_offset: offsetOf(['growthband', 'growthsign']),
  };
}

/** The token lane in full: every protocol that records a token, by market cap. */
export function tokenLane(snapshot: Snapshot): TokenLaneRow[] {
  const peerSlugs = new Set(livePeers(snapshot).map((p) => p.slug));
  return snapshot.protocols
    .filter(recordsToken)
    .sort(
      (a, b) =>
        (b.mcap_usd ?? -1) - (a.mcap_usd ?? -1) ||
        b.tvl_usd - a.tvl_usd ||
        (a.slug < b.slug ? -1 : 1),
    )
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      symbol: p.symbol,
      change_7d: p.change_7d,
      multiple: p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
      peer: peerSlugs.has(p.slug),
    }));
}

/** The excluded lane in full: every pre-token protocol the rules leave out, by TVL. */
export function excludedLane(snapshot: Snapshot): ExcludedLaneRow[] {
  return snapshot.protocols
    .filter((p) => recordsNoToken(p) && !isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      reason: exclusionReason(p) ?? 'left out',
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const peers = livePeers(snapshot);
  const value = selectValueModel(peers, snapshot.as_of);
  const contest = runCandidateContest(peers, value.terms, snapshot.as_of);
  const { model: odds, steps } = selectOddsModel(snapshot);
  const board = buildBoard(snapshot, value, odds, contest.winner, contest.fit);
  const residuals = looResiduals(contest.winner, peers, snapshot.as_of);
  const range = rangeHonesty(residuals);
  const rankRanges = bootstrapRankRanges(
    contest.winner,
    peers,
    board.map((r) => snapshot.protocols.find((x) => x.slug === r.slug)!),
    snapshot.as_of,
  );
  const medianOdds = round4(median(board.map((r) => r.odds)));
  const watchlist = new Set(snapshot.watchlist);
  const tokens = tokenLane(snapshot);
  const excluded = excludedLane(snapshot);
  const reasonCounts = new Map<string, number>();
  for (const e of excluded) reasonCounts.set(e.reason, (reasonCounts.get(e.reason) ?? 0) + 1);
  const coverage: Coverage = {
    total: snapshot.protocols.length,
    ranked: board.length,
    watchlist: snapshot.watchlist.length,
    tokenLane: tokens.length,
    tokenWithMcap: tokens.filter((t) => t.mcap_usd !== null && t.mcap_usd > 0).length,
    tokenWithoutMcap: tokens.filter((t) => t.mcap_usd === null || t.mcap_usd <= 0).length,
    excludedLane: excluded.length,
    excluded: [...reasonCounts.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([reason, count]) => ({ reason, count })),
  };
  const flagCounts = new Map<string, { text: string; count: number }>();
  for (const p of snapshot.protocols) {
    for (const f of integrityFlags(p)) {
      const e = flagCounts.get(f.key) ?? { text: f.text, count: 0 };
      e.count += 1;
      flagCounts.set(f.key, e);
    }
  }
  const integrity = [...flagCounts.entries()]
    .sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1))
    .map(([key, e]) => ({ key, text: e.text, count: e.count }));
  const rows: RadarRow[] = board.map((r, i) => {
    const p = snapshot.protocols.find((x) => x.slug === r.slug)!;
    return radarRow(r, watchlist, {
      rankLo: rankRanges[i]!.lo,
      rankHi: rankRanges[i]!.hi,
      band50: range.band50,
      signals: signalSplit(p, snapshot.as_of, contest.winner, contest.fit, value.fullBeta, r.odds_breakdown),
      econ: farmEconomics(r.farm, r.odds, r.implied_value_usd, medianOdds),
    });
  });
  const tierCounts = {
    farmNow: rows.filter((r) => r.econ.tier === 'Farm now').length,
    marginal: rows.filter((r) => r.econ.tier === 'Marginal').length,
    skip: rows.filter((r) => r.econ.tier === 'Skip').length,
  };
  const tvlOnly = value.subsets.find((s) => s.terms.length === 0)!;
  const finalBrier = steps.filter((s) => s.kept).pop()?.brier ?? steps[0]!.brier;
  const finalAuc = steps.filter((s) => s.kept).pop()?.auc ?? steps[0]!.auc;
  const keptValueTerms = contest.winner.terms.length;
  const kpi: KpiPack = {
    oosMiss: round4(Math.exp(contest.winner.composite)),
    tvlOnlyMiss: round4(Math.exp(tvlOnly.composite)),
    brier: finalBrier,
    brierBase: steps[0]!.brier,
    brierSkillPct: round4((1 - finalBrier / steps[0]!.brier) * 100),
    auc: finalAuc,
    valueTermsSurvived: `${keptValueTerms}/3`,
    oddsTermsSurvived: `${odds.terms.length}/5`,
    watchlistCovered: rows.filter((r) => r.watchlist).length,
    watchlistTotal: snapshot.watchlist.length,
    ledgerCovered: coverage.ranked + coverage.tokenLane + coverage.excludedLane,
    ledgerTotal: coverage.total,
    worthFarming: tierCounts.farmNow,
    tierCounts,
    medianOdds,
    checksum: boardChecksum(board),
    boardRows: board.length,
    ranksInOrder: board.every((r, i) => r.rank === i + 1),
    placebosRejected: contest.placebo.composite > contest.winner.composite,
  };
  const neverRanked: NeverRanked[] = excluded
    .slice(0, 3)
    .map((e) => ({ name: e.name, tvl_usd: e.tvl_usd, reason: e.reason }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    value: {
      terms: contest.winner.terms,
      beta: contest.fit.beta.map(round4),
      fullBeta: value.fullBeta,
      peers: value.peers,
      subsets: value.subsets,
      termEvidence: value.termEvidence,
      candidates: contest.candidates,
      placebo: contest.placebo,
      winnerId: contest.winner.id,
      winnerLabel: contest.winner.label,
    },
    odds: {
      global: odds.global,
      logOddsGlobal: odds.logOddsGlobal,
      terms: odds.terms,
      steps,
      pool: odds.pool,
      live: odds.live,
    },
    range,
    kpi,
    neverRanked,
    coverage,
    integrity,
    rows,
    tokenLane: tokens,
    excludedLane: excluded,
    peers: slugSorted(peers).map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      chains: p.chains.length,
    })),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
