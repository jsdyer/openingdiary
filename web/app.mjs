import {
  indexBook,
  archiveGames,
  readPGN,
  fromPGN,
  players,
  forPlayer,
  subset,
  groups,
  results,
  percent,
  labelMove,
} from './model.mjs';
import { playerURL, monthsOf, request, loadMonths } from './pub.mjs';
import { renderBoard, played } from './board.mjs';
import { examples, rowsPerPage } from './config.mjs';

const $ = (id) => document.getElementById(id);
const node = (tag, text = '', css = '') => {
  const n = document.createElement(tag);
  n.textContent = text;
  if (css) n.className = css;
  return n;
};
const action = (title, handler) => {
  const b = node('button', title);
  b.onclick = handler;
  return b;
};
const link = (title, url) => {
  const a = node('a', title);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
};
const status = (text) => {
  $('status').textContent = text;
};
const count = (n, thing) => n.toLocaleString('en-CA') + ' ' + thing + (n === 1 ? '' : 's');
const cap = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);
const monthText = (m) =>
  /^\d{4}-\d\d$/.test(m)
    ? new Date(m + '-01').toLocaleDateString('en-CA', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : m;
const controls = ['month', 'side', 'speed', 'outcome', 'search'];
let pool = [],
  rows = [],
  selected,
  flip = false,
  ply = 0,
  view = 'openings',
  page = 0,
  extra = {},
  find;
let local = [],
  keys = [],
  base = '',
  name = '',
  controller,
  origin = '',
  cache = new Map();
function options(id, items, format = (x) => x, initial = '') {
  const list = $(id);
  list.replaceChildren();
  if (initial) list.add(new Option(initial, ''));
  for (const value of items) list.add(new Option(format(value), value));
}
function busy(on) {
  for (const id of ['player', 'load', 'import', 'from', 'to', 'apply', 'all', 'example', 'person'])
    $(id).disabled = on;
  $('stop').hidden = !on;
}
function resetSource() {
  local = [];
  cache.clear();
  keys = [];
  name = '';
  base = '';
  origin = '';
  pool = [];
  rows = [];
  selected = null;
  for (const id of ['archive', 'diary', 'local', 'clear', 'viewer']) $(id).hidden = true;
  for (const id of [
    'board',
    'notation',
    'rows',
    'person',
    'record',
    'chips',
    'summary',
    'game-links',
    'from',
    'to',
  ])
    $(id).replaceChildren();
  for (const id of ['coverage', 'title', 'available', 'game-title', 'game-info', 'game-meta', 'move', 'page'])
    $(id).textContent = '';
  $('file').value = '';
  $('search').value = '';
  for (const id of controls.slice(0, -1)) $(id).replaceChildren();
  $('board').removeAttribute('aria-label');
  status('');
}
function clearFilters() {
  for (const id of controls) $(id).value = '';
  extra = {};
  page = 0;
}
function show(games, player, source, info, total = games.length) {
  pool = forPlayer(games, player);
  $('title').textContent = source;
  $('clear').hidden = false;
  $('diary').hidden = !pool.length;
  if (!pool.length) {
    status('No completed standard games found for this player. Try another month or file.');
    return;
  }
  $('coverage').textContent = info;
  $('record').textContent =
    count(pool.length, 'game') +
    ' included. ' +
    (total > pool.length
      ? count(total - pool.length, 'record') +
        ' excluded by game type, player, result, notation or repeated link. '
      : '');
  if (base) $('record').append(link('Public archive index', base + 'archives'));
  else
    $('record').append(
      origin === 'demo'
        ? 'These example games show just the opening moves. Results are invented.'
        : 'Imported in this browser. Times in an unknown zone are grouped as unknown.',
    );
  for (const id of controls.slice(0, -1)) {
    const vals = [...new Set(pool.map((g) => g[id]))].sort();
    if (id === 'month') vals.reverse();
    options(
      id,
      vals,
      id === 'month' ? monthText : cap,
      { month: 'All loaded', side: 'Both', speed: 'Any pace', outcome: 'All results' }[id],
    );
  }
  clearFilters();
  view = 'openings';
  selected = null;
  update();
}
function demo() {
  resetSource();
  origin = 'demo';
  const data = examples().map((x) => fromPGN(x, find, { time_class: x.speed }));
  show(data, 'Example', 'Example diary', 'Jan – Mar 2025 · Fictional games');
  status('Try an opening to see the moves. Load your own games to replace this example.');
}
function loadLocal() {
  status('');
  const user = $('person').value;
  show(local, user, user + ' · PGN', 'Local file · Choose a player above', local.length + skipped);
}
let skipped = 0;
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  busy(true);
  $('stop').hidden = true;
  $('clear').hidden = true;
  try {
    resetSource();
    origin = 'local';
    const raw = readPGN(await file.text());
    local = raw.map((x) => fromPGN(x, find)).filter(Boolean);
    skipped = raw.length - local.length;
    if (!local.length)
      throw Error('No completed standard games found. Choose a PGN with White, Black, Result and moves.');
    $('local').hidden = false;
    $('person').replaceChildren(
      ...players(local).map(({ player, n }) => new Option(player + ' (' + n + ')', player)),
    );
    loadLocal();
  } catch (error) {
    status(error.message);
  } finally {
    busy(false);
  }
};
$('person').onchange = loadLocal;
$('import').onclick = () => $('file').click();
$('example').onclick = demo;
$('clear').onclick = () => {
  resetSource();
  $('player').value = '';
  $('player').focus();
  status('Diary cleared.');
};
$('stop').onclick = () => controller?.abort();

