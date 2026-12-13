import { SIZE, EMPTY, BLACK, WHITE, indexOfCoord, winningLines, winningMoves } from './rules.mjs';

const boardWith = (black = [], white = []) => {
  const board = Array(SIZE * SIZE).fill(EMPTY);
  for (const [color, spots] of [[BLACK, black], [WHITE, white]]) {
    for (const spot of spots) {
      const index = indexOfCoord(spot);
      if (!Number.isInteger(index) || index < 0 || index >= board.length || board[index] !== EMPTY) {
        throw new Error(`Invalid or repeated puzzle coordinate: ${spot}`);
      }
      board[index] = color;
    }
  }
  return board;
};

const makePuzzle = (id, kind, title, black, white, answer, prompt, hint, explanation) => ({
  id, kind, title, board: boardWith(black, white), turn: BLACK,
  answer: indexOfCoord(answer), answerCoord: answer,
  prompt, hint, explanation,
});

const puzzleLevels = [
  makePuzzle('finish-the-row', 'win', 'One more stone',
    ['D6', 'E6', 'F6', 'G6'], ['C6', 'A1', 'K1', 'A11'], 'H6',
    'Black to move. Complete the line before White can regroup.',
    'Read across row 6 from the center toward the right edge.',
    'H6 completes five Black stones in a row. White’s stone on C6 closes the other end, so the winning point is H6.'),
  makePuzzle('climb-the-file', 'win', 'Down the file',
    ['C3', 'C4', 'C5', 'C6'], ['C2', 'A1', 'K1', 'A11'], 'C7',
    'Black to move. Find the move that ends the game now.',
    'The four-stone run is vertical; C2 is already occupied.',
    'C7 extends the vertical run downward from C3 through C6 to five. White blocks the upper end at C2.'),
  makePuzzle('close-the-gate', 'block', 'Close the gate',
    ['C6', 'A1', 'K1', 'A11'], ['D6', 'E6', 'F6', 'G6'], 'H6',
    'White threatens five in a row. Stop the win with one move.',
    'White already has four across row 6. Which end is still open?',
    'Black must take H6. Black’s C6 stone blocks the opposite end, and H6 is the only square that prevents an immediate win.'),
  makePuzzle('hold-the-file', 'block', 'Hold the file',
    ['E3', 'A1', 'K1', 'A11'], ['E4', 'E5', 'E6', 'E7'], 'E8',
    'White has four connected stones. Find the only safe reply.',
    'Trace the vertical line and check which end is still empty.',
    'E8 blocks White from completing five vertically. The other end is sealed by Black at E3.'),
  makePuzzle('crossroads', 'fork', 'Two roads at once',
    ['C5', 'D5', 'F5', 'E3', 'E4', 'E6'], ['B5', 'E2', 'A1', 'K1', 'A11', 'K11'], 'E5',
    'Create two winning threats in one move. White can answer only one.',
    'Look for a single intersection that extends both the row and the column.',
    'E5 creates a four-stone row with a winning point at G5, and a four-stone column with a winning point at E7. White can block one threat, but the other remains.'),
  makePuzzle('four-corners', 'fork', 'Four open doors',
    ['C5', 'D5', 'F5', 'D4', 'F6', 'G7'], ['A1', 'K1', 'A11', 'K11', 'A6', 'K6'], 'E5',
    'Build a fork. Find the move that leaves White with several threats to meet.',
    'E5 connects a row and a diagonal. Count the open ends after both lines reach four.',
    'E5 makes four across C5–F5 and four on the D4–G7 diagonal. Both ends of both lines remain open, so Black threatens four different winning points at once.'),
];

const levelAwards = [
  { tier: 'Beginner', reward: 5 },
  { tier: 'Beginner', reward: 10 },
  { tier: 'Intermediate', reward: 15 },
  { tier: 'Intermediate', reward: 20 },
  { tier: 'Advanced', reward: 30 },
  { tier: 'Advanced', reward: 40 },
];

