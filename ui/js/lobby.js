
const LobbyController = (() => {
  const $ = id => document.getElementById(id);
  const gameLabels = { chess: 'Chess', checkers: 'Checkers' };
  const WS_URL = 'ws://localhost:8080';

  // Active session state for the lobbies
  let ws = null;              
  let currentGame = 'checkers';
  let assignedColor = null;   
  let currentTurn = '';       
  let boardView = null;       

  //Creates an invite link for the player to join the game
  function resolvePlayerUrl(game) {
    const query = `?game=${encodeURIComponent(game)}&ws=${encodeURIComponent(WS_URL)}`;
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return new URL(`player.html${query}`, window.location.href).href;
    }
    return `player.html${query}`;
  }

  function setHostStatus(text, isError = false) {
    const el = $('host-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('connection-error', isError);
  }

 
  function renderSlot(slotNum, connected, statusText, nameText) {
    const slot = $(`slot-p${slotNum}`);
    const dot = $(`dot-p${slotNum}`);
    const label = $(`status-label-p${slotNum}`);
    const nameEl = $(`name-p${slotNum}`);
    if (!slot) return;

    slot.classList.toggle('player-slot--connected', connected);
    slot.classList.toggle('player-slot--waiting', !connected);
    if (dot) dot.className = `status-dot status-dot--${connected ? 'connected' : 'waiting'}`;
    if (label) {
      label.textContent = statusText || (connected ? 'Connected' : 'Waiting…');
      label.className = `status-label status-label--${connected ? 'connected' : 'waiting'}`;
    }
    if (nameEl && nameText) {
      nameEl.textContent = nameText;
    }
  }

  // Enables/disables move input and board clicks depending on whether it is the host's turn
  function updateMoveUi() {
    const moveInput = $('host-move-input');
    const moveBtn = $('btn-host-send-move');
    const isMyTurn = Boolean(assignedColor && currentTurn === assignedColor);

    if (moveInput) moveInput.disabled = !isMyTurn;
    if (moveBtn) moveBtn.disabled = !isMyTurn;

    // display turn-specific instructions below the board
    const hintEl = $('host-move-hint');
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

  // Sends a plain-text move command to WsServer / GameSession
  function sendMoveCommand(command) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showFeedback('Not connected to WsServer.', 'error');
      return;
    }
    const trimmed = (command || '').trim();
    if (!trimmed) return;
    ws.send(trimmed);
  }

  // Clears match state and hides the board/moves when leaving or resetting the lobby
  function resetLobbyUi() {
    assignedColor = null;
    currentTurn = '';
    renderSlot(1, false, 'Waiting…', 'Player 1');
    renderSlot(2, false, 'Waiting…', 'Player 2');

    const boardSection = $('host-board');
    if (boardSection) boardSection.hidden = true;
    const moveForm = $('host-move-controls');
    if (moveForm) moveForm.hidden = true;
    const winnerEl = $('host-winner');
    if (winnerEl) winnerEl.hidden = true;
    const msgEl = $('host-message');
    if (msgEl) msgEl.textContent = '';
    const turnEl = $('host-turn');
    if (turnEl) turnEl.textContent = '';
  }

  // Closes the host's WebSocket connection (optionally sending "quit" first) and resets UI
  function disconnectHost(sendQuit = false) {
    if (ws) {
      const old = ws;
      ws = null; 
      if (sendQuit && old.readyState === WebSocket.OPEN) {
        try { old.send('quit'); } catch (_) {}
      }
      try { old.close(); } catch (_) {}
    }
    resetLobbyUi();
  }

  // Parses plain-text messages streamed from GameSession.java through WsServer
  function handleServerText(rawText) {
    const text = (rawText || '').trim();
    if (!text) return;

    // 1. Color assignment — indicates both players are connected and GameSession has started
    const colorMatch = text.match(/You are playing as (White|Black)/i);
    if (colorMatch) {
      assignedColor = colorMatch[1].charAt(0).toUpperCase() + colorMatch[1].slice(1).toLowerCase();
      const hostIsP1 = assignedColor === 'White';

      renderSlot(1, true, 'Connected', hostIsP1 ? 'Player 1 (You)' : 'Player 1');
      renderSlot(2, true, 'Connected', hostIsP1 ? 'Player 2' : 'Player 2 (You)');

      setHostStatus(`Match started! You are playing as ${assignedColor}.`);
      showFeedback(`Both players connected — you are ${assignedColor}.`, 'success');
      updateMoveUi();
      return;
    }

    // 2. ASCII board update — parse into an 8x8 grid and render the interactive board
    const parsed = BoardView.parseBoardText(text, currentGame);
    if (parsed) {
      currentGame = parsed.game;
      const boardSection = $('host-board');
      if (boardSection) boardSection.hidden = false;
      const moveForm = $('host-move-controls');
      if (moveForm) moveForm.hidden = false;
      const preEl = $('host-position');
      if (preEl) preEl.textContent = text;
      if (boardView) {
        boardView.render(parsed.game, parsed.grid, currentTurn);
      }
      return;
    }

    // 3. Turn update — switches active turn label and click/input permissions
    const turnMatch = text.match(/^Current Turn:\s*(White|Black)/i);
    if (turnMatch) {
      currentTurn = turnMatch[1].charAt(0).toUpperCase() + turnMatch[1].slice(1).toLowerCase();
      const turnEl = $('host-turn');
      if (turnEl) {
        turnEl.textContent = (currentTurn === assignedColor)
          ? `Your Turn (${currentTurn})`
          : `Opponent's Turn (${currentTurn})`;
      }
      updateMoveUi();
      return;
    }

    // 4. Server-side move validation error
    if (text.startsWith('Error:')) {
      showFeedback(text, 'error');
      return;
    }

    // 5. Match conclusion — show winner banner and lock further moves
    if (text.startsWith('Game Over:')) {
      currentTurn = '';
      const winnerEl = $('host-winner');
      if (winnerEl) {
        winnerEl.textContent = text;
        winnerEl.hidden = false;
      }
      const turnEl = $('host-turn');
      if (turnEl) turnEl.textContent = 'Match Complete';
      showFeedback(text, 'success');
      updateMoveUi();
      return;
    }

    // 6. Opponent disconnected or quit mid-game
    if (text.toLowerCase().includes('opponent left')) {
      showFeedback(text, 'error');
      setHostStatus(text, true);
      renderSlot(assignedColor === 'White' ? 2 : 1, false, 'Disconnected');
      return;
    }

    // 7. Move format help line — log silently as info
    if (text.startsWith('Move format:')) {
      showFeedback(text, 'info');
      return;
    }

    // Fallback: move summary or general status text from the server
    const msgEl = $('host-message');
    if (msgEl) msgEl.textContent = text;
    showFeedback(text, 'info');
  }

  // Opens a WebSocket to WsServer so the host automatically takes the first player slot
  function connectAsHostPlayer(game) {
    disconnectHost(true);
    currentGame = game;
    setHostStatus(`Connecting to ${WS_URL} as Player 1…`);

    try {
      ws = new WebSocket(WS_URL);
    } catch (err) {
      setHostStatus(`Could not connect to ${WS_URL}.`, true);
      showFeedback(`WebSocket error: ${err.message}`, 'error');
      return;
    }

    // Socket opened: mark host as connected in Player 1 slot while waiting for Player 2
    ws.addEventListener('open', () => {
      renderSlot(1, true, 'Connected', 'Player 1 (You)');
      renderSlot(2, false, 'Waiting…', 'Player 2');
      setHostStatus(`Connected to ${WS_URL} as Player 1 (You). Waiting for Player 2 to join…`);
      showFeedback('Hosted game and joined automatically as Player 1.', 'success');
    });

    // Forward every incoming server message to the text protocol handler
    ws.addEventListener('message', event => {
      handleServerText(String(event.data || ''));
    });

    // Connection failure (e.g., WsServer is not running)
    ws.addEventListener('error', () => {
      setHostStatus('Connection error — make sure WsServer is running on port 8080.', true);
      showFeedback('Could not reach WsServer on ws://localhost:8080.', 'error');
    });

    // Unexpected close from the server side
    ws.addEventListener('close', () => {
      if (ws) {
        ws = null;
        assignedColor = null;
        currentTurn = '';
        setHostStatus('Disconnected from WsServer.', true);
        renderSlot(1, false, 'Disconnected', 'Player 1');
        renderSlot(2, false, 'Waiting…', 'Player 2');
        updateMoveUi();
        showFeedback('Disconnected from WsServer.', 'info');
      }
    });
  }

  // Applies Chess or Checkers heading styles and piece avatar icons to the lobby
  function applyGameVisuals(game) {
    const heading = $('lobby-game-name');
    if (heading) {
      heading.textContent = gameLabels[game] || game;
      heading.className = `lobby-header--${game}`;
    }
    const icons = game === 'chess' ? ['♔', '♚'] : ['⚪', '⚫'];
    icons.forEach((icon, index) => {
      const avatar = $(`avatar-p${index + 1}`);
      if (avatar) {
        avatar.className = `player-avatar player-avatar--${game}`;
        avatar.textContent = icon;
      }
    });
  }

  // Wires up the interactive board, buttons, move form, and GameRouter listeners once DOM loads
  function init() {
    // Initialize clickable board for the host player
    boardView = BoardView.create({
      container: $('host-board-grid'),
      interactive: true,
      getPlayerColor: () => assignedColor,
      onMoveCommand: cmd => sendMoveCommand(cmd),
    });

    // Return to main menu and close active WebSocket session
    const backBtn = $('btn-back-menu');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        disconnectHost(true);
        GameRouter.goHome();
      });
    }

    // Allow manual text move submission in addition to clicking squares
    const moveForm = $('host-move-controls');
    const moveInput = $('host-move-input');
    if (moveForm && moveInput) {
      moveForm.addEventListener('submit', e => {
        e.preventDefault();
        const cmd = moveInput.value.trim();
        if (!cmd) return;
        sendMoveCommand(cmd);
        moveInput.value = '';
      });
    }

    // Copy the Player 2 invite link to the clipboard
    const copyBtn = $('btn-copy-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const input = $('host-address');
        if (!input || !input.value) return;
        try {
          await navigator.clipboard.writeText(input.value);
          showFeedback('Player 2 link copied to clipboard.', 'success');
        } catch (_) {
          input.select();
          showFeedback('Link selected — press Ctrl+C to copy.', 'info');
        }
      });
    }

    // Triggered when the user clicks "Host Chess" or "Host Checkers" on the main menu
    GameRouter.on('gameSelected', game => {
      applyGameVisuals(game);

      // Populate shareable invite link and "Open Player 2 Tab" button
      const playerUrl = resolvePlayerUrl(game);
      const addressInput = $('host-address');
      if (addressInput) addressInput.value = playerUrl;

      const openBtn = $('btn-open-player');
      if (openBtn) openBtn.href = playerUrl;

      connectAsHostPlayer(game);
    });

    // Disconnect if the host closes or reloads the browser tab
    window.addEventListener('beforeunload', () => {
      disconnectHost(true);
    });
  }

  return { init };
})();
