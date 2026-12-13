// Add an opening as [main-line SAN, list of outcomes for the player].
// All outcomes and dates in the practice diary are fictional.
export const demoLines = [
  ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'WWLDWL'],
  ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6', 'LWWD'],
  ['d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', 'WDWL'],
  ['e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'WLL'],
  ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'LW'],
  ['e4 e6 d4 d5 e5 c5', 'LDW'],
  ['d4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'DW'],
];
export const rowsPerPage = 9;
export function examples() {
  let k = 0;
  return demoLines.flatMap(([line, results]) =>
    [...results].map((r, i) => {
      const z = k++,
        white = z % 2 === 0,
        opponent = ['Lake', 'River', 'Cloud', 'Snow', 'Fern'][z % 5] + ' · sample';
      const winner = (white && r === 'W') || (!white && r === 'L') ? '1-0' : '0-1';
      return {
        tags: {
          White: white ? 'Example' : opponent,
          Black: white ? opponent : 'Example',
          Result: r === 'D' ? '1/2-1/2' : winner,
          TimeControl: ['180', '600', '180', '60'][z % 4],
          Date: '2025.0' + ((z % 3) + 1) + '.' + String((z % 27) + 1).padStart(2, '0'),
          EndTime: ['13:05', '18:51', '22:10', '07:15', '01:03'][z % 5],
          Timezone: 'UTC',
        },
        moves: line.split(' '),
        speed: ['blitz', 'rapid', 'blitz', 'bullet'][z % 4],
      };
    }),
  );
}
