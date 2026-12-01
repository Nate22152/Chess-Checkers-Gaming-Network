import GameLogi.Board;
import GameLogi.CheckersGame;
import GameLogi.ChessGame;
import GameLogi.MoveResult;
import java.io.*;
// deals with the game session and its states and actions

class GameSession implements Runnable
{
    private PlayerChannel p1, p2;
    private Board board;
    private CheckersGame checkers; // only set when the session is a checkers game
    private ChessGame chess;       // only set when the session is a chess game

    public GameSession(PlayerChannel p1, PlayerChannel p2, String gameType) {
        this.p1 = p1;
        this.p2 = p2;
        this.board = new Board(gameType);
        if (gameType.equalsIgnoreCase("checkers")) {
            this.checkers = new CheckersGame(board);
        } else {
            this.chess = new ChessGame(board);
        }
    }

    @Override
    public void run() {
        // Implement the game session logic here
            // provides the color of the pieces for each player
        try{
            p1.send("You are playing as White");
            p2.send("You are playing as Black");

            // Shows the initial board state to both players
            p1.send("Initial Board State:\n" + board);
            p2.send("Initial Board State:\n" + board);

            if (checkers != null) {
                runCheckers();
                
            }
            else
            {
                runChess();
            }
        } catch (IOException e) {
            System.out.println("Error in GameSession: " + e.getMessage());
        } finally {
            System.out.println("Removing Players");
            try { p1.close(); } catch (IOException e) { /* log */ }
            try { p2.close(); } catch (IOException e) { /* log */ }
            System.out.println("All player have been disconnected");
        }
    }

            //set the current player to player 1 (White)
            // chess Game Loop
    // Chess game loop: every move is verified by ChessGame before the board changes
    private void runChess() throws IOException
    {
        System.out.println(board);
        p1.send("Move format: " + ChessGame.MOVE_FORMAT);
        p2.send("Move format: " + ChessGame.MOVE_FORMAT);
        broadcast("Current Turn: " + chess.getTurn());

        while (true)
        {
            boolean whiteToMove = chess.getTurn().equals(ChessGame.WHITE);
            PlayerChannel currentIn = whiteToMove ? p1 : p2;
            String player = chess.getTurn();

            String move = currentIn.receive();
            if (move == null || move.trim().equalsIgnoreCase("quit")) {
                PlayerChannel otherPlayer = whiteToMove ? p2 : p1;
                try {
                    otherPlayer.send("Your opponent left the game. Returning to lobby...");
                } catch (IOException ignored) {}
                break;
            }

            MoveResult result = chess.handleCommand(player, move);
            if (!result.isValid()) {
                currentIn.send("Error: " + result.getMessage());
                continue;
            }

            broadcast(result.getMessage());
            broadcast(board.toString());
            if (result.isGameOver()) {
                broadcast("Game Over: " + result.getWinner() + " wins!");
                break;
            }
            broadcast("Current Turn: " + result.getNextTurn());
        }
    }


    // Checkers game loop: every move is verified by CheckersGame before the board changes
    private void runCheckers() throws IOException {
        System.out.println(board); // change to the ui later
        p1.send("Move format: " + CheckersGame.MOVE_FORMAT);
        p2.send("Move format: " + CheckersGame.MOVE_FORMAT);
        broadcast("Current Turn: " + checkers.getTurn());

        while (true) {
            // Only the player whose turn it is gets read from
            boolean whiteToMove = checkers.getTurn().equals(CheckersGame.WHITE);
            PlayerChannel currentIn = whiteToMove ? p1 : p2;
            String player = checkers.getTurn();

            String move = currentIn.receive();
            if (move == null || move.trim().equalsIgnoreCase("quit")) { // change to ui button or application exit
                PlayerChannel otherPlayer = whiteToMove ? p2 : p1;
                try {
                    otherPlayer.send("Your opponent left the game. Returning to lobby...");
                } catch (IOException ignored) {}
                break; // Break the loop; the finally block will close both sockets
            }

            MoveResult result = checkers.handleCommand(player, move);
            if (!result.isValid()) {
                // Invalid move: nothing changed, only the sender is told and they try again
                currentIn.send("Error: " + result.getMessage());
                continue;
            }

            // Valid move: reprint the updated board for both players and on the server console
            broadcast(result.getMessage());
            broadcast(board.toString());
            if (result.isGameOver()) {
                broadcast("Game Over: " + result.getWinner() + " wins!");
                break;
            }
            broadcast("Current Turn: " + result.getNextTurn());
        }
    }

    private void broadcast(String message){
        System.out.println(message);
        safeSend(p1, message);
        safeSend(p2, message);
    }
    
    private void safeSend(PlayerChannel channel, String message) { // handles a safe soft close of a disconnection
        try {
            channel.send(message);
        } catch (IOException e) {
            // The channel is dead. We ignore the error here.
            // The main loop will catch the null/disconnect on the next receive().
        }
    }
    
}
