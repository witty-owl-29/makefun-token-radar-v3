// Token Radar radar-3: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol that records no token and is not a wrapped,
// staked, bridged or versioned product of a protocol whose token already
// trades. Everything else in the snapshot is accounted for, not ranked:
// protocols that record a token are the comparators the model is fitted on,
// and the pre-token protocols the rules leave out are listed with the reason
// each one is left out.
//
// The value model is fitted from the snapshot itself, never from a list of
// names. Eight candidate models are fitted and tested held out twice (once
// each way round a split of the live-token peers by slug), and the board
// uses the candidate with the lowest mean held-out error. The winner on
// this snapshot is a log-log regression of market cap on TVL, times a
// growth multiplier and a maturity multiplier:
//
//   implied = exp(alpha + beta * ln(tvl_usd)) * growthMult * maturityMult
//   growthMult   = 1 + clamp(change_7d, -60, 120) / 100 * 0.5
//   maturityMult = 0.6 + min(age_days, 1095) / 1095 * 0.4
//
// Launch odds come from the peers' own record: for a category, the share
// of its non-versioned protocols that already record a token, Laplace
// smoothed, with the global share as the fallback. Farm plans are costed
// per chain: gas per transaction is an assumption stated in the dashboard
// (Ethereum $8, Solana $0.10, every other chain $0.50, unknown $3), over
// 14 transactions in 12 weeks, and the verdict is the break-even dollars
// per hour of the farmer's active time.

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
export const MODEL_VERSION = 'radar-3';

/** Growth and maturity clamps, shared by every candidate model. */
export const GROWTH_WEIGHT = 0.5;
export const GROWTH_FLOOR = -60;
export const GROWTH_CAP = 120;
export const MATURITY_FLOOR = 0.6;
export const MATURITY_RANGE = 0.4;
export const MATURITY_DAYS = 1095;
export const UNKNOWN_AGE_DAYS = 365;

/** A category needs this many live peers before its own median is used. */
export const CATEGORY_MIN_PEERS = 3;
/** A category needs this many non-versioned protocols before its own odds are used. */
export const ODDS_MIN_PROTOCOLS = 5;
/** The flat multiple the starter used, kept as a bake-off candidate. */
export const FLAT_MULTIPLE = 0.25;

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

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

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

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Whether the record carries no token at all: no market cap, no CoinGecko id, no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether the record carries a token in any form (a market cap, a CoinGecko id or a symbol). */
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

/** Why a pre-token protocol is left out of the ranked board, or null when it is ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!recordsNoToken(p)) return 'records a token';
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (isVersioned(p)) return 'versioned pool';
  if (isWrappedProduct(p)) return 'wrapped or staked product';
  if (isExchangeNamed(p)) return 'exchange-named';
  return null;
}

/** The live-token peers the model is fitted on: a market cap, a TVL, a rankable category. */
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
  return sorted.length % 2 === 1
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The growth multiplier from a 7-day change, clamped, with a missing change read as flat. */
export function growthMultiplier(change7d: number | null): number {
  const g = Math.min(GROWTH_CAP, Math.max(GROWTH_FLOOR, finite(change7d, 0)));
  return 1 + (g / 100) * GROWTH_WEIGHT;
}

/** The maturity multiplier from an age in days, with an unknown age read as one year. */
export function maturityMultiplier(age: number | null): number {
  const a = age ?? UNKNOWN_AGE_DAYS;
  return MATURITY_FLOOR + (Math.min(Math.max(a, 0), MATURITY_DAYS) / MATURITY_DAYS) * MATURITY_RANGE;
}

// ---------------------------------------------------------------- fitting

/** The parameters of one fitted candidate model. */
export interface FitParams {
  globalMedian: number;
  categoryMedian: Record<string, number>;
  logAlpha: number;
  logBeta: number;
}

/** One candidate's held-out result, both ways round the split. */
export interface BakeoffRow {
  variant: string;
  h1_to_h2: number;
  h2_to_h1: number;
  mean: number;
}

