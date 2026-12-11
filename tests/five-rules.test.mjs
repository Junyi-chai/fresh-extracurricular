import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE, EMPTY, BLACK, WHITE, other, emptyBoard, coord, indexOfCoord,
  winningLines, winningMoves, createGame, playMove, undoMove,
} from '../five-in-a-row/rules.mjs';
import { chooseMove, challengeMove } from '../five-in-a-row/bot.mjs';

const at = (x, y) => y * SIZE + x;

test('coordinates use A1 through K11 and reject invalid values', () => {
  assert.equal(coord(0), 'A1');
  assert.equal(coord(at(5, 5)), 'F6');
  assert.equal(coord(120), 'K11');
  assert.equal(coord(-1), '');
  assert.equal(indexOfCoord('F6'), at(5, 5));
  assert.equal(indexOfCoord('k11'), 120);
  assert.equal(indexOfCoord('L1'), -1);
  assert.equal(indexOfCoord('A12'), -1);
  assert.equal(indexOfCoord(''), -1);
  assert.equal(other(BLACK), WHITE);
  assert.equal(other(WHITE), BLACK);
  assert.deepEqual(emptyBoard(), Array(121).fill(EMPTY));
});

test('winning lines include horizontal, vertical, and both diagonal axes', () => {
  const cases = [
    { start: [2, 5], step: [1, 0] },
    { start: [5, 2], step: [0, 1] },
    { start: [2, 2], step: [1, 1] },
    { start: [2, 7], step: [1, -1] },
  ];
  for (const { start, step } of cases) {
    const board = emptyBoard();
    const cells = Array.from({ length: 5 }, (_, offset) => at(start[0] + step[0] * offset, start[1] + step[1] * offset));
    for (const index of cells.slice(0, 4)) board[index] = BLACK;
    const lines = winningLines(board, cells[4], BLACK);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].length, 5);
    assert.deepEqual(new Set(lines[0]), new Set(cells));
    assert.ok(winningMoves(board, BLACK).includes(cells[4]));
  }
});

test('a win returns the full overline and only the overline through the move', () => {
  const board = emptyBoard();
  for (let x = 2; x <= 6; x += 1) board[at(x, 4)] = WHITE;
  const index = at(7, 4);
  const lines = winningLines(board, index, WHITE);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].length, 6);
  assert.deepEqual(lines[0], [at(2, 4), at(3, 4), at(4, 4), at(5, 4), at(6, 4), index]);
  assert.deepEqual(winningLines(board, at(0, 0), WHITE), []);
});

test('playMove is immutable, switches turns, and rejects invalid or terminal moves', () => {
  const initial = createGame();
  const first = playMove(initial, at(5, 5));
  assert.notEqual(first, initial);
  assert.equal(initial.board[at(5, 5)], EMPTY);
  assert.equal(first.board[at(5, 5)], BLACK);
  assert.deepEqual(first.moves, [at(5, 5)]);
  assert.equal(first.turn, WHITE);
  assert.equal(first.winner, EMPTY);
  assert.equal(playMove(first, at(5, 5)), null);
  assert.equal(playMove(first, -1), null);
  assert.equal(playMove(first, 121), null);

  const board = emptyBoard();
  for (let x = 1; x <= 4; x += 1) board[at(x, 2)] = BLACK;
  const beforeWin = { board, moves: [1, 2, 3, 4], turn: BLACK, winner: EMPTY, lines: [], draw: false };
  const won = playMove(beforeWin, at(5, 2));
  assert.equal(won.winner, BLACK);
  assert.equal(won.turn, BLACK);
  assert.equal(won.lines[0].length, 5);
  assert.equal(playMove(won, at(0, 0)), null);
});

test('the final legal move creates a draw when it completes a no-five board', () => {
  const blackCells = [];
  const whiteCells = [];
  for (let index = 0; index < SIZE * SIZE; index += 1) {
    const x = index % SIZE;
    const y = Math.floor(index / SIZE);
    ((x + 2 * y) % 4 < 2 ? blackCells : whiteCells).push(index);
  }
  assert.equal(blackCells.length, 61);
  assert.equal(whiteCells.length, 60);
  let almostFull = createGame();
  for (let pair = 0; pair < whiteCells.length; pair += 1) {
    almostFull = playMove(almostFull, blackCells[pair]);
    almostFull = playMove(almostFull, whiteCells[pair]);
    assert.equal(almostFull.winner, EMPTY);
  }
  const finalBlackCell = playMove(almostFull, blackCells[blackCells.length - 1]);
  const drawn = finalBlackCell;
  assert.equal(drawn.draw, true);
  assert.equal(drawn.winner, EMPTY);
  assert.equal(drawn.turn, BLACK);
  assert.equal(playMove(drawn, blackCells[0]), null);
});

