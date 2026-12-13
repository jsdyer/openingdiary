import { position, labelMove } from './model.mjs';
const svg = 'http://www.w3.org/2000/svg';
const paths = {
  p: 'M16 37Q24 31 24 24A10 10 0 1 1 36 24Q36 31 44 37V42H16Z M13 44H47L50 51H10Z',
  r: 'M12 8H20V16H26V8H34V16H40V8H48V23H12Z M18 25H42L45 42H15Z M12 44H48L51 51H9Z',
  n: 'M16 42Q17 34 29 24L20 27L14 33L7 27L17 12L24 11L23 4L33 10Q48 13 46 42Z M24 17L23 19L21 18Z M13 44H47L50 51H10Z',
  b: 'M30 5Q18 15 18 24Q18 31 25 34L14 42H46L35 34Q45 29 40 17L31 26L29 24L38 14Z M13 44H47L50 51H10Z',
  q: 'M17 36L8 14L21 25L20 11L27 25L30 6L34 25L41 11L40 25L52 14L43 36Z M17 38H43L46 42H14Z M12 44H48L51 51H9Z',
  k: 'M30 4V17M24 9H36 M16 37Q2 13 24 19L30 24L36 19Q58 13 44 37Z M16 39H44L46 42H14Z M12 44H48L51 51H9Z',
};
const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
export function renderBoard(node, moves, index, flip) {
  const state = position(moves, index);
  node.replaceChildren();
  if (!state) {
    node.textContent = 'Replay unavailable for this notation. Step back to an earlier move.';
    node.setAttribute('aria-label', node.textContent);
    return;
  }
  const description = [flip ? 'Black at bottom' : 'White at bottom'];
  for (let i = 0; i < 64; i++) {
    const offset = flip ? 63 - i : i,
      file = offset % 8,
      rank = 8 - Math.floor(offset / 8),
      letter = 'abcdefgh'[file],
      address = letter + rank;
    const piece = state.board[offset],
      cell = document.createElement('div');
    if ((file + rank) % 2) cell.className = 'dark';
    if ([state.last?.from, state.last?.to].includes(address)) cell.classList.add('mark');
    if (piece) {
      const white = piece.color === 'w',
        icon = document.createElementNS(svg, 'svg'),
        path = document.createElementNS(svg, 'path');
      icon.setAttribute('viewBox', '0 0 60 60');
      path.setAttribute('d', paths[piece.type]);
      path.setAttribute('fill', white ? '#fff9e5' : '#24182f');
      path.setAttribute('stroke', white ? '#302037' : '#281e34');
      path.setAttribute('stroke-width', '2.6');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('stroke-linecap', 'round');
      icon.append(path);
      cell.append(icon);
      description.push((white ? 'white ' : 'black ') + names[piece.type] + ' ' + address);
    }
    if (i >= 56) {
      const mark = document.createElement('i');
      mark.textContent = letter;
      cell.append(mark);
    }
    if (i % 8 === 0) {
      const mark = document.createElement('i');
      mark.textContent = rank;
      mark.className = 'rank';
      cell.append(mark);
    }
    node.append(cell);
  }
  node.setAttribute('aria-label', description.join(', '));
}
export const played = (moves, index) =>
  index === 0 ? 'Start' : (index % 2 ? '' : index / 2 + '… ') + labelMove(moves[index - 1], index - 1);
