[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar radar-5

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads the sealed snapshot of 758 DefiLlama protocols, ranks the 198 genuine pre-token launch candidates by implied value, accounts for the other 560 in two lanes (416 already record a token, 144 set aside by rule with reasons), and shows a reader how to farm each ranked protocol — with the costs, net of fees. The cover is evidence-first: six computed KPI cards, the 758 accounting bar with a never-ranked callout, both validation tables, range honesty measured against held-out peers, and a self-check line with the board's checksum.

## The value model: an eight-candidate contest, tested held out three ways

Log market cap is fitted on the 94 live-token peers in rankable categories. Eight candidates compete — log TVL + chain breadth under OLS, Huber-robust fitting, a quadratic size curve, and category offsets shrunk by n/(n+8); the full age + chains + growth set under OLS, Huber, and shrunk category offsets; and Huber + shrunk offsets. Each is scored by 5-fold cross-validation, leave-one-out, and split-half both ways (median absolute log error, folds by slug order). The winner on this snapshot is log TVL + chains + shrunk category offsets at **1.2006**, beating the radar-4 model (1.2257); a placebo with TVLs shuffled among peers scores 1.3059 and is rejected on the cover. Age and growth were fitted in every full candidate and dropped by the tests — each detail view still shows their full-fit multipliers and their odds contributions, so the test stays checkable. No protocol name is ever special-cased.

## Ranges that state their own coverage

Each row carries a peer-bootstrap rank range (160 refits, peers resampled) and a P25–P75 value band from leave-one-out residuals (σ = 1.83, band ×/÷ 3.44). Coverage is measured, not asserted: the stated 50% band held 50.0% of held-out peers, the 80% band 79.8%.

## The odds model

Launch odds are a base rate with log-odds offsets, selected by forward selection on held-out Brier score over the 680 non-versioned protocols, with AUC reported beside Brier. Age band, category and TVL band pass (Brier 0.2510 → 0.2111, AUC 0.725); growth sign and a growth-magnitude band do not. Each detail view shows the odds build-up step by step with each band's live/total record.

## Farm economics, net of fees

Gas per transaction is an assumption stated on the page: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. A plan is 14 transactions and about 2.6 active hours over 12 weeks. Expected drop = launch odds × implied value × a stated 5% launch pool split over $1M of competing farmer capital; net $/hour = (expected drop − gas) ÷ active hours, computed per protocol (183 distinct values across the board). Tiers: **Farm now** (net ≥ $10/h and odds at or above the board median), **Marginal**, **Skip** — 14 / 68 / 116 on this snapshot. Plan-capital and horizon controls recompute every tier live, and each detail view carries a sensitivity grid over pool share and competing capital. Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` via the vendored `vendor/makefun-board.ts`. Run it twice: the outputs are byte-identical. `main.ts` never deletes the output directory itself.

## Files

- `main.ts` — entrypoint: read the snapshot, build the board, write the outputs.
- `lib/model.ts` — the model: subset selection, the eight-candidate contest with placebo, odds selection with AUC, bootstrap rank ranges, range honesty, lanes, integrity flags, farm plans and net-of-fees economics.
- `dashboard/` — the static page (no network): evidence-first cover, board with tabs/filters/sort/pin-compare and CSV/JSON export, detail view with peer plot, signal split, sensitivity grid and the full six farm steps, the 758 ledger, model evidence.
- `screenshots/` — board, detail view, filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
