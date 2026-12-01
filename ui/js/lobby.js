// Manages the host lobby page, WebSocket connection to WsServer, player slots,
// and interactive gameplay for the host (who automatically joins as a player).
const LobbyController = (() => {
  // Shorthand DOM lookup helper and game/server configuration
  const $ = id => document.getElementById(id);
  const gameLabels = { chess: 'Chess', checkers: 'Checkers' };
  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsHost = window.location.host || 'localhost:8080';
  const WS_URL = `${wsProtocol}//${wsHost}/ws`;

  // Active session state for the host player
  let ws = null;              // Live WebSocket connection to WsServer
  let currentGame = 'checkers';
  let assignedColor = null;   // Server-assigned color: 'White' | 'Black' | null
  let currentTurn = '';       // Whose turn it currently is ('White' | 'Black' | '')
  let boardView = null;       // Interactive 8x8 board controller from boardView.js

  // Builds the invite URL for Player 2 with the selected game and WebSocket address
  function resolvePlayerUrl(game) {
    const query = `?game=${encodeURIComponent(game)}&ws=${encodeURIComponent(WS_URL)}`;
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      return new URL(`player.html${query}`, window.location.href).href;
    }
    return `player.html${query}`;
  }

  // Updates the status line below the invite link (highlights errors when isError is true)
  function setHostStatus(text, isError = false) {
    const el = $('host-status');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('connection-error', isError);
  }

  // Hides the lobby header and invite form once the match starts; restores them if disconnected
  function setHostInGameView(inGame) {
    const header = $('host-lobby-header');
    const inviteBox = $('host-invite-box');
    if (header) header.hidden = inGame;
    if (inviteBox) inviteBox.hidden = inGame;
  }

  // Updates a player card (1 or 2) with connected/waiting styles, status label, and name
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

  // Updates turn hint text and syncs clickable squares on the board
  function updateMoveUi() {
    const isMyTurn = Boolean(assignedColor && currentTurn === assignedColor);

    const hintEl = $('host-move-hint');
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

  // Sends a click-generated move command (e.g., "pw 4 6 4 4") to WsServer / GameSession
  function sendMoveCommand(command) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      showFeedback('Not connected to WsServer.', 'error');
      return;
    }
    const trimmed = (command || '').trim();
    if (!trimmed) return;
    ws.send(trimmed);
  }

  // Clears match state and restores the connection/invite section
  function resetLobbyUi() {
    assignedColor = null;
    currentTurn = '';
    setHostInGameView(false);
    renderSlot(1, false, 'Waiting…', 'Player 1');
    renderSlot(2, false, 'Waiting…', 'Player 2');

    const boardSection = $('host-board');
    if (boardSection) boardSection.hidden = true;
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
      ws = null; // Clear reference first so the close handler doesn't treat this as unexpected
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

      setHostInGameView(true);
      setHostStatus(`Match started! You are playing as ${assignedColor}.`);
      showFeedback(`Both players connected — you are ${assignedColor}.`, 'success');
      updateMoveUi();
      return;
    }

    // 2. ASCII board update — parse into an 8x8 grid and render the interactive board
    const parsed = BoardView.parseBoardText(text, currentGame);
    if (parsed) {
      currentGame = parsed.game;
      setHostInGameView(true);
      const boardSection = $('host-board');
      if (boardSection) boardSection.hidden = false;
      const preEl = $('host-position');
      if (preEl) preEl.textContent = text;
      if (boardView) {
        boardView.render(parsed.game, parsed.grid, currentTurn);
      }
      return;
    }

    // 3. Turn update — switches active turn label and click permissions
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

    // 6. Opponent disconnected or quit mid-game — restore connection status view
    if (text.toLowerCase().includes('opponent left')) {
      showFeedback(text, 'error');
      setHostInGameView(false);
      setHostStatus(text, true);
      renderSlot(assignedColor === 'White' ? 2 : 1, false, 'Disconnected');
      const boardSection = $('host-board');
      if (boardSection) boardSection.hidden = true;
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

  // Opens a WebSocket to WsServer with ?game=chess|checkers so the host joins as Player 1
  function connectAsHostPlayer(game) {
    disconnectHost(true);
    currentGame = game;
    const wsUrl = `${WS_URL}/?game=${encodeURIComponent(game)}`;
    setHostStatus(`Connecting to ${wsUrl} as Player 1…`);

    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      setHostStatus(`Could not connect to ${wsUrl}.`, true);
      showFeedback(`WebSocket error: ${err.message}`, 'error');
      return;
    }

    // Socket opened: mark host as connected in Player 1 slot while waiting for Player 2
    ws.addEventListener('open', () => {
      renderSlot(1, true, 'Connected', 'Player 1 (You)');
      renderSlot(2, false, 'Waiting…', 'Player 2');
      setHostStatus(`Connected as Player 1 (You) for ${gameLabels[game] || game}. Waiting for Player 2…`);
      showFeedback(`Hosted ${gameLabels[game] || game} and joined automatically as Player 1.`, 'success');
    });

    // Forward every incoming server message to the text protocol handler
    ws.addEventListener('message', event => {
      handleServerText(String(event.data || ''));
    });

    // Connection failure (e.g., WsServer is not running)
    ws.addEventListener('error', () => {
      setHostInGameView(false);
      setHostStatus('Connection error — make sure WsServer is running on port 8080.', true);
      showFeedback(`Could not reach WsServer on ${WS_URL}.`, 'error');
    });

    // Unexpected close from the server side — return to connection status view
    ws.addEventListener('close', () => {
      if (ws) {
        ws = null;
        assignedColor = null;
        currentTurn = '';
        setHostInGameView(false);
        setHostStatus('Connection lost — disconnected from WsServer.', true);
        renderSlot(1, false, 'Disconnected', 'Player 1');
        renderSlot(2, false, 'Waiting…', 'Player 2');
        const boardSection = $('host-board');
        if (boardSection) boardSection.hidden = true;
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

  // Wires up the interactive board, buttons, and GameRouter listeners once DOM loads
  function init() {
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

      const playerUrl = resolvePlayerUrl(game);
      const addressInput = $('host-address');
      if (addressInput) addressInput.value = playerUrl;

      const openBtn = $('btn-open-player');
      if (openBtn) openBtn.href = playerUrl;

      connectAsHostPlayer(game);
    });

    // Cleanly disconnect if the host closes or reloads the browser tab
    window.addEventListener('beforeunload', () => {
      disconnectHost(true);
    });
  }

  return { init };
})();
