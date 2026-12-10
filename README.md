[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/witty-owl-29/makefun-token-radar-v3/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar radar-8

A token launch radar for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01) bounty. It reads the sealed snapshot of 758 DefiLlama protocols, ranks the 198 genuine pre-token launch candidates by implied value, accounts for the other 560 in two lanes (416 already record a token, 144 set aside by rule with reasons), and shows a reader how to farm each ranked protocol — with the costs, net of fees and of a T-bill hurdle. The board is the cover: six computed KPI cards, the 758 accounting bar with a never-ranked callout, the twelve-model value contest on the cover, range honesty measured against held-out peers, the already-trades peer lane that prices the board, a top-5 spotlight, a one-line evidence summary, and 40 ranked rows with verdict color-coding. The full validation tables live in the Model evidence tab.

## The value model: a twelve-candidate contest, tested held out three ways

Log market cap is fitted on the 94 live-token peers in rankable categories. Twelve candidates compete — the radar-6 ten (log TVL + chain breadth under OLS, Huber-robust fitting, a quadratic size curve, and category offsets shrunk by n/(n+8); the full age + chains + growth set under OLS, Huber, and shrunk offsets; Huber + shrunk offsets; a Huber quadratic size curve and that curve with shrunk category offsets) plus two brief-complete models: a Huber hinge size curve (a kink at ln TVL 19) with age, chains, growth and shrunk category offsets, and the quadratic curve with the same full term set. Each is scored by 5-fold cross-validation, leave-one-out, and split-half both ways (median absolute log error, folds by slug order). Only the two brief-complete models are eligible to win — the brief names TVL, seven-day growth and time run with no token as the inputs the implied value must follow — and the lowest held-out error among them is used: the Huber quadratic size curve with age, chains, growth and shrunk category offsets at **1.336**. The unconstrained best, log TVL + chains + shrunk category offsets at 1.2006, is shown in the same contest table set aside with its reason: it prices better held out but drops two inputs the brief requires. The cost of following the brief is stated, not hidden. A placebo with TVLs shuffled among peers scores 1.3059 and is rejected against the best real model. Each detail view shows every term's full-fit multiplier, so the test stays checkable. No protocol name is ever special-cased.

## Ranges that state their own coverage

Each row carries a peer-bootstrap rank range (200 refits, peers resampled) and a P25–P75 value band from leave-one-out residuals (σ = 1.86, band ×/÷ 3.50). Coverage is measured, not asserted: the stated 50% band held 50.0% of held-out peers, the 80% band 78.7%. Every detail view draws its rank range as a bar over the full board.

## The odds model: forward selection, a joint-fit contest, then a peer-position contest

Launch odds start from a base rate. Sixteen candidate terms (category, age in two resolutions, TVL in two resolutions, growth sign, band and magnitude, chain breadth, Ethereum presence, three interactions, and a name-length placebo) compete by forward selection: a term is kept only if held-out Brier improves on **both** a 5-fold scheme and a split-half scheme, with band offsets partially pooled by n/(n+15) — a shrinkage fixed before selection, not tuned on the result. Nine band groups survive. A jointly fit ridge logistic over those nine groups plus continuous size, age, growth and chain breadth then defends against the additive winner at four stated penalties (1, 3, 8, 20); penalty 8 wins at Brier 0.2038 / 0.2045, AUC 0.748 / 0.750. The survivor then defends against a **peer-position ridge logistic**: 23 features pricing size, age and growth with curvature, where the protocol stands among its peers (TVL percentile in the whole pool and in its category, category size, age and growth percentiles), what its record leaves unreported, its chains, and the pairwise interactions, plus a dummy per category — at five stated penalties (2, 3, 5, 8, 13), fit by Newton steps with each fold's percentile references rebuilt from its training fold. Penalty 2 wins on both schemes at Brier **0.1968** (5-fold) / **0.1980** (split-half), AUC **0.767 / 0.763**; a 10-fold scheme selection never read confirms Brier 0.1944, AUC 0.773. Where a protocol stands among its peers — and whether its record reports its age and growth at all — carries launch signal the band offsets cannot price. The name-length placebo is refused by the same gate in its additive, joint and peer-position forms. Each detail view shows the odds build-up step by step: size, age on record, growth, peer position, chains, interactions, then the category's own record.

## Priced comparators in every detail view

Each detail view prices its row against the four nearest live-token peers (same category first, then log-TVL distance): each peer's market-cap/TVL multiple and what this row would be worth at that multiple, with the median multiple beside the model's own value. Where the model sits above the comparators' median, the page says so and shows which terms carry it there. Comparators are market prices, not model outputs.

## Farm economics, net of fees and of the hurdle

Gas per transaction is an assumption stated on the page: Ethereum $8, Solana $0.10, every other chain $0.50, unknown chain $3. Each category carries its own plan profile — a lending plan supplies and borrows, a DEX plan adds liquidity and swaps, a bridge plan moves funds both ways, a staking plan compounds, a derivatives plan rolls a hedge — with its own transaction count (15–25) and weekly minutes, so gas and active hours follow the category's real rhythm instead of one shared skeleton. Expected drop = launch odds × implied value × a stated 5% launch pool split over $1M of competing farmer capital; net $/hour = (expected drop − gas) ÷ active hours. **Farm now** must also beat a T-bill hurdle — 4.3% on the locked capital over the horizon — and sit at or above the board's median odds. Tiers: **Farm now 14 / Marginal 44 / Skip 140** on this snapshot. Each detail view gives the pro-rata expected drop per $100 of capital, the same plan's net $/hour at a $1,000 position (gas fixed), and a concrete exit trigger: TVL falling 40% under entry (the dollar floor is computed per row), a token announcement, or 84 days with no launch signal. Plan-capital and horizon controls recompute every tier live; each detail view carries a sensitivity grid over pool share and competing capital. Capital ($50–$250 by TVL) stays locked in the position; it is not a cost.

## The farm plan: ten costed steps, in the category's own actions

Every detail view ends in a ten-step plan table — action, transaction count, cost, and time per step — written in its category's own verbs: clean wallet and farm log; fund the wallet for the whole plan; open the core position (deposit, supply, add liquidity, stake, bridge); use a second product surface once (borrow, swap, restake, a second route); repeat the category's real interaction weekly for twelve weeks; hold at least 30 days while the capital beats its T-bill hurdle; check the rewards page weekly; rebalance once at week 6; exit on the trigger; close out, claim, and finish the log so the farm can be repeated or audited later. The step transaction counts sum to the plan's stated total.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` via the vendored `vendor/makefun-board.ts`. Run it twice: the outputs are byte-identical. `main.ts` never deletes the output directory itself.

## Files

- `main.ts` — entrypoint: read the snapshot, build the board, write the outputs.
- `lib/model.ts` — the model: subset selection, the twelve-candidate contest with placebo, two-scheme odds selection (additive offsets vs jointly fit ridge logistic vs peer-position ridge logistic) with partial pooling and placebos, bootstrap rank ranges, range honesty, priced comparators, lanes, integrity flags, per-category ten-step farm plans and net-of-hurdle economics at two capital tiers.
- `dashboard/` — the static page (no network): board-first cover with the value contest, the traded peer lane, a top-5 spotlight and the evidence summary, 40-row board with verdict color-coding, tabs/filters/sort/pin-compare and CSV/JSON export, detail view with verdict line, peer plot, rank-range bar, priced comparators, signal split, peer-position odds step by step, economics, sensitivity grid and the ten-step plan table, the 758 ledger, model evidence.
- `screenshots/` — board, detail view, filtered view.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied unchanged from the kit.
