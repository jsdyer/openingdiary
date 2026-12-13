# Opening Diary

By Jeffrey Dyer · [Open Opening Diary](https://coolcode.ca/openingdiary/)

<!-- coolcode:guide -->
Try the Sicilian Defense in the fictional diary. Three wins, a draw and two losses give a 50% win rate. Select a game to replay its moves, or compare the same opening as White and Black in Habits.
<!-- /coolcode:guide -->

## Study a player

Enter any public Chess.com username. The app finds the latest archive month and reads its games. To examine other years, change **From** and **Through** and choose **Load range**. **Select all months** fills those two controls without starting the download. Months are requested in sequence, newest first. Long histories take time and memory. **Stop loading** shows the completed portion with its coverage. A different username starts a new diary.

**Open PGN file** reads a local text file. Pick the player to study. Standard PGN headers must identify both players and a completed result, followed by the main line of moves in standard algebraic notation. Export games without private comments if you plan to share a file elsewhere. Alternate lines and comments do not enter this analysis. A replay stops at unsupported notation. Original game pages are available only for valid Chess.com game links.

Filter by month, playing colour, pace and result or type an opening name, ECO code or opponent. Select an opening family or variation to limit the diary to its games. Remove the active filter chip or press **Reset** to widen the selection. **Habits** compares time controls, colours, weekdays, finish times and months. Each chart scales its bars to its busiest group. The board highlights the last move. Use the slider, move buttons, recorded notation or flip the board.

## Sources, privacy and interpretation

- The [Chess.com Published Data API](https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it) is read on demand, without a key. The browser contacts `https://api.chess.com/pub/player/{username}/games/archives` and `https://api.chess.com/pub/player/{username}/games/{YYYY}/{MM}` directly. Only visitor-requested lookups leave the browser. The app sends neither the PGN file nor the username to CoolCode. No user data is embedded in share URLs or deliberately saved to browser storage. The browser's normal HTTP cache may apply. Clear removes the current diary from the page.
- The API can return cached or incomplete results, especially for the current month. Requests are serial and a rate limit stops further collection. Loaded months are reused until the diary changes. **Find games** starts a fresh lookup. There is no scheduled player collection, shared database or server-side game archive.
- Only completed standard games from the ordinary starting position count. Draws count in the denominator of wins divided by games. The player is matched case-insensitively. Duplicate game links count once. Separate PGN records without valid game links count independently. PGN tags are taken as supplied. A small sample or a filter on game outcome can make a percentage misleading.
- The service reports finish times in UTC. For a file, the end date takes precedence over UTCDate and Date. Unknown dates and uncertain UTC finish hours stay in separate groups. PGN clocks are shown as supplied or converted from seconds. Online speed classes come directly from the archive.
- The [Lichess opening dictionary](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) is a fixed CC0 reference. Matching uses the longest exact main-line prefix and may differ from Chess.com's labels, particularly after a transposition. A family combines names up to the first colon. Unmatched games use a supplied Opening tag or appear as unclassified. The game position uses [chess.js 1.4.0](https://www.npmjs.com/package/chess.js/v/1.4.0) by Jeff Hlywa, redistributed with its [BSD licence](web/vendor/chess-LICENSE.txt). The board and pieces are original. This independent project has no affiliation with either platform.
- The starting example uses invented records with legal opening sequences and fictional outcomes. It is available offline from the built site without contacting Chess.com.

## Expand or customize

Edit `web/config.mjs` to change the number of rows per page or add an example such as `['d4 d5 c4 dxc4', 'WDLL']`. Each letter is a result for the example player. The tests exercise extra lines. Real player choices and date ranges come from the current input. A normal push updates examples.

To review the opening book, download the five upstream TSV files at the pinned revision. Regenerate the dictionary with the Python standard library.

```sh
mkdir -p /tmp/opening-book
rev=48a8c0e733facfdc9a3723fe882e51ec28014074
for part in a b c d e
do
  curl --fail --location "https://raw.githubusercontent.com/lichess-org/chess-openings/$rev/$part.tsv" --output "/tmp/opening-book/$part.tsv"
done
python3 scripts/import_book.py /tmp/opening-book
```

For a new edition, update the revision in this file, `scripts/import_book.py` and `web/index.html` after reviewing its terms. Commit the validated dictionary. Review the chess.js package and its licence separately when upgrading. The vendored module is its ESM distribution with indentation normalized and trailing whitespace and the source map reference removed.

## Build, test and publish

Use Node 24 and Python 3.12+. The site has no build-time service dependency. Playwright is only needed for browser tests.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

The browser test uses a controlled archive response. For a manual source check, look up a known player, select a historical month, compare the counts against its monthly endpoint and verify a game link. Keep personal records out of test fixtures.

Enable GitHub Pages with Actions as the source. Push to main to validate and publish `dist/` through **Browser tool · Check and publish**. Pull requests only run checks. The hub maintains navigation, search, catalogue and reporting registration independently. Keep its guide and source records synchronized after changes.
