/**
 * Parses Board.toString() text from GameSession/WsServer, calculates legal
 * destination squares for the selected piece, and renders an interactive
 * Chess or Checkers board in the browser.
 *
 * All visual colors are applied strictly via CSS classes in css/theme.css.
 */
const BoardView = (() => {
  const CHESS_GLYPHS = {
    White: { King: '♔', Queen: '♕', Rook: '♖', Bishop: '♗', Knight: '♘', Pawn: '♙' },
    Black: { King: '♚', Queen: '♛', Rook: '♜', Bishop: '♝', Knight: '♞', Pawn: '♟' },
  };

  const CHESS_CODE = {
    Pawn: 'pw', Rook: 'rk', Knight: 'kn', Bishop: 'bs', Queen: 'q', King: 'k',
  };

  const CHESS_SYMBOL_MAP = {
    P: { type: 'Pawn',   color: 'White' },
    R: { type: 'Rook',   color: 'White' },
    N: { type: 'Knight', color: 'White' },
    B: { type: 'Bishop', color: 'White' },
    Q: { type: 'Queen',  color: 'White' },
    K: { type: 'King',   color: 'White' },
    p: { type: 'Pawn',   color: 'Black' },
    r: { type: 'Rook',   color: 'Black' },
    n: { type: 'Knight', color: 'Black' },
    b: { type: 'Bishop', color: 'Black' },
    q: { type: 'Queen',  color: 'Black' },
    k: { type: 'King',   color: 'Black' },
  };

  const ROW_REGEX = /^\s*([0-7])\s+([.wbWBpPrRnNbBqQkK](?:\s+[.wbWBpPrRnNbBqQkK]){7})\s*$/;
  const ALL_DIAGS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function inBounds(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }

  // ---- Move Highlight Calculation (mirrors CheckersGame.java & ChessGame.java) ----

  function checkersDirs(piece) {
    if (piece.king) return ALL_DIAGS;
    const step = piece.color === 'Black' ? 1 : -1;
    return [[step, -1], [step, 1]];
  }

  function checkersJumpsFrom(grid, row, col, piece) {
    const jumps = [];
    for (const [dr, dc] of checkersDirs(piece)) {
      const midR = row + dr;
      const midC = col + dc;
      const landR = row + 2 * dr;
      const landC = col + 2 * dc;
      if (!inBounds(landR, landC) || grid[landR][landC] !== null) continue;
      const mid = grid[midR][midC];
      if (mid && mid.color !== piece.color) {
        jumps.push({ row: landR, col: landC, capture: true });
      }
    }
    return jumps;
  }

  function checkersPlayerHasJump(grid, color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = grid[r][c];
        if (p && p.color === color && checkersJumpsFrom(grid, r, c, p).length > 0) {
          return true;
        }
      }
    }
    return false;
  }

  function getCheckersMoves(grid, row, col, piece) {
    // Enforce mandatory jump rule: if any piece can jump, only jump moves are valid
    if (checkersPlayerHasJump(grid, piece.color)) {
      return checkersJumpsFrom(grid, row, col, piece);
    }
    const moves = [];
    for (const [dr, dc] of checkersDirs(piece)) {
      const nr = row + dr;
      const nc = col + dc;
      if (inBounds(nr, nc) && grid[nr][nc] === null) {
        moves.push({ row: nr, col: nc, capture: false });
      }
    }
    return moves;
  }

  function chessPseudoMoves(grid, row, col, piece) {
    const moves = [];
    const color = piece.color;

    const addSlide = dirs => {
      for (const [dr, dc] of dirs) {
        let r = row + dr;
        let c = col + dc;
        while (inBounds(r, c)) {
          const target = grid[r][c];
          if (!target) {
            moves.push({ row: r, col: c, capture: false });
          } else {
            if (target.color !== color) {
              moves.push({ row: r, col: c, capture: true });
            }
            break;
          }
          r += dr;
          c += dc;
        }
      }
    };

    switch (piece.type) {
      case 'Pawn': {
        const dir = color === 'White' ? -1 : 1;
        const startRow = color === 'White' ? 6 : 1;
        const oneR = row + dir;
        if (inBounds(oneR, col) && !grid[oneR][col]) {
          moves.push({ row: oneR, col, capture: false });
          const twoR = row + 2 * dir;
          if (row === startRow && inBounds(twoR, col) && !grid[twoR][col]) {
            moves.push({ row: twoR, col, capture: false });
          }
        }
        for (const dc of [-1, 1]) {
          const capC = col + dc;
          if (inBounds(oneR, capC) && grid[oneR][capC] && grid[oneR][capC].color !== color) {
            moves.push({ row: oneR, col: capC, capture: true });
          }
        }
        break;
      }
      case 'Rook':
        addSlide([[-1, 0], [1, 0], [0, -1], [0, 1]]);
        break;
      case 'Bishop':
        addSlide(ALL_DIAGS);
        break;
      case 'Queen':
        addSlide([[-1, 0], [1, 0], [0, -1], [0, 1], ...ALL_DIAGS]);
        break;
      case 'Knight': {
        const jumps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (const [dr, dc] of jumps) {
          const r = row + dr;
          const c = col + dc;
          if (!inBounds(r, c)) continue;
          const target = grid[r][c];
          if (!target || target.color !== color) {
            moves.push({ row: r, col: c, capture: Boolean(target) });
          }
        }
        break;
      }
      case 'King': {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const r = row + dr;
            const c = col + dc;
            if (!inBounds(r, c)) continue;
            const target = grid[r][c];
            if (!target || target.color !== color) {
              moves.push({ row: r, col: c, capture: Boolean(target) });
            }
          }
        }
        break;
      }
    }
    return moves;
  }

  function isChessKingInCheck(grid, color) {
    let kingR = -1;
    let kingC = -1;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = grid[r][c];
        if (p && p.color === color && p.type === 'King') {
          kingR = r;
          kingC = c;
          break;
        }
      }
    }
    if (kingR === -1) return false;

    const attacker = color === 'White' ? 'Black' : 'White';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = grid[r][c];
        if (!p || p.color !== attacker) continue;
        const targets = chessPseudoMoves(grid, r, c, p);
        if (targets.some(t => t.row === kingR && t.col === kingC)) {
          return true;
        }
      }
    }
    return false;
  }

  function getChessMoves(grid, row, col, piece) {
    const candidates = chessPseudoMoves(grid, row, col, piece);
    const legal = [];
    for (const m of candidates) {
      const savedTarget = grid[m.row][m.col];
      grid[m.row][m.col] = piece;
      grid[row][col] = null;
      const leavesCheck = isChessKingInCheck(grid, piece.color);
      grid[row][col] = piece;
      grid[m.row][m.col] = savedTarget;
      if (!leavesCheck) {
        legal.push(m);
      }
    }
    return legal;
  }

  /**
   * Computes all legal destination squares [{ row, col, capture }] for a selected piece.
   */
  function getLegalMoves(grid, game, row, col) {
    if (!Array.isArray(grid) || !inBounds(row, col)) return [];
    const piece = grid[row][col];
    if (!piece) return [];
    if (game === 'checkers' || piece.type === 'Checker') {
      return getCheckersMoves(grid, row, col, piece);
    }
    return getChessMoves(grid, row, col, piece);
  }

  // ---- Board Text Parser ----

  // Parses Board.toString() into { grid, game } or returns null if the text is not a board.
  function parseBoardText(text, gameHint = 'checkers') {
    if (!text || typeof text !== 'string') return null;
    const lines = text.replace(/\r/g, '').split('\n');
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let matchedRows = 0;

    let isCheckers = gameHint === 'checkers';
    if (/\s[wW](\s|$)/.test(text)) {
      isCheckers = true;
    } else if (/\s[rRnNqQkKpP](\s|$)/.test(text)) {
      isCheckers = false;
    }

    for (const line of lines) {
      const m = line.match(ROW_REGEX);
      if (!m) continue;
      const row = Number(m[1]);
      const cells = m[2].trim().split(/\s+/);
      if (cells.length !== 8) continue;

      for (let col = 0; col < 8; col++) {
        const sym = cells[col];
        if (sym === '.') {
          grid[row][col] = null;
        } else if (isCheckers) {
          const isWhite = sym === 'w' || sym === 'W';
          const isKing = sym === 'W' || sym === 'B';
          grid[row][col] = {
            type: 'Checker',
            color: isWhite ? 'White' : 'Black',
            king: isKing,
            symbol: sym,
          };
        } else if (CHESS_SYMBOL_MAP[sym]) {
          grid[row][col] = {
            type: CHESS_SYMBOL_MAP[sym].type,
            color: CHESS_SYMBOL_MAP[sym].color,
            king: false,
            symbol: sym,
          };
        }
      }
      matchedRows++;
    }

    if (matchedRows !== 8) return null;
    return { grid, game: isCheckers ? 'checkers' : 'chess' };
  }

  // ---- Interactive Board Controller ----

  function create({ container, interactive = false, getPlayerColor = () => null, onMoveCommand = null }) {
    let currentGame = 'checkers';
    let currentGrid = null;
    let currentTurn = '';
    let selected = null;   // { row, col, piece }
    let validMoves = [];   // [{ row, col, capture }]

    function clearSelection() {
      selected = null;
      validMoves = [];
    }

    function render(game, grid, turn) {
      currentGame = game || currentGame;
      currentGrid = grid;
      currentTurn = turn || '';
      clearSelection();
      _draw();
    }

    function setTurn(turn) {
      currentTurn = turn || '';
      clearSelection();
      _draw();
    }

    function _findValidMove(row, col) {
      return validMoves.find(m => m.row === row && m.col === col) || null;
    }

    // Draw the 8x8 board, pieces, selected highlight, and potential destination spots
    function _draw() {
      if (!container || !Array.isArray(currentGrid)) return;
      container.innerHTML = '';

      const playerColor = getPlayerColor();
      const canClick = interactive && playerColor && currentTurn === playerColor;

      const corner = document.createElement('div');
      corner.className = 'board-coord';
      container.appendChild(corner);

      for (let c = 0; c < 8; c++) {
        const colLabel = document.createElement('div');
        colLabel.className = 'board-coord';
        colLabel.textContent = String(c);
        container.appendChild(colLabel);
      }

      for (let r = 0; r < 8; r++) {
        const rowLabel = document.createElement('div');
        rowLabel.className = 'board-coord';
        rowLabel.textContent = String(r);
        container.appendChild(rowLabel);

        for (let c = 0; c < 8; c++) {
          const piece = currentGrid[r] ? currentGrid[r][c] : null;
          const isDark = (r + c) % 2 === 1;
          const isSelected = selected && selected.row === r && selected.col === c;
          const moveTarget = canClick ? _findValidMove(r, c) : null;

          const sq = document.createElement('button');
          sq.type = 'button';
          sq.className = `board-square ${isDark ? 'board-square--dark' : 'board-square--light'}`;
          if (canClick) sq.classList.add('board-square--interactive');
          if (isSelected) sq.classList.add('board-square--selected');
          if (moveTarget) {
            sq.classList.add(moveTarget.capture ? 'board-square--capture' : 'board-square--valid');
          }

          let ariaText = `Column ${c}, Row ${r}`;
          if (piece) ariaText += `, ${piece.color} ${piece.type}`;
          if (moveTarget) ariaText += moveTarget.capture ? ', legal capture' : ', legal move';
          sq.setAttribute('aria-label', ariaText);
          sq.disabled = !canClick;

          // Render piece if present
          if (piece) {
            if (currentGame === 'checkers' || piece.type === 'Checker') {
              const disc = document.createElement('span');
              disc.className = `checker-disc checker-disc--${piece.color.toLowerCase()}`;
              disc.textContent = piece.king ? '♛' : '';
              sq.appendChild(disc);
            } else {
              const glyph = document.createElement('span');
              glyph.className = `chess-glyph chess-glyph--${piece.color.toLowerCase()}`;
              glyph.textContent = (CHESS_GLYPHS[piece.color] && CHESS_GLYPHS[piece.color][piece.type]) || piece.symbol;
              sq.appendChild(glyph);
            }
          } else if (moveTarget) {
            // Render a center dot on empty legal destination squares (including checker jump landings)
            const dot = document.createElement('span');
            dot.className = moveTarget.capture ? 'move-dot move-dot--capture' : 'move-dot';
            dot.setAttribute('aria-hidden', 'true');
            sq.appendChild(dot);
          }

          if (canClick) {
            sq.addEventListener('click', () => _handleSquareClick(r, c, piece, playerColor));
          }

          container.appendChild(sq);
        }
      }
    }

    function _handleSquareClick(row, col, piece, playerColor) {
      // Clicking own piece selects it and highlights all legal spots it can move to
      if (piece && piece.color === playerColor) {
        if (selected && selected.row === row && selected.col === col) {
          clearSelection();
        } else {
          selected = { row, col, piece };
          validMoves = getLegalMoves(currentGrid, currentGame, row, col);
        }
        _draw();
        return;
      }

      // Clicking a highlighted legal destination sends the move command
      if (selected && typeof onMoveCommand === 'function') {
        const targetMove = _findValidMove(row, col);
        if (!targetMove) {
          // Clicking a non-legal empty square simply deselects
          clearSelection();
          _draw();
          return;
        }

        const p = selected.piece;
        let pieceCode;
        if (currentGame === 'checkers' || p.type === 'Checker') {
          pieceCode = p.king ? 'k' : 'pw';
        } else {
          pieceCode = CHESS_CODE[p.type] || 'pw';
        }
        const cmd = `${pieceCode} ${selected.col} ${selected.row} ${col} ${row}`;
        clearSelection();
        _draw();
        onMoveCommand(cmd);
      }
    }

    return { render, setTurn, clearSelection };
  }

  return { create, parseBoardText, getLegalMoves };
})();
