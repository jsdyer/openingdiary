import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  notation,
  position,
} from '../web/model.mjs';
import { playerURL, monthsOf, request, loadMonths } from '../web/pub.mjs';
import { demoLines, examples } from '../web/config.mjs';

const book = JSON.parse(readFileSync(new URL('../web/book.json', import.meta.url))).entries;
const find = indexBook(book);
const pgn =
  '[Event "Test"]\n[White "Ada"]\n[Black "Demo"]\n[Result "0-1"]\n[Date "2025.12.25"]\n\n1. e4 {[%clk 0:01:15]} 1... c5 2.Nf3 d6 (2...Nc6 (2...d5)) 0-1';
const item = {
  pgn,
  url: 'https://www.chess.com/game/live/123456',
  rules: 'chess',
  time_class: 'blitz',
  end_time: 1767225600,
};
test('local file reads adjacent games, comments and variations, excludes incomplete games', () => {
  const raw = readPGN([pgn, pgn.replace('0-1', '1/2-1/2'), pgn.replace('0-1', '*')].join('\r\n\r\n'));
  assert.equal(raw.length, 3);
  const games = raw.map((i) => fromPGN(i, find)).filter(Boolean);
  assert.equal(games.length, 2);
  assert.deepEqual(games[0].moves, ['e4', 'c5', 'Nf3', 'd6']);
  assert.equal(games[0].zone, 'Unknown');
  assert.deepEqual(
    players(games).map((p) => p.n),
    [2, 2],
  );
  assert.deepEqual(results(forPlayer(games, 'DEMO')), { win: 1, loss: 0, draw: 1, n: 2 });
  assert.equal(forPlayer(games, 'other').length, 0);
});
test('public archive uses ending month, excludes variants and repeats, never links unsafe URLs', () => {
  const games = archiveGames(
    [item, item, { ...item, rules: 'chess960' }, { ...item, url: 'javascript:alert(1)' }, { pgn: '' }],
    find,
  );
  assert.equal(games.length, 3);
  assert.equal(games.at(-1).url, '');
  const data = forPlayer(games, 'ada');
  assert.equal(data.length, 2);
  assert.equal(data[0].side, 'White');
  assert.equal(data[0].outcome, 'loss');
  assert.equal(data[0].date, '2026-01-01');
  assert.equal(data[0].zone, '00–05');
  assert.equal(subset(data, { speed: 'blitz', outcome: 'loss', search: 'sicilian' }).length, 2);
  assert.equal(subset(data, { side: 'Black' }).length, 0);
  assert.equal(subset(data, { search: 'demo' }).length, 2);
});
test('replay castling and invalid moves, classify longest known prefix', () => {
  const moves = notation('1. e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.0-0 $2 Be7?!');
  assert.equal(position(moves, 9).board[62].type, 'k');
  assert.equal(position(['e5'], 1), null);
  assert.equal(find(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']).code, 'B90');
  assert.equal(find(['e4', 'c5']).family, 'Sicilian Defense');
});
test('all examples are legal, wins include draws in the denominator, new presets appear automatically', () => {
  const n = examples().length;
  demoLines.push(['e4 e5 Nf3', 'W']);
  try {
    const games = examples().map((x) => fromPGN(x, find));
    assert.equal(games.length, n + 1);
    games.forEach((g) => assert.ok(position(g.moves, g.moves.length)));
    const group = groups(forPlayer(games, 'Example'), 'family').find((g) => g.name === 'Sicilian Defense');
    assert.equal(percent(group.win, group.n), '50%');
    assert.ok(group.draw);
  } finally {
    demoLines.pop();
  }
});
test('archive index extracts only months, validates usernames, rejects invalid months', () => {
  assert.throws(() => playerURL('bad/name'));
  assert.equal(playerURL(' A-B_1 '), 'https://api.chess.com/pub/player/a-b_1/games/');
  assert.deepEqual(monthsOf({ archives: ['/2026/13', '/2025/06', '/2025/06', '/2025/02'] }), [
    '2025-02',
    '2025-06',
  ]);
});
test('one request at a time, reuse already loaded records, stop on HTTP errors', async () => {
  const cache = new Map([['2025-02', {}]]),
    control = new AbortController(),
    calls = [];
  let outstanding = 0;
  await loadMonths(
    'base/',
    ['2025-01', '2025-02', '2025-03'],
    cache,
    control.signal,
    (key, games) => {
      if (games) cache.set(key, games);
    },
    async (url) => {
      assert.equal(++outstanding, 1);
      calls.push(url);
      await new Promise((r) => setTimeout(r, 10));
      outstanding--;
      return { games: [] };
    },
  );
  assert.deepEqual(calls, ['base/2025/03', 'base/2025/01']);
  control.abort();
  await loadMonths('base/', ['2025-04'], cache, control.signal, () => assert.fail());
  const original = global.fetch;
  try {
    global.fetch = async (_, opts) => {
      assert.equal(opts.credentials, 'omit');
      return { status: 429, ok: false };
    };
    await assert.rejects(request('test', new AbortController().signal), /paused/);
  } finally {
    global.fetch = original;
  }
});
