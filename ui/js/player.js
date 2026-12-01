// Interactive player client wired to WsServer.java (port 8080) and GameSession.java.
// Connects with ?game=chess or ?game=checkers, hides the join form while in-game,
// and returns to the connection status form if the connection is lost.
(() => {
  const $ = id => document.getElementById(id);

  // Active player session state
  let ws = null;
  let assignedColor = null; // 'White' | 'Black' | null
  let currentGame = 'checkers';
  let currentTurn = '';
  let boardView = null;

  // Appends ?game=chess or ?game=checkers onto the WebSocket URL for WsServer routing
  function buildWsUrl(baseUrl, game) {
    try {
      const parsed = new URL(baseUrl);
      parsed.searchParams.set('game', game);
      return parsed.toString();
    } catch (_) {
      const sep = baseUrl.includes('?') ? '&' : '?';
      return `${baseUrl}${sep}game=${encodeURIComponent(game)}`;
    }
  }

  // Updates the status line inside the connection form
  function setStatus(text, isError = false) {
    const el = $('player-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('connection-error', isError);
  }

  // Toggles between the connection setup UI and the active in-game UI
  function setInGameView(inGame) {
    const header = $('player-header');
    const form = $('player-form');
    if (header) header.hidden = inGame;
    if (form) form.hidden = inGame;
  }

  // Updates board click permissions and turn hint text
  function updateMoveUi() {
    const isMyTurn = Boolean(assignedColor && currentTurn === assignedColor);
    const hintEl = $('player-move-hint');
    if (hintEl) {
      if (!currentTurn) {
        hintEl.textContent = '';
      } else if (isMyTurn) {
        hintEl.textContent = 'Your turn! Click a piece, then click its destination square.';
      } else {
        hintEl.textContent = `Waiting for ${currentTurn} to move…`;
      }
    }

    if (boardView) {
      boardView.setTurn(currentTurn);
    }
  }

  // Sends a click-generated move command over the active WebSocket
  function sendMoveCommand(command) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showFeedback('Not connected to WsServer.', 'error');
      return;
    }
    const trimmed = (command || '').trim();
    if (!trimmed) return;
    ws.send(trimmed);
  }

  // Restores the Join a Game / WsServer connection section when disconnected
  function resetToDisconnected(reason, isError = false) {
    ws = null;
    assignedColor = null;
    currentTurn = '';

    setInGameView(false);

    $('player-connect').disabled = false;
    $('player-connect').textContent = 'Connect';
    $('player-address').disabled = false;
    $('player-game').disabled = false;

    $('player-banner').hidden = true;
    $('player-board').hidden = true;
    $('player-winner').hidden = true;
    $('player-message').textContent = '';
    $('player-turn').textContent = '';

    setStatus(reason || 'Disconnected.', isError);
  }

  // Handles plain-text messages from GameSession.java via WsServer
  function handleServerText(rawText) {
    const text = (rawText || '').trim();
    if (!text) return;

    // 1. Color / Slot assignment
    const colorMatch = text.match(/You are playing as (White|Black)/i);
    if (colorMatch) {
      assignedColor = colorMatch[1].charAt(0).toUpperCase() + colorMatch[1].slice(1).toLowerCase();
      const slot = assignedColor === 'White' ? 1 : 2;
      const label = `Player ${slot} (${assignedColor})`;
      $('player-identity').textContent = label;
      $('player-banner').hidden = false;
      setInGameView(true);
      showFeedback(`Assigned ${label}.`, 'success');
      updateMoveUi();
      return;
    }

    // 2. Board state (either "Initial Board State:\n..." or raw Board.toString())
    const parsed = BoardView.parseBoardText(text, currentGame);
    if (parsed) {
      currentGame = parsed.game;
      setInGameView(true);
      $('player-board').hidden = false;
      $('player-board-state').textContent = text;
      if (boardView) {
        boardView.render(parsed.game, parsed.grid, currentTurn);
      }
      return;
    }

    // 3. Turn update
    const turnMatch = text.match(/^Current Turn:\s*(White|Black)/i);
    if (turnMatch) {
      currentTurn = turnMatch[1].charAt(0).toUpperCase() + turnMatch[1].slice(1).toLowerCase();
      $('player-turn').textContent = (currentTurn === assignedColor)
        ? `Your Turn (${currentTurn})`
        : `Opponent's Turn (${currentTurn})`;
      updateMoveUi();
      return;
    }

    // 4. Validation error from GameSession / ChessGame / CheckersGame
    if (text.startsWith('Error:')) {
      showFeedback(text, 'error');
      return;
    }

    // 5. Game Over
    if (text.startsWith('Game Over:')) {
      currentTurn = '';
      const winnerEl = $('player-winner');
      winnerEl.textContent = text;
      winnerEl.hidden = false;
      $('player-turn').textContent = 'Match Complete';
      showFeedback(text, 'success');
      updateMoveUi();
      return;
    }

    // 6. Opponent left — return to connection status view
    if (text.toLowerCase().includes('opponent left')) {
      showFeedback(text, 'error');
      const old = ws;
      resetToDisconnected(text, true);
      if (old) {
        try { old.close(); } catch (_) {}
      }
      return;
    }

    // 7. Move format help line — log quietly
    if (text.startsWith('Move format:')) {
      showFeedback(text, 'info');
      return;
    }

    $('player-message').textContent = text;
    showFeedback(text, 'info');
  }

  // Opens a WebSocket connection to WsServer for the selected game
  function connect(baseUrl, game) {
    if (ws) {
      try { ws.close(); } catch (_) {}
      ws = null;
    }

    currentGame = game;
    const wsUrl = buildWsUrl(baseUrl, game);
    $('player-connect').disabled = true;
    $('player-connect').textContent = 'Connecting…';
    setStatus(`Connecting to ${wsUrl}…`);

    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      resetToDisconnected('Invalid WebSocket URL.', true);
      showFeedback(`Invalid WebSocket URL: ${err.message}`, 'error');
      return;
    }

    ws.addEventListener('open', () => {
      $('player-address').disabled = true;
      $('player-game').disabled = true;
      setInGameView(true);
      $('player-banner').hidden = false;
      $('player-identity').textContent = `Connected (${game.toUpperCase()}) — waiting for opponent…`;
      showFeedback(`Connected to ${wsUrl}.`, 'success');
    });

    ws.addEventListener('message', event => {
      handleServerText(String(event.data || ''));
    });

    ws.addEventListener('error', () => {
      showFeedback('WebSocket error — make sure WsServer is running on port 8080.', 'error');
      setInGameView(false);
      setStatus('Connection error. Make sure WsServer is running on port 8080.', true);
    });

    ws.addEventListener('close', () => {
      if (ws) {
        resetToDisconnected('Connection lost — disconnected from WsServer.', true);
        showFeedback('Disconnected from WsServer.', 'info');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const addressInput = $('player-address');
    const gameSelect = $('player-game');
    const connectBtn = $('player-connect');
    const form = $('player-form');
    const leaveBtn = $('btn-leave-game');

    const params = new URLSearchParams(window.location.search);
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsHost = window.location.host || 'localhost:8080';
    addressInput.value = params.get('ws') || `${wsProtocol}//${wsHost}/ws`;
    const paramGame = (params.get('game') || '').toLowerCase();
    if (paramGame === 'chess' || paramGame === 'checkers') {
      gameSelect.value = paramGame;
    } else {
      gameSelect.value = 'checkers';
    }
    connectBtn.disabled = false;

    boardView = BoardView.create({
      container: $('player-board-grid'),
      interactive: true,
      getPlayerColor: () => assignedColor,
      onMoveCommand: cmd => sendMoveCommand(cmd),
    });

    addressInput.addEventListener('change', () => {
      if (addressInput.validity.typeMismatch) {
        showFeedback('Enter a full WebSocket URL (e.g. ws://localhost:8080).', 'error');
      }
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const url = addressInput.value.trim();
      if (!url || (!url.startsWith('ws://') && !url.startsWith('wss://'))) {
        showFeedback('Enter a valid WebSocket URL starting with ws:// or wss://.', 'error');
        return;
      }
      connect(url, gameSelect.value);
    });

    leaveBtn.addEventListener('click', () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send('quit'); } catch (_) {}
      }
      const old = ws;
      resetToDisconnected('You left the game.', false);
      if (old) {
        try { old.close(); } catch (_) {}
      }
      showFeedback('Left the game.', 'info');
    });
  });
})();
