import { EMPTY, SIZE, BLACK, WHITE } from './rules.mjs';
import { challengeMove, chooseMove } from './bot.mjs';

const CELL_COUNT = SIZE * SIZE;

function isLegal(index, board) {
  return Number.isInteger(index) && index >= 0 && index < CELL_COUNT && board[index] === EMPTY;
}

self.addEventListener('message', (event) => {
  const { id, board, color, fallback } = event.data ?? {};
  let index = -1;
  if (Array.isArray(board) && board.length === CELL_COUNT && (color === BLACK || color === WHITE)) {
    try {
      index = challengeMove(board, color, { budgetMs: 250, fallback });
    } catch {
      index = isLegal(fallback, board) ? fallback : chooseMove(board, color, 'standard');
    }
    if (!isLegal(index, board)) index = isLegal(fallback, board) ? fallback : chooseMove(board, color, 'standard');
  }
  self.postMessage({ id, index });
});
