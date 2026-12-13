// Only issue serial, visitor-requested, read-only public archive lookups.
export function playerURL(name) {
  const user = name.trim().toLowerCase();
  if (!/^[a-z0-9_-]+$/.test(user))
    throw Error('Enter just the Chess.com username, without spaces or a profile link.');
  return 'https://api.chess.com/pub/player/' + user + '/games/';
}

export function monthsOf(body) {
  if (!Array.isArray(body.archives)) throw Error('Unexpected archive index. Try a PGN file instead.');
  const keys = body.archives
    .map((url) => String(url).match(/\/(\d{4})\/(0[1-9]|1[0-2])\/?$/))
    .filter(Boolean)
    .map((m) => m[1] + '-' + m[2]);
  return [...new Set(keys)].sort();
}

export async function request(url, signal) {
  let r;
  try {
    r = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    });
  } catch {
    throw Error('The browser could not reach Chess.com. Try again later or open a PGN file.');
  }
  if (r.status === 429) throw Error('Chess.com paused requests. Please wait before trying again.');
  if (r.status === 404 || r.status === 410)
    throw Error('Chess.com could not find this player or archive. Check the spelling.');
  if (!r.ok) throw Error('Chess.com returned ' + r.status + '. Try a PGN file or return later.');
  try {
    return await r.json();
  } catch {
    throw Error('Chess.com did not return a game archive. Try a PGN file.');
  }
}

export async function loadMonths(base, keys, cache, signal, progress, get = request) {
  for (const key of [...keys].reverse()) {
    if (signal.aborted) return;
    if (cache.has(key)) continue;
    progress(key);
    const body = await get(base + key.replace('-', '/'), signal);
    if (signal.aborted) return;
    if (!Array.isArray(body.games))
      throw Error('Unreadable monthly archive. Try a smaller range or use a PGN file.');
    progress(key, body.games);
  }
}
