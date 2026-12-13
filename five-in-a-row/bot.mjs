import { SIZE, EMPTY, BLACK, WHITE, other, winningMoves, winsAt } from './rules.mjs';

const CELL_COUNT = SIZE * SIZE;
const CENTER = (SIZE >> 1) * SIZE + (SIZE >> 1);
const DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const WINDOW_VALUE = [0, 2, 24, 260, 18_000, 1_000_000];
const MAX_CHALLENGE_MOVES = 12;

const WINDOWS = [];
const WINDOWS_BY_CELL = Array.from({ length: CELL_COUNT }, () => []);
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    for (const [dx, dy] of DIRECTIONS) {
      const endX = x + dx * 4;
      const endY = y + dy * 4;
      if (endX < 0 || endX >= SIZE || endY < 0 || endY >= SIZE) continue;
      const window = [];
      for (let offset = 0; offset < 5; offset += 1) window.push((y + dy * offset) * SIZE + x + dx * offset);
      const windowId = WINDOWS.length;
      WINDOWS.push(window);
      for (const index of window) WINDOWS_BY_CELL[index].push(windowId);
    }
  }
}

function validBoard(board) {
  return Array.isArray(board) && board.length === CELL_COUNT;
}

function validColor(color) {
  return color === BLACK || color === WHITE;
}

function legal(index, board) {
  return Number.isInteger(index) && index >= 0 && index < CELL_COUNT && board[index] === EMPTY;
}

function scoreWindow(board, window, color) {
  let own = 0;
  let enemy = 0;
  for (const index of window) {
    if (board[index] === color) own += 1;
    else if (board[index] === other(color)) enemy += 1;
  }
  if (own && enemy) return 0;
  return own ? WINDOW_VALUE[own] : enemy ? -WINDOW_VALUE[enemy] : 0;
}

function evaluate(board, perspective) {
  let score = 0;
  for (const window of WINDOWS) score += scoreWindow(board, window, perspective);
  return score;
}

function moveScore(board, index, color) {
  let score = 0;
  for (const windowId of WINDOWS_BY_CELL[index]) {
    const window = WINDOWS[windowId];
    let own = 0;
    let enemy = 0;
    for (const cell of window) {
      if (board[cell] === color) own += 1;
      else if (board[cell] === other(color)) enemy += 1;
    }
    if (!enemy) score += WINDOW_VALUE[own + 1] - WINDOW_VALUE[own];
    if (!own && enemy) score += WINDOW_VALUE[enemy];
  }
  const x = index % SIZE;
  const y = Math.floor(index / SIZE);
  const centerDistance = Math.abs(x - (SIZE >> 1)) + Math.abs(y - (SIZE >> 1));
  return score - centerDistance * 0.01;
}

function scoreMoves(board, moves, color) {
  return moves.map((index) => ({ index, score: moveScore(board, index, color) }))
    .sort((a, b) => b.score - a.score)
    .map(({ index }) => index);
}

function localMoves(board) {
  const hasStone = board.some((value) => value === BLACK || value === WHITE);
  if (!hasStone) return [CENTER];
  const seen = new Uint8Array(CELL_COUNT);
  const moves = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    if (board[index] !== BLACK && board[index] !== WHITE) continue;
    const x = index % SIZE;
    const y = Math.floor(index / SIZE);
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue;
        const candidate = ny * SIZE + nx;
        if (board[candidate] === EMPTY && !seen[candidate]) {
          seen[candidate] = 1;
          moves.push(candidate);
        }
      }
    }
  }
  return moves;
}

function simplestFallback(board) {
  if (!validBoard(board)) return -1;
  if (legal(CENTER, board)) return CENTER;
  for (let index = 0; index < CELL_COUNT; index += 1) if (legal(index, board)) return index;
  return -1;
}

/**
 * Beginner always takes an immediate win and usually blocks one. Standard
 * always takes a win or the best immediate block, then prefers strong lines.
 */
