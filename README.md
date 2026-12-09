# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yuxiaoyaoo/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yuxiaoyaoo/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads one sealed snapshot of the DefiLlama protocol index and ranks every
protocol that records no token — and is not a wrapped, staked or bridged product of one that already
trades — by an implied value, with a concrete farm plan for each. The watchlist is the floor, never
the ceiling: all qualifying protocols are ranked, at every TVL the snapshot carries.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22.18 or later, standard library only, no network. The program writes `board.json`, `data.js`,
`dashboard/`, `screenshots/` and `dossier.json` (built with `buildDossier` from
`vendor/makefun-board.ts`) into the output directory, and two runs write the same bytes. Open
`out/dashboard/index.html` in a browser to use the board; the page renders entirely from `data.js`.

## The board

A protocol is ranked when the snapshot records no token for it (no market cap, no CoinGecko id, no
symbol) and it is not a product of an asset that already trades. The exclusions are the watchlist's
own rule, applied at every TVL: categories Bridge, Canonical Bridge, Liquid Staking, Liquid
Restaking, Restaked BTC and CEX; names ending in a version marker (V2, 2.0 and the like); names
carrying a whole word wrapped, staked or staking; names beginning with an exchange's name. On this
snapshot that ranks 198 protocols, covering all 40 watchlist slugs, 158 of them early finds below
the $50M watchlist floor. Protocols whose token already trades are set aside, never ranked: the
dashboard's "Already trading" view shows the largest of them with the market's own numbers.

## The model (radar-2)

Implied value is a comparable-multiple model built only from the snapshot's own figures:

```
multiple  = median market-cap / TVL of traded protocols in the same category
            (ratios winsorised to [0.02, 5]; a category with fewer than 5 traded
             comparables falls back to the global median over all traded protocols)
growth    = 1 + clamp(change_7d, -50, 100) / 100 * 0.6     (unreported change: 0)
maturity  = 0.70 + 0.30 * min(age_days, 1460) / 1460       (unknown age: 365 days)
implied   = max(1, round(tvl_usd * multiple * growth * maturity))
```

`age_days` is the time since DefiLlama first tracked the protocol — how long it has run with no
token on record. No protocol name is special-cased: `lib/model.ts` scores every row with this one
function, and the dashboard's `dashboard/model.js` runs the same arithmetic in the page, so the
detail view can recompute each row and show that it matches `board.json`. The dashboard also carries
a model sandbox: sliders re-price and re-rank the board locally so a reader can test what the
ranking rests on; `board.json` always keeps the stated model.

An implied value is this board's own claim about what a token would be worth if the protocol's
record stayed as it is. It is not a prediction that a token will be issued, and the snapshot's
silence is a record, not proof: say a protocol records no token, never that it has none.

## Farm plans

Each row carries a seven-step farm plan derived from the protocol's own record — its category picks
the core actions (supply, provide liquidity, mint against collateral, stake, deposit into a curated
vault, and so on), its first chain sets the gas class, its TVL sets the capital tier ($50–$250), and
its age sets the hold (30–60 days). Every step states what it costs and how long it takes. The same
derivation runs in the page (`dashboard/model.js`), so the plan a reader sees is the plan in
`board.json`.

## Layout

- `main.ts` — the program: snapshot in, board, data, dashboard, screenshots and dossier out.
- `lib/model.ts` — the model: snapshot parsing, comparables, implied value, farm plans, board checks.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored byte for byte.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`, `model.js`); no network, ever.
- `screenshots/` — the board with its top rows, a protocol's detail view, a filtered view of the
  board, and the model stated with its sandbox.

---
<sub>Entered on [make.fun](https://make.fun/?ref=zwzjcs3g&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
