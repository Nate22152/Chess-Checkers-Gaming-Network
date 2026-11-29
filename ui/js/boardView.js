/**
 * Parses Board.toString() text from GameSession/WsServer 
 * and renders an interactive Chess or Checkers board in the browser.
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

  //Parsing functionality that can be used independently of the board renderer. Returns { grid, game } or null if invalid.
  function parseBoardText(text, gameHint = 'checkers') {
    if (!text || typeof text !== 'string') return null;
    const lines = text.replace(/\r/g, '').split('\n');
    const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    let matchedRows = 0;

    // Detect whether the board contains checkers symbols (w/W) vs chess symbols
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

  /**
   * Create a reusable board controller bound to a container element.
   */
  function create({ container, interactive = false, getPlayerColor = () => null, onMoveCommand = null }) {
    let currentGame = 'checkers';
    let currentGrid = null;
    let currentTurn = '';
    // format is { row, col, piece }
    let selected = null; 

    function clearSelection() {
      selected = null;
    }

    function render(game, grid, turn) {
      currentGame = game || currentGame;
      currentGrid = grid;
      currentTurn = turn || '';
      selected = null;
      _draw();
    }

    function setTurn(turn) {
      currentTurn = turn || '';
      selected = null;
      _draw();
    }
    // Draw the board in the container element based on currentGrid and currentTurn into the DOM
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
          
          //button functionality for each square, including click handling and piece rendering
          const sq = document.createElement('button');
          sq.type = 'button';
          sq.className = `board-square ${isDark ? 'board-square--dark' : 'board-square--light'}`;
          if (canClick) sq.classList.add('board-square--interactive');
          if (isSelected) sq.classList.add('board-square--selected');
          sq.setAttribute('aria-label', `Column ${c}, Row ${r}${piece ? ', ' + piece.color + ' ' + piece.type : ''}`);
          sq.disabled = !canClick;
          
          // Render the piece glyph or checker disc if present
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
          }

          if (canClick) {
            sq.addEventListener('click', () => _handleSquareClick(r, c, piece, playerColor));
          }

          container.appendChild(sq);
        }
      }
    }

    function _handleSquareClick(row, col, piece, playerColor) {
      if (piece && piece.color === playerColor) {
        if (selected && selected.row === row && selected.col === col) {
          selected = null;
        } else {
          selected = { row, col, piece };
        }
        _draw();
        return;
      }

      if (selected && typeof onMoveCommand === 'function') {
        const p = selected.piece;
        let pieceCode;
        if (currentGame === 'checkers' || p.type === 'Checker') {
          pieceCode = p.king ? 'k' : 'pw';
        } else {
          pieceCode = CHESS_CODE[p.type] || 'pw';
        }
        const cmd = `${pieceCode} ${selected.col} ${selected.row} ${col} ${row}`;
        selected = null;
        _draw();
        onMoveCommand(cmd);
      }
    }

    return { render, setTurn, clearSelection };
  }

  return { create, parseBoardText };
})();
