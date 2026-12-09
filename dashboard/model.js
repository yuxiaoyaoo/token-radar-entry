// Token Radar's model, in the page (radar-2). This file is the dashboard's half of the model that
// lib/model.ts runs to write board.json: the same comparable-multiple arithmetic and the same farm
// plan derivation, so the page can recompute every number it shows and the reader can check the two
// agree. One function scores every protocol; no name is ever special-cased.
//
//   multiple   the median market-cap / TVL ratio of the protocols in the same category whose token
//              already trades (ratios winsorised to [0.02, 5]); a category with fewer than 5 traded
//              comparables falls back to the median over every traded protocol in the snapshot
//   growth     1 + clamp(change_7d, -50, 100) / 100 x growth_weight     (unreported change: 0)
//   maturity   maturity_floor + maturity_range x min(age_days, maturity_days) / maturity_days
//   implied    max(1, round(tvl_usd x multiple x growth x maturity))
window.RADAR_MODEL = (function () {
  'use strict';

  function growthFactor(change7d, model) {
    var raw = change7d === null || change7d === undefined || !isFinite(change7d) ? 0 : change7d;
    var pct = Math.min(model.growth_cap, Math.max(model.growth_floor, raw));
    return { pct: pct, factor: 1 + (pct / 100) * model.growth_weight };
  }

  function maturityFactor(ageDays, model) {
    var days = ageDays === null || ageDays === undefined ? model.unknown_age_days : Math.max(0, ageDays);
    return model.maturity_floor + (Math.min(days, model.maturity_days) / model.maturity_days) * model.maturity_range;
  }

  // A row's implied value under `params` ({multiple_scale, growth_weight, maturity_range} over the
  // stated model): with the stated parameters this is the number board.json carries.
  function impliedOf(row, model, params) {
    var multiple = row.multiple * (params ? params.multiple_scale : 1);
    var g = growthFactor(row.change_7d, {
      growth_cap: model.growth_cap,
      growth_floor: model.growth_floor,
      growth_weight: params ? params.growth_weight : model.growth_weight
    });
    var maturity = maturityFactor(row.age_days, {
      unknown_age_days: model.unknown_age_days,
      maturity_days: model.maturity_days,
      maturity_floor: model.maturity_floor,
      maturity_range: params ? params.maturity_range : model.maturity_range
    });
    return {
      implied: Math.max(1, Math.round(row.tvl_usd * multiple * g.factor * maturity)),
      growth_multiplier: Math.round(g.factor * 1e4) / 1e4,
      maturity_multiplier: Math.round(maturity * 1e4) / 1e4
    };
  }

  // ---- the farm plan: the same derivation lib/model.ts writes into board.json ----

  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }

  function gasFor(chain) {
    if (chain === 'Ethereum') return 'about $8';
    if (chain === 'Solana') return 'under $1';
    var cheap = ['Base', 'Arbitrum', 'Optimism', 'Linea', 'Scroll', 'zkSync Era', 'Mantle', 'Mode', 'Blast', 'BNB Chain', 'Polygon', 'Avalanche', 'Gnosis'];
    if (cheap.indexOf(chain) >= 0) return 'about $1';
    return 'about $2';
  }

  function capitalFor(p) {
    if (p.tvl_usd >= 1000000000) return 250;
    if (p.tvl_usd >= 250000000) return 150;
    if (p.tvl_usd >= 50000000) return 100;
    return 50;
  }

  function holdDaysFor(age) {
    if (age === null || age === undefined) return 45;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var n = p.name;
    if (c.indexOf('dex') >= 0) return 'Provide $' + capital + ' of liquidity to ' + n + "'s main pool on " + chain + ' — a stablecoin pair if it offers one — and keep the LP position open.';
    if (c.indexOf('uncollateralized') >= 0 || c.indexOf('lend') >= 0) return 'Supply $' + capital + ' of USDC to ' + n + ' on ' + chain + ' as a lender and keep the supply position open.';
    if (c.indexOf('cdp') >= 0) return 'Deposit $' + capital + ' of collateral into ' + n + ' on ' + chain + ', mint a small amount of its stablecoin against it, and keep both sides of the position open.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0 || c.indexOf('collateral') >= 0) return 'Deposit $' + capital + ' into one of ' + n + "'s curated vaults on " + chain + ' and keep the vault shares in the wallet.';
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + n + ' and open one small hedged position, long and short the same size, so the account trades without a directional bet.';
    if (c.indexOf('leveraged') >= 0) return 'Open one small leveraged farm position of about $' + capital + ' on ' + n + ', at the lowest leverage it offers, and keep it inside its safe health range.';
    if (c.indexOf('basis') >= 0 || c.indexOf('stablecoin') >= 0) return 'Deposit $' + capital + ' into ' + n + "'s basis vault on " + chain + ' and hold the yield-bearing token it issues in the wallet.';
    if (c.indexOf('prediction') >= 0) return 'Fund the account with $' + capital + ' and take one position in an active market on ' + n + ', on the side the price makes cheapest.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + n + ' on ' + chain + ' for a position you actually hold, and keep the policy to its end date.';
    if (c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0) return 'Stake $' + capital + ' of the staking asset through ' + n + ' on ' + chain + ' and keep the receipt token in the wallet, unspent.';
    if (c.indexOf('rwa') >= 0) return 'Complete ' + n + "'s eligibility check if it asks for one, then mint $" + capital + ' of its yield asset on ' + chain + ' and hold it.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + n + ' and put the bridged funds to work in one app on the far side.';
    if (c.indexOf('chain') >= 0) return 'Bridge $' + capital + ' to ' + n + "'s chain and use its flagship app there, so the wallet holds a balance and a history on the chain itself.";
    if (c.indexOf('payment') >= 0 || c.indexOf('card') >= 0) return 'Open an account with ' + n + ', fund it with $' + capital + ', and make one real payment or card purchase with it.';
    if (c.indexOf('index') >= 0) return 'Mint $' + capital + ' of ' + n + "'s index token on " + chain + ' and hold it in the wallet.';
    if (c.indexOf('otc') >= 0) return 'Register with ' + n + ', complete one small trade of about $' + capital + ' on ' + chain + ', and keep the account active afterwards.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into the pool ' + n + ' incentivises on ' + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + n + "'s flagship product on " + chain + ' and keep the position open.';
  }

  function secondActionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var n = p.name;
    if (c.indexOf('dex') >= 0) return 'Swap a small amount through ' + n + "'s own router each visit, so the wallet shows trading volume as well as liquidity.";
    if (c.indexOf('uncollateralized') >= 0 || c.indexOf('lend') >= 0) return 'Borrow a small amount — no more than a fifth of the supply — against the position, hold it a few days, and repay it in full.';
    if (c.indexOf('cdp') >= 0) return 'Put half the minted stablecoin into ' + n + "'s own stability or liquidity pool, so the wallet both mints and provides.";
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0 || c.indexOf('collateral') >= 0) return 'Add a second, smaller deposit to a different vault of ' + n + ' on ' + chain + ', so the wallet is not riding on one strategy.';
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Trade one small contract a week on ' + n + ' and close it the same day, building a volume history without holding overnight risk.';
    if (c.indexOf('leveraged') >= 0) return 'Rebalance the position once a month so its health factor stays in the range ' + n + ' rewards, and never add leverage to chase a loss.';
    if (c.indexOf('basis') >= 0 || c.indexOf('stablecoin') >= 0) return "Move a quarter of the position into " + n + "'s second vault or chain if it runs one, and keep both halves to the end of the hold.";
    if (c.indexOf('prediction') >= 0) return 'Take a position in one new market a week on ' + n + ', small each time, so the account shows a season of activity, not one bet.';
    if (c.indexOf('restak') >= 0 || c.indexOf('staking') >= 0) return 'Claim and restake any rewards ' + n + ' pays out, from its own page only, so the staked balance compounds in the same wallet.';
    if (c.indexOf('rwa') >= 0) return 'Hold the minted asset across at least one of ' + n + "'s distribution dates, so the wallet is on record when yield is paid.";
    return 'Repeat the core action once more, at half the first amount, part-way through the hold, so the wallet shows a pattern and not a single visit.';
  }

  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and recheck the protocol's own page.";
    return s;
  }

  // A protocol's farm plan: seven steps, each an action with a cost and a time, derived from its
  // category, first chain, TVL and age — the same plan board.json carries, rebuilt here from the row.
  function farmStepsFor(row) {
    var chain = chainOf(row);
    var gas = gasFor(chain);
    var capital = capitalFor(row);
    var hold = holdDaysFor(row.age_days);
    return [
      { text: 'Set up a fresh wallet for ' + row.name + ' and fund it with the gas token of ' + chain + '; keep the seed phrase offline and never mix this wallet with unrelated funds.', cost: gas + ' of gas to fund it and make the first approval', time: '10 minutes' },
      { text: actionFor(row, capital, chain), cost: '$' + capital + ' of capital plus ' + gas + ' of gas', time: '20 minutes to set up' },
      { text: secondActionFor(row, capital, chain), cost: 'no new capital beyond the first position, and ' + gas + ' of gas', time: '15 minutes' },
      { text: 'Repeat one qualifying action every week — a deposit, a swap, a borrow repaid, a vote — so the wallet builds a history instead of a single visit.', cost: gas + ' of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days without withdrawing, so the activity spans more than one weekly snapshot of the protocol.', cost: 'the $' + capital + ' stays in the position; no new spend', time: hold + ' days' },
      { text: 'Open ' + row.name + "'s own app and check its points, rewards or governance page; if it runs a points program, register this same wallet there, and take part in one vote or feedback round if one is open.", cost: 'free to check, and never pay anyone to claim or to boost a score', time: '15 minutes' },
      { text: 'Keep a farm log — wallet, dates, amounts and transaction hashes — and if a token or reward is announced, claim only from the link on ' + row.name + "'s official page; ignore any message that asks for a fee or a signature to unlock a claim.", cost: 'nothing but the log', time: '5 minutes, then 5 minutes a month' }
    ].map(stepText);
  }

  return { growthFactor: growthFactor, maturityFactor: maturityFactor, impliedOf: impliedOf, farmStepsFor: farmStepsFor };
})();