async function collect(first = false) {
  if (!first && $('from').value > $('to').value) {
    status('Choose a start month on or before the end month.');
    return;
  }
  busy(true);
  $('clear').hidden = true;
  controller = new AbortController();
  const { signal } = controller;
  let wanted = [],
    error = '';
  try {
    if (first) {
      const user = $('player').value.trim(),
        url = playerURL(user);
      resetSource();
      name = user;
      base = url;
      origin = 'pub';
      status('Finding public archives for ' + user + '…');
      keys = monthsOf(await request(base + 'archives', signal));
      if (!keys.length) throw Error('No public game months listed for this username. Try a PGN instead.');
      options('from', keys, monthText);
      options('to', keys, monthText);
      $('from').value = $('to').value = keys.at(-1);
      $('available').textContent = name + ' · ' + count(keys.length, 'archive month');
      $('archive').hidden = false;
    }
    wanted = keys.filter((x) => x >= $('from').value && x <= $('to').value);
    $('diary').hidden = true;
    await loadMonths(base, wanted, cache, signal, (key, games) => {
      if (!games)
        status(
          'Reading ' +
            monthText(key) +
            ' · ' +
            wanted.filter((x) => cache.has(x)).length +
            ' of ' +
            wanted.length +
            ' months ready…',
        );
      else cache.set(key, { total: games.length, data: archiveGames(games, find) });
    });
  } catch (e) {
    error = e.message;
  } finally {
    busy(false);
    $('clear').hidden = false;
    if (signal.aborted) error = 'Stopped loading.';
    const loaded = wanted.filter((key) => cache.has(key));
    if (loaded.length) {
      const all = loaded.flatMap((k) => cache.get(k).data),
        total = loaded.reduce((n, k) => n + cache.get(k).total, 0);
      const range = monthText(loaded[0]) + (loaded.length > 1 ? ' – ' + monthText(loaded.at(-1)) : '');
      status(
        error ? error + ' Showing only ' + loaded.length + ' of ' + wanted.length + ' requested months.' : '',
      );
      show(
        all,
        name,
        name + ' · Chess.com',
        range + ' · ' + count(loaded.length, 'archive month') + ' · UTC',
        total,
      );
    } else status(error || 'No months selected.');
  }
}
$('lookup').onsubmit = (e) => {
  e.preventDefault();
  collect(true);
};
$('apply').onclick = () => collect(false);
$('all').onclick = () => {
  $('from').value = keys[0];
  $('to').value = keys.at(-1);
  status('Press Load range to read all ' + keys.length + ' months, one at a time.');
};

