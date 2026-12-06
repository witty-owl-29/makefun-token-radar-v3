[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar radar-4

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads the sealed snapshot of 758 DefiLlama protocols, ranks the 198 genuine pre-token launch candidates by implied value, accounts for the other 560 in two lanes (416 already record a token, 144 pre-token excluded by rule with reasons), and shows a reader how to farm each ranked protocol — with the costs.

## The value model: every term fitted and tested held out

Log market cap is regressed on log TVL over the 94 live-token peers in rankable categories. Three further terms were candidates — age as ln(1 + days listed), chain breadth as ln(1 + chains), and 7-day growth as a signed square root of the clamped change. All eight subsets were scored three held-out ways (5-fold cross-validation, leave-one-out, split-half both ways; median absolute log error, folds by slug order so the test is reproducible). Only chain breadth passes:

```
implied = exp(9.4222 + 0.3975 * ln TVL - 0.2135 * ln(1 + chains))
```

Held-out median log error: **1.2257** (5-fold 1.2302 · leave-one-out 1.2169 · split-half 1.2301). Age alone scores 1.3286 and growth alone 1.3321 against 1.2856 for log TVL only — both were fitted, tested, and dropped, and the dashboard shows the full subset table. No protocol name is ever special-cased.

## The odds model

Launch odds are a base rate with log-odds offsets, selected by forward selection on held-out Brier score over the 680 non-versioned protocols. Category, age band and TVL band pass (Brier 0.2510 → 0.2111); growth sign does not. Each protocol's detail view shows its odds build-up term by term, its fitted value term by term, and a scatter plot of the 94 peers with the fitted curve and the protocol marked.

## Farm plans

Gas per transaction is an assumption stated on the page: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. A farm is 14 transactions over 12 weeks and about 2.6 active hours; the verdict is the break-even dollars per hour. Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` via the vendored `vendor/makefun-board.ts`. Run it twice: the outputs are byte-identical.

## Files

- `main.ts` — entrypoint: read the snapshot, build the board, write the outputs.
- `lib/model.ts` — the model: term selection by held-out tests, odds selection, lanes, integrity flags, farm plans.
- `dashboard/` — the static page (no network): board, detail view with peer plot, model evidence, lanes.
- `screenshots/` — board, detail view, filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