export function chooseMove(board, color, difficulty = 'standard', random = Math.random) {
  if (!validBoard(board) || !validColor(color)) return -1;
  const legalMoves = localMoves(board);
  if (legalMoves.length === 0) return -1;

  const wins = winningMoves(board, color);
  if (wins.length) return wins[0];

  const blocks = winningMoves(board, other(color));
  const isBeginner = String(difficulty).toLowerCase() === 'beginner';
  const missesBlock = blocks.length > 0 && isBeginner && random() < 0.38;
  if (blocks.length && !missesBlock) {
    return scoreMoves(board, blocks, color)[0];
  }

  const candidates = missesBlock ? legalMoves.filter((index) => !blocks.includes(index)) : legalMoves;
  const moves = scoreMoves(board, candidates, color);
  if (!moves.length) return simplestFallback(board);
  if (isBeginner && moves.length > 1) {
    // Beginners still make plausible moves, but can overlook a distant tactical idea.
    if (random() < 0.22) return moves[Math.floor(random() * Math.min(5, moves.length))];
  }
  return moves[0];
}

function now() {
  return globalThis.performance?.now?.() ?? Date.now();
}

/**
 * Bounded iterative minimax with full-board tactical checks and a local-window
 * heuristic. The search completes as many of depths 1–3 as fit in the budget.
 */
export function challengeMove(board, color, { budgetMs = 250, fallback } = {}) {
  if (!validBoard(board) || !validColor(color)) return -1;
  const emergency = legal(fallback, board) ? fallback : simplestFallback(board);
  if (emergency < 0) return -1;

  const duration = Number.isFinite(budgetMs) ? Math.max(0, Math.min(250, budgetMs)) : 250;
  const deadline = now() + duration;

  const wins = winningMoves(board, color);
  if (wins.length) return wins[0];
  const rootBlocks = winningMoves(board, other(color));
  if (now() >= deadline) return emergency;
  const rootMoves = scoreMoves(board, rootBlocks.length ? rootBlocks : localMoves(board), color);
  if (rootMoves.length === 0) return -1;

  let bestMove = emergency;
  let bestCompletedScore = -Infinity;
  let expired = false;
  const checkBudget = () => {
    if (now() >= deadline) {
      expired = true;
      throw new Error('search budget exhausted');
    }
  };

  const search = (side, depth, ply, alpha, beta) => {
    checkBudget();
    const winsNow = winningMoves(board, side);
    if (winsNow.length) return side === color ? 1_000_000 - ply : -1_000_000 + ply;
    const opponentWins = winningMoves(board, other(side));
    if (depth === 0) {
      if (opponentWins.length) return side === color ? -920_000 - opponentWins.length : 920_000 + opponentWins.length;
      return evaluate(board, color);
    }

    let moves;
    if (opponentWins.length) {
      // A side must answer every immediate threat before considering quieter moves.
      moves = opponentWins;
    } else {
      moves = scoreMoves(board, localMoves(board), side);
      if (moves.length > MAX_CHALLENGE_MOVES) moves.length = MAX_CHALLENGE_MOVES;
    }
    if (!moves.length) return 0;

    const maximizing = side === color;
    let best = maximizing ? -Infinity : Infinity;
    for (const move of moves) {
      checkBudget();
      board[move] = side;
      let score;
      try {
        score = winsAt(board, move, side)
          ? (side === color ? 1_000_000 - (ply + 1) : -1_000_000 + (ply + 1))
          : search(other(side), depth - 1, ply + 1, alpha, beta);
      } finally {
        board[move] = EMPTY;
      }
      if (maximizing) {
        if (score > best) best = score;
        if (best > alpha) alpha = best;
      } else {
        if (score < best) best = score;
        if (best < beta) beta = best;
      }
      if (beta <= alpha) break;
    }
    return best;
  };

  for (let depth = 1; depth <= 3; depth += 1) {
    if (now() >= deadline) break;
    let iterationBestMove = bestMove;
    let iterationBestScore = -Infinity;
    try {
      for (const move of rootMoves) {
        checkBudget();
        board[move] = color;
        let score;
        try {
          score = winsAt(board, move, color)
            ? 1_000_000 - 1
            : search(other(color), depth - 1, 1, -Infinity, Infinity);
        } finally {
          board[move] = EMPTY;
        }
        if (score > iterationBestScore) {
          iterationBestScore = score;
          iterationBestMove = move;
        }
      }
    } catch (error) {
      // Deadline checks use an exception so partially searched depths are discarded.
      if (!expired) throw error;
      break;
    }
    bestMove = iterationBestMove;
    bestCompletedScore = iterationBestScore;
    if (bestCompletedScore >= 1_000_000) break;
  }

  // No mutation escapes the search, and the emergency move was checked before search.
  return legal(bestMove, board) ? bestMove : emergency;
}