function summary() {
  const r = results(rows);
  $('summary').replaceChildren();
  for (const [title, n, cls] of [
    ['Games', r.n, ''],
    ['Win rate', percent(r.win, r.n), 'rate'],
    ['Won', r.win, 'win'],
    ['Drew', r.draw, 'draw'],
    ['Lost', r.loss, 'loss'],
  ]) {
    const item = node('div', title, cls);
    item.prepend(node('b', n.toLocaleString('en-CA')));
    $('summary').append(item);
  }
}
function switchView(id) {
  view = id;
  page = 0;
  for (const k of ['openings', 'habits', 'games']) $(k).setAttribute('aria-pressed', String(k === view));
  $('opening-controls').hidden = view !== 'openings';
}
function select(g) {
  selected = g;
  ply = Math.min(g.ply || 6, g.moves.length);
  flip = g.side === 'Black';
  $('viewer').hidden = false;
  $('game-info').textContent = (g.code ? g.code + ' · ' : '') + g.side + ' · ' + g.outcome;
  $('game-title').textContent = g.name;
  $('game-meta').textContent = [
    g.date || 'Undated',
    'vs ' + g.opponent,
    g.speed === g.clock ? g.clock : g.speed + ' · ' + g.clock,
  ].join(' · ');
  $('slider').max = g.moves.length;
  $('game-links').replaceChildren();
  if (g.url) $('game-links').append(link('Chess.com game', g.url));
  const family = action('See this family', () => drill('family', g.family));
  $('game-links').append(family);
  $('notation').replaceChildren(...g.moves.map((san, i) => action(labelMove(san, i), () => move(i + 1))));
  move(ply);
}
function move(step) {
  if (!selected) return;
  const { moves } = selected;
  ply = Math.max(0, Math.min(moves.length, step));
  renderBoard($('board'), moves, ply, flip);
  $('move').textContent = played(moves, ply);
  $('slider').value = ply;
  $('slider').setAttribute('aria-valuetext', played(moves, ply));
  $('start').disabled = $('back').disabled = !ply;
  $('end').disabled = $('forward').disabled = ply === moves.length;
  [...$('notation').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === ply - 1)));
}
function inspect(g) {
  select(g);
  drawRows();
  if (matchMedia('(max-width:820px)').matches) $('viewer').focus();
}
function drill(key, value) {
  if (controls.includes(key)) $(key).value = value;
  else extra[key] = value;
  view = 'games';
  update();
  $('games').focus();
}
function summaryRow(group, key, maximum) {
  const b = action('', () => drill(key, group.name));
  const top = node('span', '', 'line');
  top.append(
    node('strong', key === 'month' ? monthText(group.name) : cap(group.name)),
    node('b', percent(group.win, group.n) + ' wins'),
  );
  const meter = node('span', '', 'meter');
  meter.setAttribute('aria-hidden', 'true');
  for (const kind of ['win', 'draw', 'loss']) {
    const mark = node('span', '', kind);
    mark.style.width = (100 * group[kind]) / maximum + '%';
    meter.append(mark);
  }
  b.append(
    top,
    meter,
    node(
      'small',
      count(group.n, 'game') + ' · ' + group.win + ' won · ' + group.draw + ' drew · ' + group.loss + ' lost',
    ),
  );
  return b;
}
function ledger(g) {
  const b = action('', () => inspect(g));
  const top = node('span', '', 'line');
  top.append(node('strong', g.name), node('b', cap(g.outcome)));
  b.append(top, node('small', [g.date || 'Undated', g.side, 'vs ' + g.opponent, g.speed].join(' · ')));
  b.setAttribute('aria-current', String(selected === g));
  return b;
}
function drawRows() {
  const list = $('rows');
  list.replaceChildren();
  $('paging').hidden = true;
  $('hint').textContent = '';
  if (!rows.length) {
    $('hint').textContent = 'No matching games. Change a filter or press Reset.';
    return;
  }
  if (view === 'habits') {
    $('hint').textContent =
      'Longer bars mean more games within each chart. Choose a bar to inspect the games.';
    for (const [key, title] of [
      ['side', 'Colour'],
      ['speed', 'Time control'],
      ['weekday', 'Day of play'],
      ['zone', 'Finish hour · UTC'],
      ['month', 'Games by month'],
    ]) {
      const sets = groups(rows, key);
      if (key === 'weekday') {
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Unknown'];
        sets.sort((a, b) => days.indexOf(a.name) - days.indexOf(b.name));
      }
      if (key === 'zone' || key === 'month') sets.sort((a, b) => a.name.localeCompare(b.name));
      const max = Math.max(...sets.map((g) => g.n));
      list.append(node('h4', title), ...sets.map((g) => summaryRow(g, key, max)));
    }
    return;
  }
  const sorted = view === 'openings' ? groups(rows, $('group').value) : rows;
  if (view === 'openings') {
    const sort = $('sort').value;
    if (sort !== 'count') sorted.sort((a, b) => (a.win / a.n - b.win / b.n) * (sort === 'wins' ? -1 : 1));
    $('hint').textContent =
      'Choose an opening for its games. Bar length shows game count. Check small samples before comparing win rates.';
  } else $('hint').textContent = 'Choose a game to replay its recorded moves.';
  const max = view === 'openings' ? Math.max(...sorted.map((g) => g.n)) : 0;
  const first = page * rowsPerPage;
  for (const g of sorted.slice(first, first + rowsPerPage))
    list.append(view === 'openings' ? summaryRow(g, $('group').value, max) : ledger(g));
  $('paging').hidden = sorted.length <= rowsPerPage;
  $('page').textContent =
    first + 1 + '–' + Math.min(first + rowsPerPage, sorted.length) + ' of ' + sorted.length;
  $('prev').disabled = page === 0;
  $('next').disabled = first + rowsPerPage >= sorted.length;
}
function update() {
  const criteria = Object.fromEntries(controls.map((k) => [k, $(k).value]));
  rows = subset(pool, { ...criteria, ...extra });
  $('chips').replaceChildren();
  for (const [key, label] of Object.entries(extra))
    $('chips').append(
      action(label + ' ×', () => {
        delete extra[key];
        update();
      }),
    );
  switchView(view);
  summary();
  if (!rows.length) {
    selected = null;
    $('viewer').hidden = true;
  } else if (!rows.includes(selected)) select(rows[0]);
  drawRows();
}
for (const id of controls) $(id).oninput = update;
for (const id of ['group', 'sort'])
  $(id).onchange = () => {
    page = 0;
    drawRows();
  };
for (const id of ['openings', 'habits', 'games'])
  $(id).onclick = () => {
    switchView(id);
    drawRows();
  };
$('reset').onclick = () => {
  clearFilters();
  update();
};
$('prev').onclick = () => {
  page--;
  drawRows();
};
$('next').onclick = () => {
  page++;
  drawRows();
};
$('flip').onclick = () => {
  flip = !flip;
  move(ply);
};
$('slider').oninput = () => move(+$('slider').value);
$('start').onclick = () => move(0);
$('end').onclick = () => move(selected.moves.length);
$('back').onclick = () => move(ply - 1);
$('forward').onclick = () => move(ply + 1);
try {
  const book = await (await fetch('./book.json')).json();
  find = indexBook(book.entries);
  busy(false);
  demo();
} catch (e) {
  status('The local opening book could not load. Please reload the page.');
  console.error(e);
}