/** The bake-off: every candidate, and which one the board uses. */
export interface Bakeoff {
  rows: BakeoffRow[];
  winner: string;
  peers: number;
}

/** The eight candidate models, in the order a tie breaks. */
export const CANDIDATES = [
  'flat-0.25',
  'global-median',
  'category-median',
  'log-log',
  'global-median-x-growth-maturity',
  'category-median-x-growth-maturity',
  'log-log-x-growth',
  'log-log-x-growth-maturity',
] as const;

export type Candidate = (typeof CANDIDATES)[number];

/** Ordinary least squares on (x, y) pairs: the intercept and slope of y on x. */
export function ols(xs: number[], ys: number[]): { alpha: number; beta: number } {
  const n = xs.length;
  const mx = xs.reduce((s, x) => s + x, 0) / n;
  const my = ys.reduce((s, y) => s + y, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const beta = den === 0 ? 0 : num / den;
  return { alpha: my - beta * mx, beta };
}

/** Fit every candidate's parameters on a set of live peers. */
export function fitParams(peers: SnapshotProtocol[]): FitParams {
  const multiples = peers.map((p) => p.mcap_usd! / p.tvl_usd);
  const byCategory = new Map<string, number[]>();
  for (const p of peers) {
    const list = byCategory.get(p.category ?? '') ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCategory.set(p.category ?? '', list);
  }
  const categoryMedian: Record<string, number> = {};
  for (const [cat, list] of [...byCategory.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (list.length >= CATEGORY_MIN_PEERS) categoryMedian[cat] = median(list);
  }
  const xs = peers.map((p) => Math.log(p.tvl_usd));
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  const { alpha, beta } = ols(xs, ys);
  return { globalMedian: median(multiples), categoryMedian, logAlpha: alpha, logBeta: beta };
}

/** One candidate's prediction of a protocol's market cap, from fitted parameters, with explicit growth and maturity multipliers. */
export function predictWith(params: FitParams, variant: Candidate, p: SnapshotProtocol, gm: number, mm: number): number {
  let base: number;
  if (variant === 'flat-0.25') {
    base = p.tvl_usd * FLAT_MULTIPLE;
  } else if (variant === 'global-median') {
    base = p.tvl_usd * params.globalMedian;
  } else if (variant === 'category-median') {
    base = p.tvl_usd * (params.categoryMedian[p.category ?? ''] ?? params.globalMedian);
  } else if (variant === 'log-log') {
    base = Math.exp(params.logAlpha + params.logBeta * Math.log(p.tvl_usd));
  } else if (variant === 'global-median-x-growth-maturity') {
    base = p.tvl_usd * params.globalMedian * gm * mm;
  } else if (variant === 'category-median-x-growth-maturity') {
    base = p.tvl_usd * (params.categoryMedian[p.category ?? ''] ?? params.globalMedian) * gm * mm;
  } else if (variant === 'log-log-x-growth') {
    base = Math.exp(params.logAlpha + params.logBeta * Math.log(p.tvl_usd)) * gm;
  } else {
    base = Math.exp(params.logAlpha + params.logBeta * Math.log(p.tvl_usd)) * gm * mm;
  }
  return Math.max(1, base);
}

/** One candidate's prediction of a protocol's market cap, from fitted parameters. */
export function predict(params: FitParams, variant: Candidate, p: SnapshotProtocol, age: number | null): number {
  return predictWith(params, variant, p, growthMultiplier(p.change_7d), maturityMultiplier(age));
}

/** The median absolute log error of a candidate fitted on one half and tested on the other. */
export function heldOutError(fitPeers: SnapshotProtocol[], testPeers: SnapshotProtocol[], variant: Candidate, asOf: string): number {
  const params = fitParams(fitPeers);
  const errors = testPeers.map((p) => {
    const pred = predict(params, variant, p, ageDays(asOf, p.listed_at));
    return Math.abs(Math.log(pred / p.mcap_usd!));
  });
  return median(errors);
}

/**
 * The bake-off: split the live peers by slug into two halves, fit every
 * candidate on each half and test it on the other, and name the winner by
 * the lowest mean of the two median log errors. The split is deterministic,
 * so the same snapshot always bakes off the same way.
 */
export function bakeOff(peers: SnapshotProtocol[], asOf: string): Bakeoff {
  const sorted = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const h1 = sorted.filter((_, i) => i % 2 === 0);
  const h2 = sorted.filter((_, i) => i % 2 === 1);
  const rows: BakeoffRow[] = CANDIDATES.map((variant) => {
    const e1 = heldOutError(h1, h2, variant, asOf);
    const e2 = heldOutError(h2, h1, variant, asOf);
    return { variant, h1_to_h2: round4(e1), h2_to_h1: round4(e2), mean: round4((e1 + e2) / 2) };
  });
  rows.sort((a, b) => a.mean - b.mean || a.h1_to_h2 - b.h1_to_h2 || (a.variant < b.variant ? -1 : 1));
  return { rows, winner: rows[0]!.variant, peers: peers.length };
}

// ---------------------------------------------------------------- odds

/** One category's launch odds, from its peers' own record. */
export interface OddsEntry {
  category: string;
  live: number;
  total: number;
  odds: number;
  fallback: boolean;
}

/**
 * Launch odds by category: among a category's non-versioned protocols, the
 * share that already records a token, Laplace smoothed by one live and one
 * not-live protocol. A category with too few protocols falls back to the
 * global share, and says so.
 */
export function launchOdds(snapshot: Snapshot): { byCategory: OddsEntry[]; global: number } {
  const pool = snapshot.protocols.filter((p) => !isVersioned(p));
  const total = pool.length;
  const live = pool.filter(recordsToken).length;
  const global = (live + 1) / (total + 2);
  const byCat = new Map<string, { live: number; total: number }>();
  for (const p of pool) {
    const e = byCat.get(p.category ?? '') ?? { live: 0, total: 0 };
    e.total += 1;
    if (recordsToken(p)) e.live += 1;
    byCat.set(p.category ?? '', e);
  }
  const byCategory: OddsEntry[] = [...byCat.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([category, e]) => {
      const fallback = e.total < ODDS_MIN_PROTOCOLS;
      const odds = fallback ? global : (e.live + 1) / (e.total + 2);
      return { category, live: e.live, total: e.total, odds: round4(odds), fallback };
    });
  return { byCategory, global: round4(global) };
}

/** A protocol's launch odds: its category's, or the global share when its category is too thin. */
export function oddsFor(p: SnapshotProtocol, odds: { byCategory: OddsEntry[]; global: number }): { odds: number; live: number; total: number; fallback: boolean } {
  const e = odds.byCategory.find((o) => o.category === (p.category ?? ''));
  if (e === undefined || e.fallback) return { odds: odds.global, live: e?.live ?? 0, total: e?.total ?? 0, fallback: true };
  return { odds: e.odds, live: e.live, total: e.total, fallback: false };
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
  if (p.change_7d === null) flags.push({ key: 'no-7d', text: 'No 7-day change reported; growth read as flat.' });
  if (p.listed_at === null) flags.push({ key: 'no-age', text: 'Listing date unknown; maturity uses 365 days.' });
  if (p.change_7d !== null && (p.change_7d > 200 || p.change_7d < -80)) {
    flags.push({ key: 'extreme-move', text: `Extreme 7-day move of ${p.change_7d.toFixed(1)}%.` });
  }
  if (p.chains.length === 0) flags.push({ key: 'no-chains', text: 'No chains listed; farm gas uses the unknown-chain rate.' });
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
  const gas = v.gasPerTx;
  const gasStr = gas < 1 ? `$${gas}` : `$${gas}`;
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

// ---------------------------------------------------------------- the board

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
    variant: string;
    base: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  odds: number;
  expected_value_usd: number;
  integrity: string[];
  farm: FarmVerdict;
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  odds: number;
  expected_value_usd: number;
  integrity: string[];
  watchlist: boolean;
  variant: string;
  base: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm: FarmVerdict;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, never a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  change_7d: number | null;
  multiple: number;
}

/** How the whole snapshot is accounted for: ranked, left out, or already trading. */
export interface Coverage {
  total: number;
  ranked: number;
  watchlist: number;
  excluded: { reason: string; count: number }[];
  recordsToken: number;
  withMcap: number;
  withoutMcap: number;
}

/** Everything the dashboard renders, from the snapshot. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  winner: string;
  bakeoff: BakeoffRow[];
  fit: { alpha: number; beta: number; globalMedian: number; peers: number };
  odds_global: number;
  odds_by_category: OddsEntry[];
  coverage: Coverage;
  integrity: { key: string; text: string; count: number }[];
  board_size: number;
  watchlist_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const peers = livePeers(snapshot);
  const contest = bakeOff(peers, snapshot.as_of);
  const params = fitParams(peers);
  const odds = launchOdds(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter(isRankable)
    .map((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      const gm = growthMultiplier(p.change_7d);
      const mm = maturityMultiplier(age);
      const base = Math.round(predictWith(params, contest.winner as Candidate, p, 1, 1));
      const implied = Math.max(1, Math.round(predictWith(params, contest.winner as Candidate, p, gm, mm)));
      const o = oddsFor(p, odds);
      return {
        p,
        age,
        base,
        implied,
        growthMult: gm,
        maturityMult: mm,
        odds: o.odds,
        oddsLive: o.live,
        oddsTotal: o.total,
        oddsFallback: o.fallback,
      };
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
      model: {
        variant: contest.winner,
        base: s.base,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      odds: s.odds,
      expected_value_usd: Math.max(1, Math.round(s.implied * s.odds)),
      integrity: flags.map((f) => f.key),
      farm,
      farm_steps: farmSteps(s.p, s.age),
    };
  });
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    odds: row.odds,
    expected_value_usd: row.expected_value_usd,
    integrity: row.integrity,
    watchlist: watchlist.has(row.slug),
    variant: row.model.variant,
    base: row.model.base,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm: row.farm,
    farm_steps: row.farm_steps,
  };
}

/** The live-token protocols, by market cap, for the dashboard's comparators view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      change_7d: p.change_7d,
      multiple: round4(p.mcap_usd! / p.tvl_usd),
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot);
  const peers = livePeers(snapshot);
  const contest = bakeOff(peers, snapshot.as_of);
  const params = fitParams(peers);
  const odds = launchOdds(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const live = liveRows(snapshot);
  const excluded = new Map<string, number>();
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p) && !isRankable(p)) {
      const reason = exclusionReason(p) ?? 'left out';
      excluded.set(reason, (excluded.get(reason) ?? 0) + 1);
    }
  }
  const coverage: Coverage = {
    total: snapshot.protocols.length,
    ranked: board.length,
    watchlist: snapshot.watchlist.length,
    excluded: [...excluded.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([reason, count]) => ({ reason, count })),
    recordsToken: snapshot.protocols.filter(recordsToken).length,
    withMcap: snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0).length,
    withoutMcap: snapshot.protocols.filter((p) => recordsToken(p) && (p.mcap_usd === null || p.mcap_usd <= 0)).length,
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
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    winner: contest.winner,
    bakeoff: contest.rows,
    fit: { alpha: round4(params.logAlpha), beta: round4(params.logBeta), globalMedian: round4(params.globalMedian), peers: peers.length },
    odds_global: odds.global,
    odds_by_category: odds.byCategory,
    coverage,
    integrity,
    board_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    live_size: live.length,
    rows: board.map((r) => radarRow(r, watchlist)),
    live,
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
