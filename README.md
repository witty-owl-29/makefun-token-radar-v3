[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar radar-3

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads the sealed snapshot of 758 DefiLlama protocols, ranks the 198 genuine pre-token launch candidates by implied value, and shows a reader how to farm each one — with the costs.

## The model

Eight candidate models are fitted and tested held out twice (the 94 live-token peers split by slug, each half fitted and tested on the other). The winner on this snapshot is a log-log regression of market cap on TVL, times growth and maturity multipliers:

```
implied = exp(8.998 + 0.405 * ln TVL) * growth * maturity
growth   = 1 + clamp(change_7d, -60%, +120%) / 100 * 0.5
maturity = 0.6 + min(age_days, 1095) / 1095 * 0.4
```

Held-out median log error: **1.041 / 1.214** (about 2.8x / 3.4x off). A flat 0.25x multiple scores 1.413 / 1.602 and per-category medians 1.654 / 1.778 — both worse on both halves, so the board does not use them. No protocol name is ever special-cased.

Launch odds come from each category's own record: the share of its non-versioned protocols that already record a token, Laplace smoothed (global share 54.9% as the fallback). Farm plans are costed per chain over 12 weeks (Ethereum $8/tx, Solana $0.10, other chains $0.50), with a break-even dollars-per-hour verdict. Integrity flags mark incomplete or extreme records; flagged rows stay ranked.

## Coverage

758 protocols accounted for: 198 ranked (all 40 watchlist), 144 pre-token protocols left out with a stated reason (versioned pool, liquid staking, bridge, CEX, wrapped/staked product), 416 already record a token (128 with a market cap, 288 without).

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` via the vendored `vendor/makefun-board.ts`. Run it twice: the outputs are byte-identical.

## Files

- `main.ts` — entrypoint: read the snapshot, build the board, write the outputs.
- `lib/model.ts` — the model: fitting, held-out bake-off, odds, integrity flags, farm plans.
- `dashboard/` — the static page (no network): board, detail view, method, comparators.
- `screenshots/` — board, detail view, filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