test('undo removes the last move and leaves an empty game by reference', () => {
  const empty = createGame();
  assert.equal(undoMove(empty), empty);
  const afterOne = playMove(empty, at(3, 3));
  const restored = undoMove(afterOne);
  assert.deepEqual(restored.board, emptyBoard());
  assert.deepEqual(restored.moves, []);
  assert.equal(restored.turn, BLACK);
  assert.equal(restored.winner, EMPTY);

  let game = createGame();
  for (let x = 0; x < 4; x += 1) {
    game = playMove(game, at(x, 0));
    game = playMove(game, at(x, 2));
  }
  game = playMove(game, at(4, 0));
  assert.equal(game.winner, BLACK);
  const undone = undoMove(game);
  assert.equal(undone.winner, EMPTY);
  assert.equal(undone.turn, BLACK);
  assert.equal(undone.board[at(4, 0)], EMPTY);
});

test('bots take immediate wins, standard blocks, and every returned move is legal', () => {
  const winningBoard = emptyBoard();
  for (let x = 2; x <= 5; x += 1) winningBoard[at(x, 5)] = BLACK;
  assert.ok(winningMoves(winningBoard, BLACK).includes(chooseMove(winningBoard, BLACK, 'beginner', () => 0)));
  assert.ok(winningMoves(winningBoard, BLACK).includes(challengeMove(winningBoard, BLACK)));

  const soleThreat = emptyBoard();
  for (let x = 0; x <= 3; x += 1) soleThreat[at(x, 5)] = WHITE;
  assert.deepEqual(winningMoves(soleThreat, WHITE), [at(4, 5)]);
  assert.equal(chooseMove(soleThreat, BLACK, 'standard'), at(4, 5));

  const threatenedBoard = emptyBoard();
  for (let x = 2; x <= 5; x += 1) threatenedBoard[at(x, 5)] = WHITE;
  const block = chooseMove(threatenedBoard, BLACK, 'standard');
  assert.ok([at(1, 5), at(6, 5)].includes(block));
  const afterOneBlock = threatenedBoard.slice();
  afterOneBlock[block] = BLACK;
  assert.ok(winningMoves(afterOneBlock, WHITE).length > 0);
  const challenged = challengeMove(threatenedBoard, BLACK, { fallback: at(0, 0) });
  assert.ok([at(1, 5), at(6, 5)].includes(challenged));

  const ordinaryBoard = emptyBoard();
  ordinaryBoard[at(5, 5)] = BLACK;
  const beginnerMove = chooseMove(ordinaryBoard, WHITE, 'beginner', () => 0.9);
  const standardMove = chooseMove(ordinaryBoard, WHITE, 'standard');
  const beforeSearch = ordinaryBoard.slice();
  const challenge = challengeMove(ordinaryBoard, WHITE, { budgetMs: 250, fallback: at(6, 5) });
  const expiredFallback = challengeMove(ordinaryBoard, WHITE, { budgetMs: 0, fallback: at(6, 5) });
  for (const move of [beginnerMove, standardMove, challenge]) {
    assert.ok(Number.isInteger(move) && move >= 0 && move < SIZE * SIZE);
    assert.equal(ordinaryBoard[move], EMPTY);
  }
  assert.equal(expiredFallback, at(6, 5));
  assert.deepEqual(ordinaryBoard, beforeSearch);
});

test('an interrupted deeper challenge search restores the board and returns a legal move', () => {
  const board = emptyBoard();
  board[at(5, 5)] = BLACK;
  const original = board.slice();
  const actualPerformance = globalThis.performance;
  let ticks = 0;
  globalThis.performance = { now: () => ++ticks };
  let move;
  try {
    // This deterministic clock expires during the second iterative depth.
    move = challengeMove(board, WHITE, { budgetMs: 60, fallback: at(7, 5) });
  } finally {
    globalThis.performance = actualPerformance;
  }
  assert.ok(ticks > 60, 'the fake clock should force the bounded search to stop');
  assert.ok(Number.isInteger(move) && move >= 0 && move < SIZE * SIZE);
  assert.equal(board[move], EMPTY);
  assert.deepEqual(board, original);
});

test('beginner can overlook an immediate block when randomness selects a miss', () => {
  const board = emptyBoard();
  for (let x = 2; x <= 5; x += 1) board[at(x, 5)] = WHITE;
  const result = chooseMove(board, BLACK, 'beginner', () => 0);
  assert.ok(![at(1, 5), at(6, 5)].includes(result));
  assert.equal(board[result], EMPTY);
});
