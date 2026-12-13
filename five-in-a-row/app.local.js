/* Generated from app.mjs for file previews. See README.md. */
(() => {
  // five-in-a-row/rules.mjs
  var SIZE = 11;
  var EMPTY = 0;
  var BLACK = 1;
  var WHITE = 2;
  var CELL_COUNT = SIZE * SIZE;
  var AXES = [[1, 0], [0, 1], [1, 1], [1, -1]];
  function other(color) {
    return color === BLACK ? WHITE : BLACK;
  }
  function emptyBoard() {
    return Array(CELL_COUNT).fill(EMPTY);
  }
  function indexOfCoord(value) {
    if (typeof value !== "string") return -1;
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
  function winsAt(board, index, color) {
    return AXES.some(([dx, dy]) => countAxis(board, index, color, dx, dy) >= 5);
  }
  function winningLines(board, index, color = board?.[index]) {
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
  function winningMoves(board, color) {
    if (!Array.isArray(board) || board.length !== CELL_COUNT || color !== BLACK && color !== WHITE) return [];
    const wins = [];
    for (let index = 0; index < CELL_COUNT; index += 1) {
      if (board[index] === EMPTY && winsAt(board, index, color)) wins.push(index);
    }
    return wins;
  }
  function createGame() {
    return { board: emptyBoard(), moves: [], turn: BLACK, winner: EMPTY, lines: [], draw: false };
  }
  function playMove(game, index) {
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
      draw
    };
  }
  function undoMove(game) {
    if (!game || !Array.isArray(game.moves) || game.moves.length === 0) return game;
    const moves = game.moves.slice(0, -1);
    const board = game.board.slice();
    const index = game.moves[game.moves.length - 1];
    const color = board[index];
    if (validIndex(index)) board[index] = EMPTY;
    return {
      board,
      moves,
      turn: color === BLACK || color === WHITE ? color : moves.length % 2 === 0 ? BLACK : WHITE,
      winner: EMPTY,
      lines: [],
      draw: false
    };
  }

  // five-in-a-row/bot.mjs
  var CELL_COUNT2 = SIZE * SIZE;
  var CENTER = (SIZE >> 1) * SIZE + (SIZE >> 1);
  var DIRECTIONS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  var WINDOW_VALUE = [0, 2, 24, 260, 18e3, 1e6];
  var WINDOWS = [];
  var WINDOWS_BY_CELL = Array.from({ length: CELL_COUNT2 }, () => []);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      for (const [dx, dy] of DIRECTIONS) {
        const endX = x + dx * 4;
        const endY = y + dy * 4;
        if (endX < 0 || endX >= SIZE || endY < 0 || endY >= SIZE) continue;
        const window2 = [];
        for (let offset = 0; offset < 5; offset += 1) window2.push((y + dy * offset) * SIZE + x + dx * offset);
        const windowId = WINDOWS.length;
        WINDOWS.push(window2);
        for (const index of window2) WINDOWS_BY_CELL[index].push(windowId);
      }
    }
  }
  function validBoard(board) {
    return Array.isArray(board) && board.length === CELL_COUNT2;
  }
  function validColor(color) {
    return color === BLACK || color === WHITE;
  }
  function legal(index, board) {
    return Number.isInteger(index) && index >= 0 && index < CELL_COUNT2 && board[index] === EMPTY;
  }
  function moveScore(board, index, color) {
    let score = 0;
    for (const windowId of WINDOWS_BY_CELL[index]) {
      const window2 = WINDOWS[windowId];
      let own = 0;
      let enemy = 0;
      for (const cell of window2) {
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
    return moves.map((index) => ({ index, score: moveScore(board, index, color) })).sort((a, b) => b.score - a.score).map(({ index }) => index);
  }
  function localMoves(board) {
    const hasStone = board.some((value) => value === BLACK || value === WHITE);
    if (!hasStone) return [CENTER];
    const seen = new Uint8Array(CELL_COUNT2);
    const moves = [];
    for (let index = 0; index < CELL_COUNT2; index += 1) {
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
    for (let index = 0; index < CELL_COUNT2; index += 1) if (legal(index, board)) return index;
    return -1;
  }
  function chooseMove(board, color, difficulty = "standard", random = Math.random) {
    if (!validBoard(board) || !validColor(color)) return -1;
    const legalMoves = localMoves(board);
    if (legalMoves.length === 0) return -1;
    const wins = winningMoves(board, color);
    if (wins.length) return wins[0];
    const blocks = winningMoves(board, other(color));
    const isBeginner = String(difficulty).toLowerCase() === "beginner";
    const missesBlock = blocks.length > 0 && isBeginner && random() < 0.38;
    if (blocks.length && !missesBlock) {
      return scoreMoves(board, blocks, color)[0];
    }
    const candidates = missesBlock ? legalMoves.filter((index) => !blocks.includes(index)) : legalMoves;
    const moves = scoreMoves(board, candidates, color);
    if (!moves.length) return simplestFallback(board);
    if (isBeginner && moves.length > 1) {
      if (random() < 0.22) return moves[Math.floor(random() * Math.min(5, moves.length))];
    }
    return moves[0];
  }

  // five-in-a-row/puzzles.mjs
  var boardWith = (black = [], white = []) => {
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
  var makePuzzle = (id, kind, title, black, white, answer, prompt, hint, explanation) => ({
    id,
    kind,
    title,
    board: boardWith(black, white),
    turn: BLACK,
    answer: indexOfCoord(answer),
    answerCoord: answer,
    prompt,
    hint,
    explanation
  });
  var puzzleLevels = [
    makePuzzle(
      "finish-the-row",
      "win",
      "One more stone",
      ["D6", "E6", "F6", "G6"],
      ["C6", "A1", "K1", "A11"],
      "H6",
      "Black to move. Complete the line before White can regroup.",
      "Read across row 6 from the center toward the right edge.",
      "H6 completes five Black stones in a row. White\u2019s stone on C6 closes the other end, so the winning point is H6."
    ),
    makePuzzle(
      "climb-the-file",
      "win",
      "Down the file",
      ["C3", "C4", "C5", "C6"],
      ["C2", "A1", "K1", "A11"],
      "C7",
      "Black to move. Find the move that ends the game now.",
      "The four-stone run is vertical; C2 is already occupied.",
      "C7 extends the vertical run downward from C3 through C6 to five. White blocks the upper end at C2."
    ),
    makePuzzle(
      "close-the-gate",
      "block",
      "Close the gate",
      ["C6", "A1", "K1", "A11"],
      ["D6", "E6", "F6", "G6"],
      "H6",
      "White threatens five in a row. Stop the win with one move.",
      "White already has four across row 6. Which end is still open?",
      "Black must take H6. Black\u2019s C6 stone blocks the opposite end, and H6 is the only square that prevents an immediate win."
    ),
    makePuzzle(
      "hold-the-file",
      "block",
      "Hold the file",
      ["E3", "A1", "K1", "A11"],
      ["E4", "E5", "E6", "E7"],
      "E8",
      "White has four connected stones. Find the only safe reply.",
      "Trace the vertical line and check which end is still empty.",
      "E8 blocks White from completing five vertically. The other end is sealed by Black at E3."
    ),
    makePuzzle(
      "crossroads",
      "fork",
      "Two roads at once",
      ["C5", "D5", "F5", "E3", "E4", "E6"],
      ["B5", "E2", "A1", "K1", "A11", "K11"],
      "E5",
      "Create two winning threats in one move. White can answer only one.",
      "Look for a single intersection that extends both the row and the column.",
      "E5 creates a four-stone row with a winning point at G5, and a four-stone column with a winning point at E7. White can block one threat, but the other remains."
    ),
    makePuzzle(
      "four-corners",
      "fork",
      "Four open doors",
      ["C5", "D5", "F5", "D4", "F6", "G7"],
      ["A1", "K1", "A11", "K11", "A6", "K6"],
      "E5",
      "Build a fork. Find the move that leaves White with several threats to meet.",
      "E5 connects a row and a diagonal. Count the open ends after both lines reach four.",
      "E5 makes four across C5\u2013F5 and four on the D4\u2013G7 diagonal. Both ends of both lines remain open, so Black threatens four different winning points at once."
    )
  ];
  var levelAwards = [
    { tier: "Beginner", reward: 5 },
    { tier: "Beginner", reward: 10 },
    { tier: "Intermediate", reward: 15 },
    { tier: "Intermediate", reward: 20 },
    { tier: "Advanced", reward: 30 },
    { tier: "Advanced", reward: 40 }
  ];
  var puzzles = puzzleLevels.map((puzzle, index) => ({
    ...puzzle,
    level: index + 1,
    tier: levelAwards[index].tier,
    reward: levelAwards[index].reward
  }));
  function puzzleBoard(puzzle) {
    return {
      board: puzzle.board.slice(),
      moves: [],
      turn: puzzle.turn,
      winner: EMPTY,
      lines: [],
      draw: false
    };
  }

  // five-in-a-row/app.mjs
  var $ = (selector) => document.querySelector(selector);
  var boardElement = $("#board");
  var DIFFICULTY_KEY = "fresh-five:difficulty";
  var SOLVED_KEY = "fresh-five:solved";
  var NAVIGATION_KEY = "fresh-five:navigation-handoff";
  var HISTORY_STATE_KEY = "__freshFiveGameState";
  var MODES = ["computer", "friend", "puzzles"];
  if (boardElement) boot();
  function boot() {
    const el = {
      board: boardElement,
      marks: $("#board-marks"),
      columns: $("#columns"),
      rows: $("#rows"),
      status: $("#board-status"),
      context: $("#board-context"),
      heading: $("#mode-heading"),
      matchControls: $("#match-controls"),
      puzzleControls: $("#puzzle-controls"),
      newGame: $("#new-game"),
      undo: $("#undo"),
      difficultyControl: $("#difficulty-control"),
      difficulty: $("#difficulty"),
      puzzleSelect: $("#puzzle-select"),
      prompt: $("#puzzle-prompt"),
      feedback: $("#puzzle-feedback"),
      puzzleLevel: $("#puzzle-level"),
      claimPoints: $("#claim-points"),
      pointsTotal: $("#points-total"),
      hint: $("#hint"),
      nextPuzzle: $("#next-puzzle"),
      retryPuzzle: $("#retry-puzzle")
    };
    const modeLinks = [...document.querySelectorAll("a[data-mode-link]")];
    if (el.feedback) {
      el.feedback.setAttribute("role", "note");
      el.feedback.removeAttribute("aria-live");
    }
    const configuredMode = document.body.dataset.mode;
    const mode = MODES.includes(configuredMode) ? configuredMode : "computer";
    const games = /* @__PURE__ */ new Map([["computer", createGame()], ["friend", createGame()]]);
    const restored = restoreNavigationState(mode);
    if (restored) {
      games.set("computer", restored.computer);
      games.set("friend", restored.friend);
    }
    const store = safeStorage();
    const savedDifficulty = store.get(DIFFICULTY_KEY);
    let difficulty = ["beginner", "standard", "challenge"].includes(savedDifficulty) ? savedDifficulty : "standard";
    if (el.difficulty) el.difficulty.value = difficulty;
    let solved = loadSolved(store);
    const humanColor = BLACK;
    let friendBlackPlayer = restored?.friendBlackPlayer ?? 1;
    let focusIndex = restored?.focusIndex ?? indexOfCoord("F6");
    let puzzleIndex = firstUnsolvedPuzzleIndex(solved);
    let puzzleGame = puzzleBoard(puzzles[puzzleIndex]);
    let puzzleSolved = false;
    let hinted = false;
    let wrongAttempts = 0;
    let requestSequence = 0;
    let pending = null;
    let pendingNavigation = null;
    const cells = /* @__PURE__ */ new Map();
    const activeStoneAnimations = /* @__PURE__ */ new Set();
    let motionPreference = null;
    try {
      motionPreference = window.matchMedia?.("(prefers-reduced-motion: reduce)") || null;
    } catch {
    }
    let reducedMotion = Boolean(motionPreference?.matches);
    const onMotionPreferenceChange = (event) => {
      reducedMotion = Boolean(event.matches);
      if (reducedMotion) cancelStoneLandings();
    };
    if (motionPreference?.addEventListener) motionPreference.addEventListener("change", onMotionPreferenceChange);
    else motionPreference?.addListener?.(onMotionPreferenceChange);
    buildBoard();
    populatePuzzleSelect();
    syncDifficulty();
    render();
    if (mode === "puzzles") announcePuzzleIntro();
    else if (restored) announceCurrentState();
    else if (mode === "friend") announceCurrentState();
    else announce("Your turn. You play Black.");
    for (const link of modeLinks) link.addEventListener("click", (event) => {
      if (!isPlainNavigationClick(event, link)) return;
      const next = link.dataset.modeLink;
      if (!MODES.includes(next)) return;
      if (next === mode) {
        if (link.getAttribute("aria-current") === "page") event.preventDefault();
        return;
      }
      const sourceHref = normalizeSameOriginHref(window.location.href);
      const destinationHref = normalizeSameOriginHref(link.href);
      if (!sourceHref || !destinationHref || sourceHref === destinationHref) return;
      pendingNavigation = {
        sourceHref,
        destinationHref,
        sourceMode: mode,
        targetMode: next,
        snapshot: captureNavigationState(mode, games, friendBlackPlayer, focusIndex)
      };
    });
    el.newGame?.addEventListener("click", () => {
      cancelComputer();
      cancelStoneLandings();
      const previous = games.get(mode);
      if (mode === "friend" && (previous.winner !== EMPTY || previous.draw)) friendBlackPlayer = other(friendBlackPlayer);
      games.set(mode, createGame());
      const game = games.get(mode);
      announce(mode === "friend" ? `New game. Player ${playerForColor(game.turn)} (${colorName(game.turn)}) to move.` : "New game. You play Black.");
      render();
      focusCell(focusIndex);
      scheduleComputerIfNeeded();
    });
    el.undo?.addEventListener("click", () => {
      if (mode === "puzzles") {
        retryPuzzle();
        return;
      }
      cancelComputer();
      const game = games.get(mode);
      if (!game?.moves.length) {
        announce("There are no moves to undo.");
        return;
      }
      cancelStoneLandings();
      if (mode === "friend") {
        games.set(mode, undoMove(game));
      } else {
        let updated = game;
        let removedHumanMove = false;
        while (updated.moves.length && !removedHumanMove) {
          const lastIndex = updated.moves[updated.moves.length - 1];
          const removedColor = updated.board[lastIndex];
          updated = undoMove(updated);
          if (removedColor === humanColor) removedHumanMove = true;
        }
        games.set(mode, updated);
      }
      const restored2 = games.get(mode);
      focusIndex = restored2.moves.length ? restored2.moves[restored2.moves.length - 1] : indexOfCoord("F6");
      announceCurrentState("Move taken back. ");
      render();
      focusCell(focusIndex);
      scheduleComputerIfNeeded();
    });
    el.difficulty?.addEventListener("change", () => {
      const chosen = el.difficulty.value;
      if (!["beginner", "standard", "challenge"].includes(chosen)) return;
      cancelComputer();
      difficulty = chosen;
      store.set(DIFFICULTY_KEY, difficulty);
      announce(`Difficulty set to ${difficulty}.`);
      render();
      scheduleComputerIfNeeded();
    });
    el.puzzleSelect?.addEventListener("change", () => {
      const found = puzzles.findIndex((p) => p.id === el.puzzleSelect.value);
      if (found < 0) return;
      if (!isPuzzleUnlocked(found, solved)) {
        el.puzzleSelect.value = puzzles[puzzleIndex].id;
        announce(`Level ${found + 1} is locked. Solve earlier levels in order to unlock it.`);
        return;
      }
      puzzleIndex = found;
      resetPuzzle();
    });
    el.hint?.addEventListener("click", () => {
      hinted = true;
      if (el.feedback) el.feedback.textContent = puzzles[puzzleIndex].hint;
      render();
      announce(puzzles[puzzleIndex].hint);
    });
    el.nextPuzzle?.addEventListener("click", () => {
      if (!puzzleSolved) return;
      const progress = puzzleProgress(solved);
      if (progress.prefix >= puzzles.length) {
        announce("All six levels are complete. Choose any unlocked level to replay.");
        return;
      }
      puzzleIndex = firstUnsolvedPuzzleIndex(solved);
      resetPuzzle();
    });
    el.retryPuzzle?.addEventListener("click", retryPuzzle);
    window.addEventListener("pagehide", () => {
      if (pendingNavigation) writeNavigationHandoff(pendingNavigation);
      pendingNavigation = null;
      cancelStoneLandings();
      cancelComputer();
    });
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;
      clearNavigationHandoff();
      cancelComputer();
      scheduleComputerIfNeeded();
    });
    scheduleComputerIfNeeded();
    function buildBoard() {
      const letters = Array.from({ length: SIZE }, (_, i) => String.fromCharCode(65 + i));
      boardElement.closest(".board-coordinates")?.style.setProperty("--board-count", String(SIZE));
      const gridRows = [];
      for (let rank = 1; rank <= SIZE; rank++) {
        const row = document.createElement("div");
        row.setAttribute("role", "row");
        row.className = "board-row";
        for (const letter of letters) {
          const index = indexOfCoord(`${letter}${rank}`);
          const gridCell = document.createElement("div");
          gridCell.setAttribute("role", "gridcell");
          const button = document.createElement("button");
          button.type = "button";
          button.className = "intersection";
          button.dataset.index = String(index);
          button.dataset.stone = "empty";
          button.setAttribute("aria-label", `${letter}${rank}, empty`);
          button.tabIndex = index === focusIndex ? 0 : -1;
          const shadow = document.createElement("span");
          shadow.className = "stone-shadow";
          shadow.setAttribute("aria-hidden", "true");
          const face = document.createElement("span");
          face.className = "stone-face";
          face.setAttribute("aria-hidden", "true");
          button.append(shadow, face);
          button.addEventListener("click", () => {
            focusIndex = index;
            onIntersection(index);
          });
          button.addEventListener("keydown", (event) => onBoardKey(event, index));
          gridCell.append(button);
          row.append(gridCell);
          cells.set(index, button);
        }
        gridRows.push(row);
      }
      boardElement.replaceChildren(...gridRows);
      if (el.columns) el.columns.replaceChildren(...letters.map((letter) => label(letter)));
      if (el.rows) el.rows.replaceChildren(...Array.from({ length: SIZE }, (_, i) => label(String(i + 1))));
    }
    function label(text) {
      const node = document.createElement("span");
      node.className = "board-label";
      node.textContent = text;
      node.setAttribute("aria-hidden", "true");
      return node;
    }
    function onBoardKey(event, index) {
      const rc = positionOf(index);
      if (!rc) return;
      let { row, col } = rc;
      if (event.key === "ArrowLeft") col--;
      else if (event.key === "ArrowRight") col++;
      else if (event.key === "ArrowUp") row--;
      else if (event.key === "ArrowDown") row++;
      else return;
      event.preventDefault();
      if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return;
      focusIndex = indexOfCoord(`${String.fromCharCode(65 + col)}${row + 1}`);
      renderCellTabStops();
      focusCell(focusIndex);
      saveHistoryState(captureNavigationState(mode, games, friendBlackPlayer, focusIndex));
    }
    function positionOf(index) {
      if (!Number.isInteger(index) || index < 0 || index >= SIZE * SIZE) return null;
      return { row: Math.floor(index / SIZE), col: index % SIZE };
    }
    function onIntersection(index) {
      focusIndex = index;
      renderCellTabStops();
      if (mode === "puzzles") {
        onPuzzleMove(index);
        return;
      }
      const game = games.get(mode);
      if (!game || game.winner || game.draw || game.board[index] !== EMPTY) return;
      if (mode === "computer" && (pending || game.turn !== humanColor)) return;
      const moved = playMove(game, index);
      if (!moved) return;
      games.set(mode, moved);
      render();
      startStoneLanding(index);
      focusCell(index);
      if (moved.winner) announce(mode === "friend" ? `Player ${playerForColor(moved.winner)} (${colorName(moved.winner)}) wins.` : moved.winner === humanColor ? "You win." : "Computer wins.");
      else if (moved.draw) announce("The board is full. Draw.");
      else if (mode === "friend") announce(`Player ${playerForColor(moved.turn)} (${colorName(moved.turn)}) to move.`);
      else if (moved.turn !== humanColor) {
        scheduleComputerIfNeeded();
      } else announce("Your turn.");
    }
    function onPuzzleMove(index) {
      if (puzzleSolved) return;
      if (!isPuzzleUnlocked(puzzleIndex, solved)) {
        announce(`Level ${puzzleIndex + 1} is locked. Solve earlier levels in order to unlock it.`);
        return;
      }
      const puzzle = puzzles[puzzleIndex];
      if (puzzleGame.board[index] !== EMPTY) return;
      if (index !== puzzle.answer) {
        wrongAttempts += 1;
        if (el.feedback) el.feedback.textContent = "Not this one. The board stays as it is; try another point or ask for a hint.";
        announce(`That point is not the solution. The board did not change. Try ${wrongAttempts}.`);
        return;
      }
      const moved = playMove(puzzleGame, index);
      if (!moved) return;
      const latestSolved = loadSolved(store);
      const alreadySolved = solved.has(puzzle.id) || latestSolved.has(puzzle.id);
      for (const solvedId of latestSolved) solved.add(solvedId);
      puzzleGame = moved;
      puzzleSolved = true;
      hinted = false;
      wrongAttempts = 0;
      solved.add(puzzle.id);
      store.set(SOLVED_KEY, [...solved]);
      populatePuzzleSelect();
      const progress = puzzleProgress(solved);
      const allComplete = progress.prefix === puzzles.length;
      if (el.feedback) el.feedback.textContent = allComplete ? `All six levels complete. ${alreadySolved ? "This is a replay. " : ""}${puzzle.explanation}` : `${puzzle.explanation} ${alreadySolved ? `Level ${progress.prefix + 1} remains unlocked.` : `Level ${progress.prefix + 1} is now unlocked.`}`;
      if (el.nextPuzzle) el.nextPuzzle.hidden = allComplete;
      if (el.retryPuzzle) el.retryPuzzle.hidden = false;
      if (el.hint) el.hint.hidden = true;
      focusIndex = index;
      render();
      startStoneLanding(index);
      focusCell(index);
      announce(allComplete ? alreadySolved ? `All six levels complete. Level ${puzzle.level} replayed.` : `All six levels complete. Level ${puzzle.level} solved. Collect available GIS Points on Fresh.` : alreadySolved ? `Level ${puzzle.level} replayed. Level ${progress.prefix + 1} of ${puzzles.length} remains unlocked.` : `Level ${puzzle.level} complete. You can collect ${puzzle.reward} GIS Points on Fresh. Level ${progress.prefix + 1} of ${puzzles.length} is now unlocked.`);
    }
    function resetPuzzle() {
      cancelStoneLandings();
      puzzleGame = puzzleBoard(puzzles[puzzleIndex]);
      puzzleSolved = false;
      hinted = false;
      wrongAttempts = 0;
      focusIndex = indexOfCoord("F6");
      if (el.feedback) el.feedback.textContent = "";
      if (el.nextPuzzle) el.nextPuzzle.hidden = true;
      if (el.retryPuzzle) el.retryPuzzle.hidden = true;
      if (el.hint) el.hint.hidden = false;
      render();
      focusCell(focusIndex);
      announcePuzzleIntro();
    }
    function retryPuzzle() {
      resetPuzzle();
    }
    function populatePuzzleSelect() {
      if (!el.puzzleSelect) return;
      const fragment = document.createDocumentFragment();
      const progress = puzzleProgress(solved);
      for (const [index, puzzle] of puzzles.entries()) {
        const option = document.createElement("option");
        option.value = puzzle.id;
        const locked = index > progress.prefix;
        const status = solved.has(puzzle.id) ? locked ? " \xB7 Complete, locked" : " \xB7 Complete" : locked ? " \xB7 Locked" : "";
        option.textContent = `Level ${puzzle.level} \xB7 ${puzzle.title}${status}`;
        option.disabled = locked;
        fragment.append(option);
      }
      el.puzzleSelect.replaceChildren(fragment);
      el.puzzleSelect.value = puzzles[puzzleIndex].id;
    }
    function syncDifficulty() {
      if (el.difficultyControl) el.difficultyControl.hidden = mode !== "computer";
      if (el.matchControls) el.matchControls.hidden = mode === "puzzles";
      if (el.puzzleControls) el.puzzleControls.hidden = mode !== "puzzles";
      if (el.difficulty) el.difficulty.value = difficulty;
    }
    function render() {
      syncDifficulty();
      const puzzle = puzzles[puzzleIndex];
      const progress = puzzleProgress(solved);
      const game = mode === "puzzles" ? puzzleGame : games.get(mode);
      const board = game?.board || [];
      const lastIndex = game?.moves?.length ? game.moves[game.moves.length - 1] : -1;
      const threats = mode === "puzzles" && puzzleSolved && puzzle.kind === "fork" ? winningMoves(board, BLACK) : [];
      const winningStones = new Set((game?.lines || []).flat());
      for (const [index, button] of cells) {
        const color = board[index] ?? EMPTY;
        button.dataset.stone = color === BLACK ? "black" : color === WHITE ? "white" : "empty";
        if (index === lastIndex && lastIndex >= 0) button.dataset.last = "";
        else delete button.dataset.last;
        if (threats.includes(index) || winningStones.has(index)) button.dataset.winning = "true";
        else delete button.dataset.winning;
        if (threats.includes(index)) button.dataset.threat = "";
        else delete button.dataset.threat;
        if (mode === "puzzles" && hinted && index === puzzle.answer || mode === "puzzles" && threats.includes(index)) button.dataset.hint = "";
        else delete button.dataset.hint;
        const [letter, rank] = coordinateOf(index);
        button.setAttribute("aria-label", `${letter}${rank}, ${color === BLACK ? "Black stone" : color === WHITE ? "White stone" : "empty"}${index === lastIndex ? ", last move" : ""}${threats.includes(index) ? ", Black winning threat" : ""}${mode === "puzzles" && hinted && index === puzzle.answer ? ", hint" : ""}`);
      }
      renderCellTabStops();
      renderWinningLines(game, board);
      if (el.heading) el.heading.textContent = mode === "puzzles" ? "Tactics puzzles" : mode === "friend" ? "Play together" : "Play the computer";
      if (el.prompt) el.prompt.textContent = puzzle.prompt;
      if (el.puzzleLevel) el.puzzleLevel.textContent = `Level ${puzzle.level} of ${puzzles.length} \xB7 ${puzzle.tier} \xB7 ${puzzle.reward} GIS Points`;
      if (el.context) {
        if (mode === "puzzles") {
          const waiting = progress.ahead ? ` \xB7 ${progress.ahead} saved ahead, waiting for earlier levels` : "";
          el.context.textContent = `${progress.prefix} of ${puzzles.length} levels complete in order${waiting}`;
        } else if (mode === "friend") el.context.textContent = `${game?.moves?.length || 0} stones played \xB7 Player ${friendBlackPlayer} is Black \xB7 Player ${other(friendBlackPlayer)} is White`;
        else el.context.textContent = `${game?.moves?.length || 0} stones played \xB7 You are Black`;
      }
      updatePointsClaim(progress, el.claimPoints, el.pointsTotal);
      if (el.nextPuzzle) el.nextPuzzle.hidden = !puzzleSolved || progress.prefix >= puzzles.length;
      if (el.retryPuzzle) el.retryPuzzle.hidden = !puzzleSolved;
      if (el.hint) el.hint.hidden = puzzleSolved;
      if (el.feedback && !hinted && !puzzleSolved && mode === "puzzles") el.feedback.textContent = "";
      if (el.puzzleSelect && el.puzzleSelect.value !== puzzle.id) el.puzzleSelect.value = puzzle.id;
      if (el.undo) el.undo.disabled = mode !== "puzzles" && !game?.moves?.length;
      if (el.newGame) el.newGame.textContent = mode === "friend" && (game?.winner !== EMPTY || game?.draw) ? "Rematch" : "New game";
      if (el.board) el.board.setAttribute("aria-label", mode === "puzzles" ? `${puzzle.title} puzzle board` : "Five in a row game board");
      saveHistoryState(captureNavigationState(mode, games, friendBlackPlayer, focusIndex));
    }
    function renderWinningLines(game, board) {
      if (!el.marks) return;
      el.marks.replaceChildren();
      const lines = game?.lines || [];
      for (const line of lines) {
        if (!line.length) continue;
        const start = positionOf(line[0]), end = positionOf(line[line.length - 1]);
        if (!start || !end) continue;
        const marker = document.createElement("div");
        marker.className = "board-line";
        const x1 = (start.col + 0.5) / SIZE * 100;
        const y1 = (start.row + 0.5) / SIZE * 100;
        const x2 = (end.col + 0.5) / SIZE * 100;
        const y2 = (end.row + 0.5) / SIZE * 100;
        const dx = x2 - x1, dy = y2 - y1;
        marker.style.left = `${x1}%`;
        marker.style.top = `${y1}%`;
        marker.style.width = `${Math.hypot(dx, dy)}%`;
        marker.style.setProperty("--line-angle", `${Math.atan2(dy, dx)}rad`);
        el.marks.append(marker);
      }
    }
    function renderCellTabStops() {
      for (const [index, button] of cells) button.tabIndex = index === focusIndex ? 0 : -1;
    }
    function focusCell(index) {
      cells.get(index)?.focus({ preventScroll: true });
    }
    function scheduleComputerIfNeeded() {
      const game = games.get("computer");
      if (mode !== "computer" || !game || game.winner || game.draw || game.turn === humanColor || pending) return;
      const color = game.turn;
      const board = game.board.slice();
      if (difficulty !== "challenge") {
        const answer = chooseMove(board, color, difficulty);
        applyComputerMove(answer, game, board, color);
        return;
      }
      const fallback = chooseMove(board, color, "standard");
      if (window.location.protocol === "file:") {
        applyComputerMove(fallback, game, board, color, fallback);
        return;
      }
      const request = { id: ++requestSequence, worker: null, timer: null, game, board, color, fallback };
      pending = request;
      try {
        request.worker = new Worker(new URL("bot-worker.mjs", gameAssetBase()), { type: "module" });
        request.worker.onmessage = (event) => {
          const data = event.data;
          if (data?.id !== request.id) return;
          settleComputer(request, data.index);
        };
        request.worker.onerror = () => settleComputer(request, request.fallback);
        request.worker.postMessage({ id: request.id, board, color, fallback });
        request.timer = window.setTimeout(() => settleComputer(request, request.fallback), 325);
      } catch {
        settleComputer(request, request.fallback);
      }
    }
    function settleComputer(request, index) {
      if (pending !== request) return;
      if (request.timer !== null) window.clearTimeout(request.timer);
      request.worker?.terminate();
      pending = null;
      applyComputerMove(index, request.game, request.board, request.color, request.fallback);
    }
    function applyComputerMove(index, originalGame, board, color, fallback) {
      const current = games.get("computer");
      if (mode !== "computer" || current !== originalGame || current.turn !== color || current.winner || current.draw) return;
      if (!Number.isInteger(index) || index < 0 || index >= board.length || board[index] !== EMPTY) index = fallback;
      if (!Number.isInteger(index) || index < 0 || index >= board.length || board[index] !== EMPTY) index = board.findIndex((v) => v === EMPTY);
      if (index < 0) return;
      const moved = playMove(current, index);
      if (!moved) return;
      games.set("computer", moved);
      render();
      startStoneLanding(index, 60);
      if (moved.winner) announce("Computer wins.");
      else if (moved.draw) announce("The board is full. Draw.");
      else announce(`Computer played at ${coordinateOf(index).join("")}. Your turn.`);
    }
    function cancelComputer() {
      if (!pending) return;
      if (pending.timer !== null) window.clearTimeout(pending.timer);
      pending.worker?.terminate();
      pending = null;
    }
    function startStoneLanding(index, delay = 0) {
      if (reducedMotion) return;
      const button = cells.get(index);
      const face = button?.querySelector(".stone-face");
      const shadow = button?.querySelector(".stone-shadow");
      if (!face || !shadow || button.dataset.stone === "empty") return;
      const duration = 200;
      const faceFrames = [
        { opacity: 0, transform: "perspective(320px) translateY(-16%) rotateX(13deg) rotateZ(-2deg) scale(.96)" },
        { opacity: 1, transform: "perspective(320px) translateY(0) rotateX(0deg) rotateZ(0deg) scale(1)" }
      ];
      const shadowFrames = [
        { opacity: 0.16, transform: "translateY(8%) scale(1.15)" },
        { opacity: 0.72, transform: "translateY(18%) scale(1)" }
      ];
      if (typeof face.animate !== "function" || typeof shadow.animate !== "function") return;
      let faceAnimation = null;
      try {
        faceAnimation = face.animate(faceFrames, { duration, delay, easing: "cubic-bezier(.2,.78,.25,1)", fill: "backwards" });
        trackStoneAnimation(faceAnimation);
        trackStoneAnimation(shadow.animate(shadowFrames, { duration, delay, easing: "cubic-bezier(.2,.78,.25,1)", fill: "backwards" }));
      } catch {
        if (faceAnimation) {
          try {
            faceAnimation.cancel();
          } catch {
          }
          activeStoneAnimations.delete(faceAnimation);
        }
      }
    }
    function trackStoneAnimation(animation) {
      activeStoneAnimations.add(animation);
      const clear = () => activeStoneAnimations.delete(animation);
      animation.onfinish = clear;
      animation.oncancel = clear;
    }
    function cancelStoneLandings() {
      for (const animation of [...activeStoneAnimations]) {
        try {
          animation.cancel();
        } catch {
        }
        activeStoneAnimations.delete(animation);
      }
    }
    function playerForColor(color) {
      return color === BLACK ? friendBlackPlayer : other(friendBlackPlayer);
    }
    function announceCurrentState(prefix = "") {
      const game = games.get(mode);
      if (!game) return;
      if (game.winner !== EMPTY) {
        const winner = mode === "friend" ? `Player ${playerForColor(game.winner)}` : game.winner === humanColor ? "You" : "Computer";
        announce(`${prefix}${winner} (${colorName(game.winner)}) won.`);
      } else if (game.draw) announce(`${prefix}The board is full. Draw.`);
      else if (mode === "friend") announce(`${prefix}Player ${playerForColor(game.turn)} (${colorName(game.turn)}) to move.`);
      else announce(`${prefix}${game.turn === humanColor ? "Your" : "Computer"} turn (${colorName(game.turn)}).`);
    }
    function announcePuzzleIntro() {
      const puzzle = puzzles[puzzleIndex];
      const progress = puzzleProgress(solved);
      if (progress.prefix >= puzzles.length) {
        announce(`All six levels are complete. Level ${puzzle.level} is ready to replay.`);
      } else {
        const replay = solved.has(puzzle.id) ? " Previously completed; replay this level." : "";
        announce(`Level ${puzzle.level} of ${puzzles.length}. ${puzzle.tier}. ${puzzle.reward} GIS Points. ${puzzle.title}.${replay} Black to move.`);
      }
    }
    function announce(message) {
      if (el.status) el.status.textContent = message;
    }
    function coordinateOf(index) {
      const rc = positionOf(index);
      return rc ? [String.fromCharCode(65 + rc.col), rc.row + 1] : ["?", "?"];
    }
    function colorName(color) {
      return color === BLACK ? "Black" : "White";
    }
  }
  function isPlainNavigationClick(event, link) {
    return event.button === 0 && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && (!link.target || link.target === "_self") && !link.hasAttribute("download");
  }
  function restoreNavigationState(mode) {
    const storage = safeSessionStorage();
    let handoff = null;
    try {
      handoff = JSON.parse(storage.get(NAVIGATION_KEY) || "null");
    } catch {
    }
    storage.remove(NAVIGATION_KEY);
    const navigationType = window.performance?.getEntriesByType?.("navigation")?.[0]?.type || "navigate";
    if (navigationType === "back_forward") {
      return restoreSnapshot(window.history.state?.[HISTORY_STATE_KEY], mode);
    }
    if (navigationType !== "navigate") return null;
    const sourceHref = normalizeSameOriginHref(document.referrer);
    const destinationHref = normalizeSameOriginHref(window.location.href);
    const referrerMatches = sourceHref === handoff?.sourceHref || window.location.protocol === "file:" && !document.referrer;
    if (!handoff || handoff.targetMode !== mode || !MODES.includes(handoff.sourceMode) || handoff.sourceMode === mode || !referrerMatches || handoff.destinationHref !== destinationHref || normalizeSameOriginHref(handoff.sourceHref) !== handoff.sourceHref || normalizeSameOriginHref(handoff.destinationHref) !== handoff.destinationHref) return null;
    return restoreSnapshot(handoff.snapshot, handoff.sourceMode);
  }
  function captureNavigationState(mode, games, friendBlackPlayer, focusIndex) {
    return {
      mode,
      games: {
        computer: games.get("computer")?.moves?.slice() || [],
        friend: games.get("friend")?.moves?.slice() || []
      },
      friendBlackPlayer,
      focusIndex
    };
  }
  function restoreSnapshot(snapshot, expectedMode) {
    if (!snapshot || snapshot.mode !== expectedMode || !MODES.includes(snapshot.mode)) return null;
    if (!snapshot.games || !Array.isArray(snapshot.games.computer) || !Array.isArray(snapshot.games.friend)) return null;
    if (![1, 2].includes(snapshot.friendBlackPlayer)) return null;
    if (!Number.isInteger(snapshot.focusIndex) || snapshot.focusIndex < 0 || snapshot.focusIndex >= SIZE * SIZE) return null;
    const computer = replayMoves(snapshot.games.computer);
    const friend = replayMoves(snapshot.games.friend);
    if (!computer || !friend) return null;
    return { computer, friend, friendBlackPlayer: snapshot.friendBlackPlayer, focusIndex: snapshot.focusIndex };
  }
  function replayMoves(moves) {
    if (!Array.isArray(moves) || moves.length > SIZE * SIZE) return null;
    let game = createGame();
    for (const index of moves) {
      if (!Number.isInteger(index)) return null;
      const next = playMove(game, index);
      if (!next) return null;
      game = next;
    }
    return game;
  }
  function writeNavigationHandoff(handoff) {
    if (!handoff || !MODES.includes(handoff.sourceMode) || !MODES.includes(handoff.targetMode) || handoff.sourceMode === handoff.targetMode || !MODES.includes(handoff.snapshot?.mode) || handoff.snapshot.mode !== handoff.sourceMode || normalizeSameOriginHref(handoff.sourceHref) !== handoff.sourceHref || normalizeSameOriginHref(handoff.destinationHref) !== handoff.destinationHref) return;
    safeSessionStorage().set(NAVIGATION_KEY, handoff);
  }
  function clearNavigationHandoff() {
    safeSessionStorage().remove(NAVIGATION_KEY);
  }
  function saveHistoryState(snapshot) {
    try {
      const current = window.history.state;
      if (current !== null && (typeof current !== "object" || Array.isArray(current))) return;
      window.history.replaceState({ ...current || {}, [HISTORY_STATE_KEY]: snapshot }, "", window.location.href);
    } catch {
    }
  }
  function normalizeSameOriginHref(value) {
    try {
      const url = new URL(value, window.location.href);
      if (window.location.protocol === "file:") {
        const base = gameAssetBase();
        if (url.protocol !== "file:" || !url.pathname.startsWith(base.pathname)) return null;
      } else if (url.origin !== window.location.origin) return null;
      url.hash = "";
      return url.href;
    } catch {
      return null;
    }
  }
  function gameAssetBase() {
    const bootstrap = document.getElementById("fresh-five-bootstrap");
    return new URL(".", bootstrap?.src || document.baseURI);
  }
  function safeStorage() {
    let storage;
    try {
      storage = window.localStorage;
    } catch {
      storage = null;
    }
    return {
      get(key) {
        try {
          return storage?.getItem(key) ?? null;
        } catch {
          return null;
        }
      },
      set(key, value) {
        try {
          storage?.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
        } catch {
        }
      }
    };
  }
  function safeSessionStorage() {
    let storage;
    try {
      storage = window.sessionStorage;
    } catch {
      storage = null;
    }
    return {
      get(key) {
        try {
          return storage?.getItem(key) ?? null;
        } catch {
          return null;
        }
      },
      set(key, value) {
        try {
          storage?.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
        } catch {
        }
      },
      remove(key) {
        try {
          storage?.removeItem(key);
        } catch {
        }
      }
    };
  }
  function loadSolved(store) {
    try {
      const parsed = JSON.parse(store.get(SOLVED_KEY) || "[]");
      return new Set(Array.isArray(parsed) ? parsed.filter((id) => puzzles.some((p) => p.id === id)) : []);
    } catch {
      return /* @__PURE__ */ new Set();
    }
  }
  function puzzleProgress(solved) {
    let prefix = 0;
    while (prefix < puzzles.length && solved.has(puzzles[prefix].id)) prefix += 1;
    const ahead = puzzles.slice(prefix + 1).filter((puzzle) => solved.has(puzzle.id)).length;
    return { prefix, ahead };
  }
  function firstUnsolvedPuzzleIndex(solved) {
    const { prefix } = puzzleProgress(solved);
    return prefix < puzzles.length ? prefix : puzzles.length - 1;
  }
  function isPuzzleUnlocked(index, solved) {
    return Number.isInteger(index) && index >= 0 && index < puzzles.length && index <= puzzleProgress(solved).prefix;
  }
  function updatePointsClaim(progress, link, total) {
    if (!link || !total) return;
    if (progress.prefix === 0) {
      link.hidden = true;
      total.hidden = true;
      return;
    }
    const completed = puzzles.slice(0, progress.prefix);
    const points = completed.reduce((sum, puzzle) => sum + puzzle.reward, 0);
    const answers = completed.map((puzzle) => puzzle.answerCoord).join(",");
    const localHost = ["localhost", "127.0.0.1"].includes(window.location.hostname) && ["http:", "https:"].includes(window.location.protocol);
    const destination = localHost ? new URL("/five-in-a-row-points.html", window.location.origin) : new URL("https://gisfresh.me/five-in-a-row-points.html");
    const fragment = new URLSearchParams();
    fragment.set("answers", answers);
    destination.hash = fragment.toString();
    link.href = destination.href;
    link.title = "Fresh saves each completed level once when you collect points.";
    link.setAttribute("aria-label", `Collect GIS Points. ${points} GIS Points across ${progress.prefix} completed levels.`);
    link.hidden = false;
    total.textContent = `${points} GIS Points across completed levels`;
    total.hidden = false;
  }
})();
