import GameLogi.Board;
import GameLogi.ChessGame;
import GameLogi.MoveResult;
import GameLogi.Piece;

// Plain Java regression tests for commands sent by the browser and terminal clients.
public class ChessTest {
    private final Board board;
    private final ChessGame game;

    private ChessTest(Board board) {
        this.board = board;
        this.game = new ChessGame(board);
    }

    public static void main(String[] args) {
        ordinaryMoves();
        kingSafetyAndAmbiguousMoves();
        castling();
        enPassant();
        promotionAndGameEnd();
        System.out.println("Chess move verification tests passed.");
    }

    private static void ordinaryMoves() {
        ChessTest test = new ChessTest(new Board("chess"));
        test.reject("Black", "pw 4 1 4 3");
        for (String bad : new String[] {"pw 2 7 2 5", "rk 0 7 0 4", "bs 2 7 5 4",
                "pw 4 6 5 5", "kn 1 7 2 6", "pw 0 1 0 2", "k 8 7 8 6", "move pw"}) {
            test.reject("White", bad);
        }
        test.play("move PW 4 4");             // Destination-only terminal command: e4.
        test.play("pw 3 1 3 3");              // Browser command: d7-d5.
        test.play("pw 4 4 3 3");              // exd5 captures the black pawn.
        require(test.board.getPiece(3, 3).getSymbol() == 'P', "Pawn capture");
        test.play("move kn 5 2");             // Nf6.
        test.play("bs 5 7 1 3");              // Bb5+, unblocking the f1 bishop mattered.
        test.reject("Black", "pw 0 1 0 2");   // Black must answer the check.
        test.play("pw 2 1 2 2");              // c6 blocks it.
    }

    private static void kingSafetyAndAmbiguousMoves() {
        ChessTest test = position("Ke1", "Nb1", "Nf1", "ka8");
        test.reject("White", "move kn 3 6");  // Both knights can reach d2.
        test.play("kn 1 7 3 6");              // Specifying b1 resolves it.
        require(test.board.getPiece(7, 5).getSymbol() == 'N', "Other knight stayed on f1");

        test = position("Ke1", "Ne2", "Nb1", "re8", "ka8");
        test.reject("White", "kn 4 6 2 5");   // The knight on e2 is pinned.
        test.play("move kn 2 5");             // Only b1 can legally move to c3.
        require(test.board.getPiece(7, 1) == null, "Used the only legal origin");
    }

    private static void castling() {
        ChessTest test = position("Ke1", "Rh1", "ka8", "rf8");
        test.reject("White", "k 4 7 6 7");    // f1 is attacked.

        test = position("Ke1", "Rh1", "ka8");
        test.play("k 4 7 6 7");
        require(test.board.getPiece(7, 5).getSymbol() == 'R'
                && test.board.getPiece(7, 6).getSymbol() == 'K'
                && test.board.getPiece(7, 7) == null, "Castling moves both pieces");

        test = position("Ke1", "Rh1", "kb8");
        test.play("rk 7 7 7 6");
        test.play("k 1 0 0 0");
        test.play("rk 7 6 7 7");
        test.play("k 0 0 1 0");
        test.reject("White", "k 4 7 6 7");    // Returning the rook does not restore the right.
    }

    private static ChessTest enPassantOpening() {
        ChessTest test = new ChessTest(new Board("chess"));
        test.play("pw 4 6 4 4");
        test.play("pw 0 1 0 2");
        test.play("pw 4 4 4 3");
        test.play("pw 3 1 3 3");
        return test;
    }

    private static void enPassant() {
        ChessTest test = enPassantOpening();
        test.reject("White", "pw 4 3 5 2");
        test.play("pw 4 3 3 2");
        require(test.board.getPiece(3, 3) == null
                && test.board.getPiece(2, 3).getSymbol() == 'P', "En passant capture");

        test = enPassantOpening();
        test.play("pw 0 6 0 5");
        test.play("pw 0 2 0 3");
        test.reject("White", "pw 4 3 3 2");   // The capture expired.

        test = position("Kh5", "Pg5", "Pb2", "ra5", "pf7", "ka8");
        test.play("pw 1 6 1 5");
        test.play("pw 5 1 5 3");
        test.reject("White", "pw 6 3 5 2");   // Removing both rank-five pawns exposes Kh5.
    }

    private static void promotionAndGameEnd() {
        ChessTest test = position("Kh1", "Pa7", "kh8");
        test.play("pw 0 1 0 0");
        require(test.board.getPiece(0, 0).getSymbol() == 'Q', "Default promotion");
        test = position("Kh1", "Pa7", "kh8");
        test.reject("White", "pw 0 1 0 0 k");
        test.play("pw 0 1 0 0 kn");
        require(test.board.getPiece(0, 0).getSymbol() == 'N', "Requested underpromotion");

        test = new ChessTest(new Board("chess"));
        test.play("move pw 5 5");
        test.play("move pw 4 3");
        test.play("move pw 6 4");
        MoveResult mate = test.play("move q 7 4");
        require(mate.isGameOver() && "Black".equals(mate.getWinner()), "Fool's mate");
        test.reject("White", "k 4 7 5 6");

        test = position("Kc6", "Qc7", "ka8");
        MoveResult draw = test.play("q 2 1 1 2");
        require(draw.isGameOver() && draw.getWinner() == null, "Stalemate");
        test.reject("Black", "k 0 0 0 1");
    }

    // A piece symbol followed by an algebraic square, e.g. Ke1 for White's king on e1.
    private static ChessTest position(String... pieces) {
        Board board = new Board("chess");
        for (int row = 0; row < Board.SIZE; row++) {
            for (int col = 0; col < Board.SIZE; col++) board.clearSquare(row, col);
        }
        String[] types = {"King", "Queen", "Rook", "Bishop", "Knight", "Pawn"};
        for (String placement : pieces) {
            char symbol = placement.charAt(0);
            String type = types["KQRBNP".indexOf(Character.toUpperCase(symbol))];
            String color = Character.isUpperCase(symbol) ? "White" : "Black";
            board.setPiece('8' - placement.charAt(2), placement.charAt(1) - 'a', new Piece(type, color));
        }
        return new ChessTest(board);
    }

    private MoveResult play(String command) {
        MoveResult result = game.handleCommand(game.getTurn(), command);
        require(result.isValid(), command + " rejected: " + result.getMessage());
        return result;
    }

    private void reject(String player, String command) {
        String before = board.toString();
        String turn = game.getTurn();
        MoveResult result = game.handleCommand(player, command);
        require(!result.isValid(), "Accepted invalid command: " + command);
        require(before.equals(board.toString()) && turn.equals(game.getTurn()), "Reject mutated state: " + command);
    }

    private static void require(boolean condition, String description) {
        if (!condition) throw new AssertionError(description);
    }
}
