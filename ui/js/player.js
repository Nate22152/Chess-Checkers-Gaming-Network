
(() => {
  const $ = id => document.getElementById(id);
  const CHANNEL_NAME = 'ccgn-ws-lobby';
  const TAB_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  
  // 'White' | 'Black' | null
  let ws = null;
  let assignedColor = null;   
  let currentGame = 'checkers';
  let currentTurn = '';
  let lastBoardText = '';
  let lastSummary = '';
  let boardView = null;
  let syncChannel = null;

  function notifyHost(payload) {
    if (!syncChannel) return;
    try {
      syncChannel.postMessage({ tabId: TAB_ID, ...payload });
    } catch (_) {}
  }

  function setStatus(text, isError = false) {
    const el = $('player-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('connection-error', isError);
  }

  function updateMoveUi() {
    const moveInput = $('move-input');
    const moveBtn = $('btn-send-move');
    const isMyTurn = Boolean(assignedColor && currentTurn === assignedColor);

    if (moveInput) moveInput.disabled = !isMyTurn;
    if (moveBtn) moveBtn.disabled = !isMyTurn;

    const hintEl = $('player-move-hint');
    if (hintEl) {
      if (!currentTurn) {
        hintEl.textContent = '';
      } else if (isMyTurn) {
        hintEl.textContent = currentGame === 'checkers'
          ? 'Your turn! Click a piece then its destination square, or type: pw 0 5 1 4'
          : 'Your turn! Click a piece then its destination square, or type a move command.';
      } else {
        hintEl.textContent = `Waiting for ${currentTurn} to move…`;
      }
    }

    if (boardView) {
      boardView.setTurn(currentTurn);
    }
  }

  function sendMoveCommand(command) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showFeedback('Not connected to WsServer.', 'error');
      return;
    }
    const trimmed = (command || '').trim();
    if (!trimmed) return;
    ws.send(trimmed);
  }

  function resetToDisconnected(reason, isError = false) {
    ws = null;
    assignedColor = null;
    currentTurn = '';
    lastBoardText = '';

    $('player-connect').disabled = false;
    $('player-connect').textContent = 'Connect';
    $('player-address').disabled = false;
    $('player-game').disabled = false;

    $('player-banner').hidden = true;
    $('player-board').hidden = true;
    $('move-controls').hidden = true;
    $('player-winner').hidden = true;

    setStatus(reason || 'Disconnected.', isError);
    notifyHost({ type: 'player-disconnected' });
  }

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
      $('player-connect').textContent = 'Connected';
      setStatus(`Match started! You are ${label}.`);
      showFeedback(`Assigned ${label}.`, 'success');
      notifyHost({ type: 'player-connected', color: assignedColor });
      updateMoveUi();
      return;
    }

    // 2. Board state (either "Initial Board State:\n..." or raw Board.toString())
    const parsed = BoardView.parseBoardText(text, currentGame);
    if (parsed) {
      currentGame = parsed.game;
      lastBoardText = text;
      $('player-board').hidden = false;
      $('move-controls').hidden = false;
      $('player-board-state').textContent = text;
      if (boardView) {
        boardView.render(parsed.game, parsed.grid, currentTurn);
      }
      notifyHost({
        type: 'board-update',
        boardText: text,
        turn: currentTurn,
        summary: lastSummary,
      });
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
      notifyHost({ type: 'turn-update', turn: currentTurn });
      return;
    }

    // 4. Validation error from GameSession / CheckersGame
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
      notifyHost({ type: 'game-over', text });
      return;
    }

    // 6. Opponent left
    if (text.toLowerCase().includes('opponent left')) {
      showFeedback(text, 'error');
      setStatus(text, true);
      return;
    }

    // 7. Move format or move summary line
    if (text.startsWith('Move format:')) {
      showFeedback(text, 'info');
      return;
    }

    lastSummary = text;
    $('player-message').textContent = text;
    showFeedback(text, 'info');
  }

  function connect(url, game) {
    if (ws) {
      try { ws.close(); } catch (_) {}
      ws = null;
    }

    currentGame = game;
    $('player-connect').disabled = true;
    $('player-connect').textContent = 'Connecting…';
    setStatus(`Connecting to ${url}…`);

    try {
      ws = new WebSocket(url);
    } catch (err) {
      resetToDisconnected('Invalid WebSocket URL.', true);
      showFeedback(`Invalid WebSocket URL: ${err.message}`, 'error');
      return;
    }

    ws.addEventListener('open', () => {
      $('player-address').disabled = true;
      $('player-game').disabled = true;
      $('player-banner').hidden = false;
      $('player-identity').textContent = 'Connected — waiting for opponent…';
      setStatus(`Connected to ${url}. Waiting for a second player to join WsServer…`);
      showFeedback(`Connected to ${url}.`, 'success');
      notifyHost({ type: 'player-connected', color: null });
    });

    ws.addEventListener('message', event => {
      handleServerText(String(event.data || ''));
    });

    ws.addEventListener('error', () => {
      showFeedback('WebSocket error — make sure WsServer is running on port 8080.', 'error');
      setStatus('Connection error. Make sure WsServer is running on port 8080.', true);
    });

    ws.addEventListener('close', () => {
      if (ws) {
        resetToDisconnected('Disconnected from WsServer.', true);
        showFeedback('Disconnected from WsServer.', 'info');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const addressInput = $('player-address');
    const gameSelect = $('player-game');
    const connectBtn = $('player-connect');
    const form = $('player-form');
    const moveForm = $('move-controls');
    const moveInput = $('move-input');
    const leaveBtn = $('btn-leave-game');

    if (typeof BroadcastChannel !== 'undefined') {
      syncChannel = new BroadcastChannel(CHANNEL_NAME);
      syncChannel.addEventListener('message', event => {
        if (event.data && event.data.type === 'host-ping' && ws && ws.readyState === WebSocket.OPEN) {
          notifyHost({ type: 'player-connected', color: assignedColor });
          if (lastBoardText) {
            notifyHost({
              type: 'board-update',
              boardText: lastBoardText,
              turn: currentTurn,
              summary: lastSummary,
            });
          }
        }
      });
    }

    const params = new URLSearchParams(window.location.search);
    addressInput.value = params.get('ws') || 'ws://localhost:8080';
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

    moveForm.addEventListener('submit', e => {
      e.preventDefault();
      const cmd = moveInput.value.trim();
      if (!cmd) return;
      sendMoveCommand(cmd);
      moveInput.value = '';
    });

    leaveBtn.addEventListener('click', () => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try { ws.send('quit'); } catch (_) {}
        const old = ws;
        resetToDisconnected('You left the game.', false);
        try { old.close(); } catch (_) {}
        showFeedback('Left the game.', 'info');
      }
    });

    window.addEventListener('beforeunload', () => {
      notifyHost({ type: 'player-disconnected' });
    });
  });
})();
