export const SIZE = 11;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

const CELL_COUNT = SIZE * SIZE;
const AXES = [[1, 0], [0, 1], [1, 1], [1, -1]];

export function other(color) {
  return color === BLACK ? WHITE : BLACK;
}

export function emptyBoard() {
  return Array(CELL_COUNT).fill(EMPTY);
}

export function coord(index) {
  if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) return '';
  return `${String.fromCharCode(65 + (index % SIZE))}${Math.floor(index / SIZE) + 1}`;
}

export function indexOfCoord(value) {
  if (typeof value !== 'string') return -1;
  const match = /^([a-k])(1[01]|[1-9])$/i.exec(value.trim());
  if (!match) return -1;
  return (Number(match[2]) - 1) * SIZE + match[1].toUpperCase().charCodeAt(0) - 65;
}

function validIndex(index) {
  return Number.isInteger(index) && index >= 0 && index < CELL_COUNT;
}

function countAxis(board, index, color, dx, dy) {
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  let total = 1;

  for (const direction of [-1, 1]) {
    let nx = x + dx * direction;
    let ny = y + dy * direction;
    while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === color) {
      total += 1;
      nx += dx * direction;
      ny += dy * direction;
    }
  }
  return total;
}

export function winsAt(board, index, color) {
  return AXES.some(([dx, dy]) => countAxis(board, index, color, dx, dy) >= 5);
}

/**
 * Returns each full contiguous winning run through index. If color is supplied,
 * the stone at index is treated hypothetically as that color; board[index] need
 * not already contain it. Overlines are returned in full.
 */
export function winningLines(board, index, color = board?.[index]) {
  if (!Array.isArray(board) || board.length !== CELL_COUNT || !validIndex(index)) return [];
  if (color !== BLACK && color !== WHITE) return [];
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  const lines = [];

  for (const [dx, dy] of AXES) {
    const line = [index];
    for (const direction of [-1, 1]) {
      let nx = x + dx * direction;
      let ny = y + dy * direction;
      const side = [];
      while (nx >= 0 && nx < SIZE && ny >= 0 && ny < SIZE && board[ny * SIZE + nx] === color) {
        side.push(ny * SIZE + nx);
        nx += dx * direction;
        ny += dy * direction;
      }
      if (direction < 0) line.unshift(...side.reverse());
      else line.push(...side);
    }
    if (line.length >= 5) lines.push(line);
  }
  return lines;
}

export function winningMoves(board, color) {
  if (!Array.isArray(board) || board.length !== CELL_COUNT || (color !== BLACK && color !== WHITE)) return [];
  const wins = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    if (board[index] === EMPTY && winsAt(board, index, color)) wins.push(index);
  }
  return wins;
}

export function createGame() {
  return { board: emptyBoard(), moves: [], turn: BLACK, winner: EMPTY, lines: [], draw: false };
}

export function playMove(game, index) {
  if (!game || !Array.isArray(game.board) || game.board.length !== CELL_COUNT || !Array.isArray(game.moves)) return null;
  if (!validIndex(index) || game.board[index] !== EMPTY || game.winner !== EMPTY || game.draw) return null;
  if (game.turn !== BLACK && game.turn !== WHITE) return null;

  const board = game.board.slice();
  const color = game.turn;
  board[index] = color;
  const lines = winningLines(board, index, color);
  const won = lines.length > 0;
  const moves = [...game.moves, index];
  const draw = !won && moves.length >= CELL_COUNT;
  return {
    board,
    moves,
    turn: won || draw ? color : other(color),
    winner: won ? color : EMPTY,
    lines: won ? lines : [],
    draw,
  };
}

export function undoMove(game) {
  if (!game || !Array.isArray(game.moves) || game.moves.length === 0) return game;
  const moves = game.moves.slice(0, -1);
  const board = game.board.slice();
  const index = game.moves[game.moves.length - 1];
  const color = board[index];
  if (validIndex(index)) board[index] = EMPTY;
  return {
    board,
    moves,
    turn: color === BLACK || color === WHITE ? color : (moves.length % 2 === 0 ? BLACK : WHITE),
    winner: EMPTY,
    lines: [],
    draw: false,
  };
}
