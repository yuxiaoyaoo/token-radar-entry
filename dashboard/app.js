// Token Radar's page. It reads window.RADAR (data.js, written beside dashboard/ by main.ts from the
// same board board.json carries) and window.RADAR_MODEL (model.js), and renders the ranked board, the
// spotlight, a filterable and sortable table, a per-protocol detail view with the model's arithmetic
// and the farm plan, a live-token view, the methodology and a model sandbox. No network: every byte
// it shows arrived in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var MODEL = window.RADAR_MODEL;
  if (!DATA || !MODEL) return;
  var M = DATA.model;
  var app = document.getElementById('board');
  var state = {
    q: '', category: 'all', chain: 'all', watch: false, tab: 'pre',
    sort: 'implied', dir: -1, selected: null,
    sandbox: { multiple_scale: 1, growth_weight: M.growth_weight, maturity_range: M.maturity_range }
  };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function sandboxActive() {
    var s = state.sandbox;
    return s.multiple_scale !== 1 || s.growth_weight !== M.growth_weight || s.maturity_range !== M.maturity_range;
  }
  function impliedOf(row) {
    return MODEL.impliedOf(row, M, sandboxActive() ? state.sandbox : null).implied;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('watch') === '1') state.watch = true;
    if (params.get('tab') === 'live') state.tab = 'live';
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.watch) params.set('watch', '1');
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    window.history.replaceState(null, '', next ? '#' + next : window.location.pathname + window.location.search);
  }

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watch && !r.on_watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.multiple; bv = b.multiple; }
      else { av = impliedOf(a); bv = impliedOf(b); }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('span', { class: 'brand-name' }, 'Token ', el('em', { text: 'Radar' }))),
      el('div', { class: 'top-meta' },
        el('span', null, 'snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'model ', el('b', { text: DATA.model_version })),
        el('span', null, 'source ', el('b', { text: 'DefiLlama index' })))
    );
  }

  function lede() {
    var s = DATA.stats;
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', null, 'Every pre-token protocol in the index, ranked by ', el('span', { class: 'hl', text: 'implied value' }), '.'),
        el('p', { text: 'The watchlist of ' + s.watchlist + ' is the floor, not the ceiling: this board ranks all ' + s.ranked + ' protocols that record no token and are no wrapped, staked or bridged product of one that trades — ' + s.early + ' of them early finds below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor. Each value is priced from TVL, seven-day growth and token-free age.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Protocols scanned' }), el('b', { text: String(s.protocols) })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', null, String(s.watchlist), el('small', { text: ' / ' + s.watchlist }))),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows ranked' }), el('b', { text: String(s.ranked) })),
        el('div', { class: 'fact' }, el('span', { text: 'Already trade — set aside' }), el('b', { text: String(s.live_total) })))
    );
  }

  function spotlight() {
    var top = DATA.rows.slice(0, 3);
    // Each card earns one short tag from its own figures — the claim among the top three that is
    // true of it alone (rank 1's implied value, the fastest growth, the largest TVL, the longest
    // token-free record), falling back to how its multiple was priced. Data only: no name is named.
    var taken = {};
    function tagFor(r) {
      var claims = [
        ['TOP IMPLIED VALUE', r.rank === 1],
        ['FASTEST 7D GROWTH', r.change_7d !== null && r.change_7d > 0 && top.every(function (o) { return o === r || r.change_7d > (o.change_7d || 0); })],
        ['LARGEST TVL', top.every(function (o) { return o === r || r.tvl_usd > o.tvl_usd; })],
        ['LONGEST TOKEN-FREE', top.every(function (o) { return o === r || (r.age_days || -1) > (o.age_days || -1); })],
        ['OWN CATEGORY MULTIPLE', r.multiple_basis === 'category'],
        ['GLOBAL MULTIPLE', r.multiple_basis !== 'category']
      ];
      for (var i = 0; i < claims.length; i++) {
        if (claims[i][1] && !taken[claims[i][0]]) { taken[claims[i][0]] = 1; return claims[i][0]; }
      }
      return null;
    }
    var cards = top.map(function (r) {
      var steps = MODEL.farmStepsFor(r);
      var first = steps[1].split(' Cost: ')[0];
      var tag = tagFor(r);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      return el('button', { class: 'card', type: 'button', onclick: function () { openDetail(r.slug); } },
        el('span', { class: 'rank', text: 'RANK ' + r.rank + (r.on_watchlist ? ' · WATCHLIST' : ' · EARLY FIND') + (tag ? ' · ' + tag : '') }),
        el('h3', { text: r.name }),
        el('div', { class: 'meta', text: (r.category || 'Uncategorised') + ' · ' + (r.chains.slice(0, 3).join(', ') || 'no chain recorded') }),
        el('div', { class: 'big' }, el('span', { text: 'Implied value' }), fmtUsd(r.implied_value_usd)),
        el('div', { class: 'stats' },
          el('span', null, el('i', { text: 'TVL ' }), fmtUsd(r.tvl_usd)),
          el('span', null, el('i', { text: '7d ' }), el('b', { class: growthClass, text: fmtPct(r.change_7d) })),
          el('span', null, el('i', { text: 'Age ' }), fmtAge(r.age_days)),
          el('span', null, el('i', { text: 'Comp ' }), '×' + r.multiple.toFixed(3))),
        el('p', { class: 'plan' }, el('b', { text: 'Farm first: ' }), first)
      );
    });
    return el('section', null,
      el('div', { class: 'spot-head' }, el('h2', { text: 'Spotlight' }), el('span', { class: 'sub', text: 'The board\'s top three. Open one for its model and its full farm plan.' })),
      el('div', { class: 'spot' }, cards)
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Uncategorised'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTable(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); }));
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); renderTable(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); }));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); renderTable(); });
    var watchBox = el('input', { type: 'checkbox', id: 'watch', checked: state.watch ? 'checked' : null });
    watchBox.addEventListener('change', function () { state.watch = watchBox.checked; writeHash(); renderTable(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre' ? 'true' : 'false', text: 'Pre-token board', onclick: function () { state.tab = 'pre'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Already trading', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field check' }, watchBox, el('label', { for: 'watch', text: 'Watchlist only' })),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'View' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', id: 'row-count' })
    );
  }

  function sortHeader(key, label) {
    var active = state.sort === key;
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
        renderTable();
      } }, label, active ? el('span', { class: 'dir', text: state.dir < 0 ? ' ↓' : ' ↑' }) : null)
    );
  }

  var tableHost = el('div', { id: 'table-host' });

  function boardTable() {
    var list = sortedRows(visibleRows());
    var count = document.getElementById('row-count');
    if (count) count.textContent = list.length + ' of ' + DATA.rows.length + ' rows shown' + (sandboxActive() ? ' · sandbox ranking' : '');
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or widen the filters to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () {
          state.q = ''; state.category = 'all'; state.chain = 'all'; state.watch = false; writeHash(); render();
        } })
      ));
    }
    var max = 0;
    list.forEach(function (r) { max = Math.max(max, impliedOf(r)); });
    var tbody = el('tbody');
    list.forEach(function (r, i) {
      var implied = impliedOf(r);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      tbody.appendChild(el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'rank', text: sandboxActive() ? String(i + 1) : String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' · ' + (r.chains.slice(0, 3).join(', ') || 'no chain recorded') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: '×' + r.multiple.toFixed(3) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((implied / (max || 1)) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(implied) }))),
        el('td', null, el('span', { class: 'chip ' + (r.on_watchlist ? 'watch' : ''), text: r.on_watchlist ? 'watchlist' : 'early' }))
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: sandboxActive()
          ? 'Sandbox ranking: the sliders below re-price every row locally. board.json keeps the stated model.'
          : 'Pre-token protocols by implied value. Select any row for its model breakdown and farm plan.' }),
        el('thead', null, el('tr', null,
          sortHeader('implied', 'Rank'),
          sortHeader('name', 'Protocol'),
          sortHeader('tvl', 'TVL'),
          sortHeader('growth', '7d'),
          sortHeader('age', 'Age'),
          sortHeader('multiple', 'Comp ×'),
          sortHeader('implied', 'Implied value'),
          el('th', { scope: 'col', text: 'Watchlist' })
        )),
        tbody
      )
    ));
  }

  function liveTable() {
    var count = document.getElementById('row-count');
    if (count) count.textContent = DATA.live.length + ' of ' + DATA.stats.live_total + ' trading protocols shown';
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('span', { class: 'chip live', text: 'trading' })),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' · ' + (r.chains.slice(0, 3).join(', ') || 'no chain recorded') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: r.mcap_usd ? '×' + (r.mcap_usd / r.tvl_usd).toFixed(3) : 'n/a' })
      ));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { text: 'Already trading: these protocols\' tokens exist, so their market cap is a market fact, not a model output. They are never mixed into the pre-token ranking — they are the comparables its multiples are read from.' }),
        el('thead', null, el('tr', null,
          el('th', { scope: 'col' }, el('button', { type: 'button', text: 'Status' })),
          el('th', { scope: 'col' }, el('button', { type: 'button', text: 'Protocol' })),
          el('th', { scope: 'col' }, el('button', { type: 'button', text: 'TVL' })),
          el('th', { scope: 'col' }, el('button', { type: 'button', text: '7d' })),
          el('th', { scope: 'col' }, el('button', { type: 'button', text: 'Market cap' })),
          el('th', { scope: 'col' }, el('button', { type: 'button', text: 'mcap / TVL' }))
        )),
        tbody
      )
    ));
  }

  function renderTable() {
    tableHost.textContent = '';
    tableHost.appendChild(state.tab === 'pre' ? boardTable() : liveTable());
  }

  function methodBox() {
    var cats = Object.keys(DATA.multiples.by_category).sort();
    var rows = cats.map(function (c) {
      var s = DATA.multiples.by_category[c];
      return el('tr', null,
        el('td', { text: c }),
        el('td', { class: 'num', text: '×' + s.multiple.toFixed(3) }),
        el('td', { class: 'num', text: String(s.comps) }));
    });
    rows.push(el('tr', null,
      el('td', null, el('b', { text: 'All other categories (global)' })),
      el('td', { class: 'num', text: '×' + DATA.multiples.global.multiple.toFixed(3) }),
      el('td', { class: 'num', text: String(DATA.multiples.global.comps) })));
    return el('section', { class: 'box' },
      el('h2', { text: 'The model, stated' }),
      el('p', { text: 'Implied value asks what a token would be worth if the protocol\'s record stayed as it is. It is priced from comparables: the market cap the market already pays per dollar of TVL for traded protocols of the same kind, read from this snapshot alone.' }),
      el('div', { class: 'formula' },
        el('span', { class: 'k', text: 'implied' }), ' = round( tvl × comp_multiple × (1 + clamp(7d, ' + M.growth_floor + ', ' + M.growth_cap + ') / 100 × ' + M.growth_weight + ') × (' + M.maturity_floor + ' + ' + M.maturity_range + ' × min(age, ' + M.maturity_days + 'd) / ' + M.maturity_days + 'd) )'
      ),
      el('p', { text: 'A category earns its own multiple with at least ' + M.min_category_comps + ' traded comparables (ratios winsorised to [' + M.ratio_floor + ', ' + M.ratio_cap + ']); the rest use the global median. Age is the time since DefiLlama first tracked the protocol — how long it has run with no token on record; an unknown age counts as ' + M.unknown_age_days + ' days. Off the board: anything whose token already trades, any Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX product, any versioned pool (a name ending V2, 2.0 and the like), any name carrying the whole word wrapped, staked or staking, and any product that begins with an exchange\'s name. Say a protocol records no token, never that it has none: the index is a record, not proof.' }),
      el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, el('th', { text: 'Category' }), el('th', { text: 'Multiple' }), el('th', { text: 'Comps' }))),
        el('tbody', null, rows)
      )
    );
  }

  function sandboxBox() {
    function slider(label, min, max, step, value, fmt, oninput) {
      var out = el('output', { text: fmt(value) });
      var input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
      input.addEventListener('input', function () { var v = parseFloat(input.value); out.textContent = fmt(v); oninput(v); });
      return el('div', { class: 'slider' }, el('label', { text: label }), input, out);
    }
    var box = el('section', { class: 'box' },
      el('h2', { text: 'Model sandbox' }),
      el('p', { text: 'The model is code, not a verdict: move a slider and the whole board re-prices and re-ranks in this page. board.json always keeps the stated model — the sandbox is for asking what the ranking is worth.' })
    );
    box.appendChild(slider('Multiple scale', 0.25, 3, 0.05, state.sandbox.multiple_scale, function (v) { return '×' + v.toFixed(2); }, function (v) { state.sandbox.multiple_scale = v; renderTable(); }));
    box.appendChild(slider('Growth weight', 0, 1.2, 0.05, state.sandbox.growth_weight, function (v) { return v.toFixed(2); }, function (v) { state.sandbox.growth_weight = v; renderTable(); }));
    box.appendChild(slider('Maturity range', 0, 0.6, 0.02, state.sandbox.maturity_range, function (v) { return v.toFixed(2); }, function (v) { state.sandbox.maturity_range = v; renderTable(); }));
    box.appendChild(el('button', { class: 'button', type: 'button', text: 'Reset to the stated model', onclick: function () {
      state.sandbox = { multiple_scale: 1, growth_weight: M.growth_weight, maturity_range: M.maturity_range };
      render();
    } }));
    return box;
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); renderTable(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var check = MODEL.impliedOf(row, M, null);
    var steps = MODEL.farmStepsFor(row);
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'rank', text: 'RANK ' + row.rank + ' OF ' + DATA.rows.length + (row.on_watchlist ? ' · WATCHLIST' : ' · EARLY FIND BELOW THE FLOOR') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Uncategorised') + ' · ' + (row.chains.join(', ') || 'no chain recorded') + ' · first tracked ' + (row.listed_at || 'on an unrecorded day') })),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value, worked' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Comp multiple (' + (row.multiple_basis === 'category' ? 'category' : 'global') + ', ' + row.multiple_comps + ' comps)' }), el('b', { text: '×' + row.multiple.toFixed(3) })),
        el('div', null, el('span', { text: '7d growth' }), el('b', { text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Growth factor' }), el('b', { text: '×' + check.growth_multiplier.toFixed(4) })),
        el('div', null, el('span', { text: 'Token-free age' }), el('b', { text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Maturity factor' }), el('b', { text: '×' + check.maturity_multiplier.toFixed(4) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'This page recomputes the row from the snapshot figures as ' + fmtUsd(check.implied) + (check.implied === row.implied_value_usd ? ' — the same number board.json carries.' : ' — which differs from the board, so the data would be stale.') + ' The multiple is the median market cap per TVL dollar of traded ' + (row.multiple_basis === 'category' ? (row.category || 'comparable') + ' protocols' : 'protocols across the whole index') + '. An estimate of worth if the record held, not a price and not a forecast of a launch.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      })),
      el('p', { class: 'sub', text: 'Costs are the plan\'s own estimates in dollars and gas at the snapshot date; the capital stays yours and the protocol\'s own page is the only place to claim anything from.' })
    ));
    if (!dialog.isConnected) app.appendChild(dialog);
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
    renderTable();
  }

  function footer() {
    return el('footer', null,
      el('p', { text: 'Built from one sealed snapshot: ' + DATA.source + '. The snapshot does not move and is not updated; a protocol\'s absence of a token here means the index records none, and its implied value is this board\'s own claim, never a market price.' }),
      el('p', { text: 'Token Radar ' + DATA.model_version + ' · ' + DATA.stats.ranked + ' pre-token protocols ranked · ' + DATA.stats.watchlist + ' watchlist protocols covered · rendered with no network.' })
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(spotlight());
    shell.appendChild(controls());
    shell.appendChild(tableHost);
    var grid = el('div', { class: 'grid2' });
    grid.appendChild(methodBox());
    grid.appendChild(sandboxBox());
    shell.appendChild(grid);
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    renderTable();
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
