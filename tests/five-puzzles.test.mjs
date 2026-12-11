import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, WHITE, indexOfCoord, playMove, winningMoves } from '../five-in-a-row/rules.mjs';
import { puzzles, puzzleBoard, validatePuzzles } from '../five-in-a-row/puzzles.mjs';

test('the six supplied puzzle answers are unique and legal', () => {
  assert.deepEqual(validatePuzzles(), []);
  assert.equal(puzzles.length, 6);
  assert.deepEqual(puzzles.map(p => p.kind).sort(), ['block', 'block', 'fork', 'fork', 'win', 'win']);
  for (const puzzle of puzzles) {
    assert.equal(puzzle.board[puzzle.answer], 0, puzzle.id);
    assert.equal(puzzle.answer, indexOfCoord(puzzle.answerCoord), puzzle.id);
    assert.ok(playMove(puzzleBoard(puzzle), puzzle.answer), puzzle.id);
  }
});

test('winning positions end the game at their marked move', () => {
  for (const puzzle of puzzles.filter(p => p.kind === 'win')) {
    const result = playMove(puzzleBoard(puzzle), puzzle.answer);
    assert.equal(result.winner, BLACK, puzzle.id);
    assert.ok(result.lines.length > 0, puzzle.id);
  }
});

test('block positions leave White without an immediate win', () => {
  for (const puzzle of puzzles.filter(p => p.kind === 'block')) {
    assert.ok(winningMoves(puzzle.board, WHITE).includes(puzzle.answer), puzzle.id);
    const result = playMove(puzzleBoard(puzzle), puzzle.answer);
    assert.deepEqual(winningMoves(result.board, WHITE), [], puzzle.id);
  }
});

test('fork positions leave at least one Black winning point after every White reply', () => {
  for (const puzzle of puzzles.filter(p => p.kind === 'fork')) {
    const result = playMove(puzzleBoard(puzzle), puzzle.answer);
    const threats = winningMoves(result.board, BLACK);
    assert.ok(threats.length >= 2, puzzle.id);
    assert.deepEqual(winningMoves(result.board, WHITE), [], puzzle.id);
    for (let reply = 0; reply < result.board.length; reply++) {
      if (result.board[reply] !== 0) continue;
      const afterReply = result.board.slice();
      afterReply[reply] = WHITE;
      assert.ok(winningMoves(afterReply, BLACK).length > 0, `${puzzle.id}: White reply at ${reply}`);
    }
  }
});