export const puzzles = puzzleLevels.map((puzzle, index) => ({
  ...puzzle,
  level: index + 1,
  tier: levelAwards[index].tier,
  reward: levelAwards[index].reward,
}));

export function puzzleBoard(puzzle) {
  return {
    board: puzzle.board.slice(),
    moves: [],
    turn: puzzle.turn,
    winner: EMPTY,
    lines: [],
    draw: false,
  };
}

export function validatePuzzles(items = puzzles) {
  const errors = [];
  const ids = new Set();
  const kinds = { win: 0, block: 0, fork: 0 };
  for (const p of items) {
    if (ids.has(p.id)) errors.push(`${p.id}: duplicate id`);
    ids.add(p.id);
    if (!(p.kind in kinds)) { errors.push(`${p.id}: unknown kind ${p.kind}`); continue; }
    kinds[p.kind]++;
    if (!Array.isArray(p.board) || p.board.length !== SIZE * SIZE || !p.board.every(v => [EMPTY, BLACK, WHITE].includes(v))) {
      errors.push(`${p.id}: invalid board`); continue;
    }
    if (p.turn !== BLACK || !Number.isInteger(p.answer) || p.answer < 0 || p.answer >= p.board.length || p.board[p.answer] !== EMPTY) {
      errors.push(`${p.id}: answer must be empty and Black must move`); continue;
    }
    const blackCount = p.board.filter(stone => stone === BLACK).length;
    const whiteCount = p.board.filter(stone => stone === WHITE).length;
    if (blackCount !== whiteCount) errors.push(`${p.id}: Black-to-move position must have equal stone counts`);
    for (let i = 0; i < p.board.length; i++) {
      if (p.board[i] !== EMPTY && winningLines(p.board, i, p.board[i]).length) {
        errors.push(`${p.id}: a player already has five before the puzzle move`); break;
      }
    }
    const candidateAnswers = [];
    if (p.kind === 'win') {
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i] !== EMPTY) continue;
        const played = p.board.slice(); played[i] = BLACK;
        if (winningLines(played, i, BLACK).length) candidateAnswers.push(i);
      }
    }
    if (p.kind === 'block') {
      const threats = winningMoves(p.board, WHITE);
      if (threats.length === 0) errors.push(`${p.id}: White has no immediate threat to block`);
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i] !== EMPTY) continue;
        const stopped = p.board.slice(); stopped[i] = BLACK;
        if (winningMoves(stopped, WHITE).length === 0) candidateAnswers.push(i);
      }
    }
    if (p.kind === 'fork') {
      for (let i = 0; i < p.board.length; i++) {
        if (p.board[i] !== EMPTY) continue;
        const forked = p.board.slice(); forked[i] = BLACK;
        if (winningMoves(forked, WHITE).length === 0 && winningMoves(forked, BLACK).length >= 2) candidateAnswers.push(i);
      }
      const forked = p.board.slice(); forked[p.answer] = BLACK;
      if (winningMoves(forked, WHITE).length) errors.push(`${p.id}: White has an immediate win after the fork`);
      // Check that every legal White reply leaves at least one Black winning point.
      for (let i = 0; i < forked.length; i++) {
        if (forked[i] !== EMPTY) continue;
        const reply = forked.slice(); reply[i] = WHITE;
        if (winningLines(reply, i, WHITE).length) errors.push(`${p.id}: White has an immediate win at reply ${i}`);
        else if (winningMoves(reply, BLACK).length === 0) errors.push(`${p.id}: White can neutralize the fork at index ${i}`);
      }
    }
    if (candidateAnswers.length !== 1 || candidateAnswers[0] !== p.answer) {
      errors.push(`${p.id}: expected the marked move to be the only valid answer`);
    }
  }
  for (const kind of Object.keys(kinds)) if (kinds[kind] !== 2) errors.push(`${kind}: expected 2 puzzles, found ${kinds[kind]}`);
  return errors;
}
