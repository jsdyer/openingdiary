import { Chess, DEFAULT_POSITION } from './vendor/chess.mjs';

const norm = (x) => x.trim().toLowerCase();
export const percent = (n, total) => (total ? Number(((n * 100) / total).toFixed(1)) + '%' : '—');
export const labelMove = (move, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + move;
export const line = (moves) => moves.map(labelMove).join(' ');

// Ignore nested variations, annotations and clock comments. Keep only the main line.
export function notation(text) {
  let depth = 0,
    token = '',
    moves = [];
  const push = () => {
    const move = token
      .replace(/^\d+\.+|^\.+|[!?]+$/g, '')
      .replace(/^0-0-0/, 'O-O-O')
      .replace(/^0-0/, 'O-O');
    token = '';
    if (move && !['1-0', '0-1', '1/2-1/2', '*', 'e.p.'].includes(move)) moves.push(move);
  };
  for (const c of text.replace(/\{[^}]*\}|;[^\n]*|\$\d+/g, ' ')) {
    if (c === '(') {
      push();
      depth++;
    } else if (c === ')') depth = Math.max(0, depth - 1);
    else if (!depth) {
      if (/\s/.test(c)) push();
      else token += c;
    }
  }
  push();
  return moves;
}
export function indexBook(entries) {
  const root = new Map();
  for (const [code, name, pgn] of entries) {
    let pointer = root;
    const moves = notation(pgn);
    for (const move of moves) {
      if (!pointer.has(move)) pointer.set(move, new Map());
      pointer = pointer.get(move);
    }
    pointer.tag = { code, name, ply: moves.length, family: name.split(':')[0] };
  }
  return (moves) => {
    let pointer = root,
      tag;
    for (const move of moves) {
      pointer = pointer.get(move);
      if (!pointer) break;
      if (pointer.tag) tag = pointer.tag;
    }
    return tag;
  };
}
function dateOf(value) {
  const d = String(value || '').replaceAll('.', '-');
  if (!/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d)
    return '';
  return d;
}
export function readPGN(text) {
  const games = [];
  let tags = {},
    lines = [];
  function save() {
    if (Object.keys(tags).length) games.push({ tags, moves: notation(lines.join('\n')) });
    tags = {};
    lines = [];
  }
  for (const source of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = source.trim(),
      tag = line.match(/^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]$/);
    if (!line || line.startsWith('%')) continue;
    if (tag) {
      if (lines.length || (tag[1] === 'Event' && tags.Event)) save();
      tags[tag[1]] = tag[2].replace(/\\(["\\])/g, '$1');
    } else lines.push(line);
  }
  save();
  return games;
}
function validLink(url) {
  return /^https:\/\/(?:www\.)?chess\.com\/game\/(?:live|daily)\/[0-9a-f-]+$/i.test(url) ? url : '';
}
function clock(value) {
  if (!value || value === '-' || value === '?') return 'Unspecified';
  const bits = value.match(/^(\d+)(?:\+(\d+))?$/);
  if (!bits) return value;
  const seconds = Number(bits[1]);
  return (seconds % 60 ? seconds + ' s' : seconds / 60 + ' min') + (bits[2] ? ' + ' + bits[2] + ' s' : '');
}
export function fromPGN(record, find, source = {}) {
  if (!record) return null;
  const { tags: t, moves } = record;
  if (
    !t.White ||
    !t.Black ||
    !['1-0', '0-1', '1/2-1/2'].includes(t.Result) ||
    !moves.length ||
    (source.rules && source.rules !== 'chess') ||
    (t.Variant && !/^(standard|chess|normal)$/i.test(t.Variant)) ||
    (t.FEN && t.FEN.split(' ').slice(0, 4).join(' ') !== DEFAULT_POSITION.split(' ').slice(0, 4).join(' '))
  )
    return null;
  const tag = find(moves);
  const end = Number.isInteger(source.end_time) ? new Date(source.end_time * 1000).toISOString() : '';
  const date = end.slice(0, 10) || dateOf(t.EndDate) || dateOf(t.UTCDate) || dateOf(t.Date);
  const hour =
    end.slice(11, 13) ||
    (/^([01]\d|2[0-3]):/.test(t.EndTime) && t.Timezone === 'UTC' ? t.EndTime.slice(0, 2) : '');
  const zone = hour ? ['00–05', '06–11', '12–17', '18–23'][Math.floor(+hour / 6)] : 'Unknown';
  const white = source.white?.username || t.White,
    black = source.black?.username || t.Black;
  return {
    white,
    black,
    result: t.Result,
    moves,
    date,
    month: date.slice(0, 7) || 'Undated',
    zone,
    weekday: date ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(date).getUTCDay()] : 'Unknown',
    speed: source.time_class || clock(t.TimeControl),
    clock: clock(t.TimeControl),
    url: validLink(source.url || t.Link),
    code: tag?.code || t.ECO || '',
    ply: tag?.ply || 0,
    family: tag?.family || t.Opening || 'Unclassified',
    name: tag?.name || t.Opening || 'Unclassified',
  };
}
export function archiveGames(list, find) {
  return list.map((item) => fromPGN(readPGN(item.pgn || '')[0], find, item)).filter(Boolean);
}
export function players(games) {
  const count = new Map();
  for (const game of games)
    for (const player of [game.white, game.black]) {
      const key = norm(player);
      if (!count.has(key)) count.set(key, { player, n: 0 });
      count.get(key).n++;
    }
  return [...count.values()].sort((a, b) => b.n - a.n);
}
export function forPlayer(games, name) {
  const key = norm(name),
    seen = new Set(),
    data = [];
  for (const game of games) {
    const w = key === norm(game.white);
    if (!w && key !== norm(game.black)) continue;
    if (game.url && seen.has(game.url)) continue;
    if (game.url) seen.add(game.url);
    const outcome = game.result === '1/2-1/2' ? 'draw' : game.result === (w ? '1-0' : '0-1') ? 'win' : 'loss';
    data.push({ ...game, outcome, side: w ? 'White' : 'Black', opponent: w ? game.black : game.white });
  }
  return data.sort((a, b) => b.date.localeCompare(a.date));
}
export function subset(games, filters) {
  const query = norm(filters.search || '');
  return games.filter(
    (g) =>
      Object.entries(filters).every(([key, value]) => key === 'search' || !value || g[key] === value) &&
      (!query ||
        norm([g.opponent, g.name, g.code, g.family, line(g.moves.slice(0, 16))].join(' ')).includes(query)),
  );
}
export function results(games) {
  const counts = { win: 0, draw: 0, loss: 0, n: games.length };
  for (const g of games) counts[g.outcome]++;
  return counts;
}
export function groups(games, field) {
  const map = new Map();
  for (const g of games) {
    const k = g[field];
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(g);
  }
  return [...map]
    .map(([name, items]) => ({ name, items, ...results(items) }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}
export function position(moves, index) {
  const chess = new Chess();
  let last;
  for (const san of moves.slice(0, index)) {
    try {
      last = chess.move(san, { strict: true });
    } catch {
      return null;
    }
  }
  return { board: chess.board().flat(), last };
}
