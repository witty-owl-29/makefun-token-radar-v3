[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar radar-6

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads the sealed snapshot of 758 DefiLlama protocols, ranks the 198 genuine pre-token launch candidates by implied value, accounts for the other 560 in two lanes (416 already record a token, 144 set aside by rule with reasons), and shows a reader how to farm each ranked protocol — with the costs, net of fees and of a T-bill hurdle. The board is the cover: six computed KPI cards, the 758 accounting bar with a never-ranked callout, range honesty measured against held-out peers, a one-line evidence summary, and 40 ranked rows with verdict color-coding. The full validation tables live in the Model evidence tab.

## The value model: a ten-candidate contest, tested held out three ways

Log market cap is fitted on the 94 live-token peers in rankable categories. Ten candidates compete — the radar-5 eight (log TVL + chain breadth under OLS, Huber-robust fitting, a quadratic size curve, and category offsets shrunk by n/(n+8); the full age + chains + growth set under OLS, Huber, and shrunk offsets; Huber + shrunk offsets) plus a Huber quadratic size curve and that curve with shrunk category offsets. Each is scored by 5-fold cross-validation, leave-one-out, and split-half both ways (median absolute log error, folds by slug order). The winner on this snapshot is still log TVL + chains + shrunk category offsets at **1.2006**; the Huber size curves score 1.278 and 1.288 and lose honestly. A placebo with TVLs shuffled among peers scores 1.3059 and is rejected. Age and growth were fitted in every full candidate and dropped by the tests — each detail view still shows their full-fit multipliers, so the test stays checkable. No protocol name is ever special-cased.

## Ranges that state their own coverage

Each row carries a peer-bootstrap rank range (200 refits, peers resampled) and a P25–P75 value band from leave-one-out residuals (σ = 1.83, band ×/÷ 3.44). Coverage is measured, not asserted: the stated 50% band held 50.0% of held-out peers, the 80% band 79.8%. Every detail view draws its rank range as a bar over the full board.

## The odds model: sixteen terms, a two-scheme gate

Launch odds are a base rate with log-odds offsets, band offsets partially pooled by n/(n+15) — a shrinkage fixed before selection, not tuned on the result. Sixteen candidate terms (category, age in two resolutions, TVL in two resolutions, growth sign, band and magnitude, chain breadth, Ethereum presence, three interactions, and a name-length placebo) compete by forward selection: a term is kept only if held-out Brier improves on **both** a 5-fold scheme and a split-half scheme. Seven terms survive — age band, category, Ethereum presence, category×growth, chain breadth, TVL band, growth magnitude — at Brier **0.2039** (5-fold) / **0.2077** (split-half), AUC 0.745 / 0.736. A 10-fold scheme the selection never read confirms Brier 0.2060, AUC 0.742. The name-length placebo improves one scheme only and is refused at every step. Each detail view shows the odds build-up step by step with each band's live/total record.

## Priced comparators in every detail view

Each detail view prices its row against the four nearest live-token peers (same category first, then log-TVL distance): each peer's market-cap/TVL multiple and what this row would be worth at that multiple, with the median multiple beside the model's own value. Where the model sits above the comparators' median, the page says so and shows which terms carry it there. Comparators are market prices, not model outputs.

## Farm economics, net of fees and of the hurdle

Gas per transaction is an assumption stated on the page: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. A plan is **20 transactions** (setup 4, weekly rhythm 12, a week-6 rebalance 1, exit 2, claim 1) and 3.00 active hours over 12 weeks. Expected drop = launch odds × implied value × a stated 5% launch pool split over $1M of competing farmer capital; net $/hour = (expected drop − gas) ÷ active hours (187 distinct values across the board). **Farm now** must also beat a T-bill hurdle — 4.3% on the locked capital over the horizon — and sit at or above the board's median odds. Tiers: **Farm now 7 / Marginal 56 / Skip 135** on this snapshot. Each detail view gives the pro-rata expected drop per $100 of capital and a concrete exit trigger: TVL falling 40% under entry (the dollar floor is computed per row), a token announcement, or 84 days with no launch signal. Plan-capital and horizon controls recompute every tier live; each detail view carries a sensitivity grid over pool share and competing capital. Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.

## The farm plan: ten costed steps

Every detail view ends in a ten-step plan table — action, transaction count, cost, and time per step: clean wallet and farm log; fund the wallet for the whole plan; open the core position; use a second product surface once; repeat one real interaction weekly for twelve weeks; hold at least 30 days while the capital beats its T-bill hurdle; check the rewards page weekly; rebalance once at week 6; exit on the trigger; close out, claim, and finish the log so the farm can be repeated or audited later.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` via the vendored `vendor/makefun-board.ts`. Run it twice: the outputs are byte-identical. `main.ts` never deletes the output directory itself.

## Files

- `main.ts` — entrypoint: read the snapshot, build the board, write the outputs.
- `lib/model.ts` — the model: subset selection, the ten-candidate contest with placebo, two-scheme odds selection with partial pooling and placebos, bootstrap rank ranges, range honesty, priced comparators, lanes, integrity flags, ten-step farm plans and net-of-hurdle economics.
- `dashboard/` — the static page (no network): board-first cover with evidence summary, 40-row board with verdict color-coding, tabs/filters/sort/pin-compare and CSV/JSON export, detail view with peer plot, rank-range bar, priced comparators, signal split, economics, sensitivity grid and the ten-step plan table, the 758 ledger, model evidence.
- `screenshots/` — board, detail view, filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
