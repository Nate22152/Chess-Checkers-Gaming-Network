import GameLogi.Board;
import GameLogi.CheckersGame;
import GameLogi.ChessGame;
import GameLogi.MoveResult;
import java.io.IOException;
import java.util.function.BiFunction;

/** Runs one authoritative game for a pair of TCP or WebSocket players. */
class GameSession implements Runnable {
    private final PlayerChannel white;
    private final PlayerChannel black;
    private final Board board;
    private final BiFunction<String, String, MoveResult> verifyMove;
    private final String moveFormat;
    private boolean finished;

    GameSession(PlayerChannel white, PlayerChannel black, String gameType) {
        this.white = white;
        this.black = black;
        board = new Board(gameType);
        if ("chess".equalsIgnoreCase(gameType)) {
            verifyMove = new ChessGame(board)::handleCommand;
            moveFormat = ChessGame.MOVE_FORMAT;
        } else {
            verifyMove = new CheckersGame(board)::handleCommand;
            moveFormat = CheckersGame.MOVE_FORMAT;
        }
    }

    @Override
    public void run() {
        try {
            white.send("You are playing as White");
            black.send("You are playing as Black");
            broadcast("Initial Board State:\n" + board);
            broadcast("Move format: " + moveFormat);
            broadcast("Current Turn: White");

            // Read both connections so an out-of-turn command is checked immediately.
            new Thread(() -> readMoves(black, "Black"), "game-black").start();
            readMoves(white, "White");
        } catch (IOException e) {
            finish();
        }
    }

    private void readMoves(PlayerChannel sender, String color) {
        try {
            String command;
            while ((command = sender.receive()) != null && !command.trim().equalsIgnoreCase("quit")) {
                if (!processMove(sender, color, command)) return;
            }
        } catch (IOException e) {
            // A broken connection ends the session just like a quit.
        } finally {
            playerLeft(sender);
        }
    }

    // Validate, update and publish under one lock so both clients see the same sequence.
    private synchronized boolean processMove(PlayerChannel sender, String color, String command) throws IOException {
        if (finished) return false;
        MoveResult result = verifyMove.apply(color, command);
        if (!result.isValid()) {
            sender.send("Error: " + result.getMessage());
            return true;
        }
        broadcast(result.getMessage());
        broadcast(board.toString());
        if (result.isGameOver()) {
            String winner = result.getWinner();
            broadcast("Game Over: " + (winner == null ? result.getMessage() : winner + " wins!"));
            finish();
            return false;
        }
        broadcast("Current Turn: " + result.getNextTurn());
        return true;
    }

    private void broadcast(String message) throws IOException {
        white.send(message);
        black.send(message);
    }

    private synchronized void playerLeft(PlayerChannel sender) {
        if (finished) return;
        PlayerChannel other = sender == white ? black : white;
        try {
            other.send("Your opponent left the game. Returning to lobby...");
        } catch (IOException ignored) {
            // The other player may already have disconnected as well.
        } finally {
            finish();
        }
    }

    private synchronized void finish() {
        if (finished) return;
        finished = true;
        try { white.close(); } catch (IOException ignored) {}
        try { black.close(); } catch (IOException ignored) {}
    }
}
