package GameLogi;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Verifies moves against the session's board, including the moving king's safety. */
public class ChessGame {
    public static final String WHITE = "White";
    public static final String BLACK = "Black";
    public static final String MOVE_FORMAT =
            "(fromCol) (fromRow) (toCol) (toRow) with an optional piece name, e.g. pw 4 6 4 4, "
            + "or move (piece) (toCol) (toRow). On promotion append q, rk, bs or kn (default q).";
    // Browsers send both squares. The terminal client sends just the destination.
    private static final String PROMOTION = "(?:\\s+(?<promotion>q|rk|bs|kn))?";
    private static final Pattern FROM_TO = Pattern.compile(
            "(?:move\\s+)?(?:(?<piece>[a-z]+)\\s+)?(?<fromCol>[0-7])\\s*(?<fromRow>[0-7])\\s*"
            + "(?<toCol>[0-7])\\s*(?<toRow>[0-7])" + PROMOTION);
    private static final Pattern TO = Pattern.compile(
            "(?:move\\s+)?(?<piece>[a-z]+)\\s+(?<toCol>[0-7])\\s+(?<toRow>[0-7])" + PROMOTION);

    private final Board board;
    private String turn = WHITE;
    private MoveResult ending;
    // Indexed by home row (Black/White), then rook side (queenside/kingside)
    private final boolean[][] castleRights = {{true, true}, {true, true}};
    private int enPassantRow = -1;
    private int enPassantCol = -1;

    public ChessGame() {
        this(new Board("chess"));
    }

    public ChessGame(Board board) {
        this.board = board;
    }

    public Board getBoard() {
        return board;
    }

    public String getTurn() {
        return turn;
    }

    public String getWinner() {
        return ending == null ? null : ending.getWinner();
    }

    public MoveResult move(String player, int fromRow, int fromCol, int toRow, int toCol) {
        return handleCommand(player, fromCol + " " + fromRow + " " + toCol + " " + toRow);
    }

    public MoveResult handleCommand(String player, String line) {
        if (ending != null) return error("The game is over.");
        if (!turn.equals(player)) return error("It is not your turn.");
        String input = line == null ? "" : line.trim().toLowerCase(Locale.ROOT);
        Matcher command = FROM_TO.matcher(input);
        boolean hasSource = command.matches();
        if (!hasSource) {
            command = TO.matcher(input);
            if (!command.matches()) return error("Invalid move. Format: " + MOVE_FORMAT);
        }

        String code = command.group("piece");
        String type = code == null ? null : pieceType(code);
        if (code != null && type == null) return error("Unknown piece '" + code + "'.");
        int toCol = Integer.parseInt(command.group("toCol"));
        int toRow = Integer.parseInt(command.group("toRow"));
        String promotion = command.group("promotion");

        Move move = null;
        if (hasSource) {
            int fromCol = Integer.parseInt(command.group("fromCol"));
            int fromRow = Integer.parseInt(command.group("fromRow"));
            Piece piece = board.getPiece(fromRow, fromCol);
            if (piece != null && player.equals(piece.getColor()) && (type == null || type.equals(piece.getType()))) {
                move = legalMove(fromRow, fromCol, toRow, toCol);
            }
        } else {
            for (int row = 0; row < Board.SIZE; row++) {
                for (int col = 0; col < Board.SIZE; col++) {
                    if (!isPiece(row, col, player, type)) continue;
                    Move candidate = legalMove(row, col, toRow, toCol);
                    if (candidate == null) continue;
                    if (move != null) return error("Ambiguous move. Specify the starting column and row.");
                    move = candidate;
                }
            }
        }
        if (move == null) return error("That piece cannot legally move to that square.");
        boolean promotes = move.piece.getType().equals("Pawn") && (toRow == 0 || toRow == 7);
        if (promotion != null && !promotes) return error("Only a pawn reaching its last rank can promote.");

        move.apply();
        updateRights(move);
        String promotedType = null;
        if (promotes) {
            promotedType = promotion == null ? "Queen" : pieceType(promotion);
            board.setPiece(toRow, toCol, new Piece(promotedType, player));
        }
        turn = opponent(player);
        boolean check = inCheck(turn);
        if (!hasLegalMove(turn)) {
            ending = check ? new MoveResult(true, "Checkmate! " + player + " wins.", turn, player)
                           : MoveResult.draw("Draw by stalemate.", turn);
            return ending;
        }
        String summary = player + " moved " + move.piece.getType()
                + (move.captured == null ? "" : " capturing " + move.captured.getType())
                + " to col " + toCol + ", row " + toRow
                + (promotedType == null ? "" : " (promoted to " + promotedType + ")") + ".";
        return new MoveResult(true, summary + (check ? " Check." : ""), turn, null);
    }

    private MoveResult error(String message) {
        return new MoveResult(false, message, turn, getWinner(), ending != null);
    }

    private static String pieceType(String code) {
        switch (code) {
            case "pw": case "p": case "pawn": return "Pawn";
            case "rk": case "r": case "rook": return "Rook";
            case "kn": case "n": case "knight": return "Knight";
            case "bs": case "b": case "bishop": return "Bishop";
            case "q": case "queen": return "Queen";
            case "k": case "king": return "King";
            default: return null;
        }
    }

    private static String opponent(String player) {
        return player.equals(WHITE) ? BLACK : WHITE;
    }

    private boolean isPiece(int row, int col, String color, String type) {
        Piece piece = board.getPiece(row, col);
        return piece != null && piece.getColor().equals(color) && piece.getType().equals(type);
    }

    // Callers supply an occupied source square and in-bounds coordinates.
    private Move legalMove(int row, int col, int toRow, int toCol) {
        Piece piece = board.getPiece(row, col);
        String color = piece.getColor();
        Piece target = board.getPiece(toRow, toCol);
        if (target != null && (color.equals(target.getColor()) || target.getType().equals("King"))) return null;

        int dr = toRow - row, dc = toCol - col;
        if (piece.getType().equals("Pawn")) {
            int forward = color.equals("White") ? -1 : 1;
            if (dc == 0) {
                if (target != null) return null;
                if (dr != forward && !(row == (forward == -1 ? 6 : 1) && dr == 2 * forward
                        && board.getPiece(row + forward, col) == null)) return null;
            } else {
                if (dr != forward || Math.abs(dc) != 1) return null;
                if (target == null && (toRow != enPassantRow || toCol != enPassantCol)) return null;
            }
        } else if (piece.getType().equals("King") && dr == 0 && Math.abs(dc) == 2) {
            if (!canCastle(row, col, toCol, color)) return null;
        } else if (!attacks(row, col, toRow, toCol)) {
            return null;
        }

        // Simulate the full move so pins, king captures of protected pieces and
        // discovered attacks after en passant are all tested on the resulting board.
        Move move = new Move(row, col, toRow, toCol);
        move.apply();
        boolean safe = !inCheck(color);
        move.undo();
        return safe ? move : null;
    }

    private boolean canCastle(int row, int col, int toCol, String color) {
        int homeRow = color.equals("White") ? 7 : 0;
        int side = toCol < col ? 0 : 1;
        int rookCol = side == 0 ? 0 : 7;
        if (row != homeRow || col != 4 || !castleRights[row / 7][side]
                || !isPiece(row, rookCol, color, "Rook") || !clearPath(row, col, row, rookCol)) return false;
        String enemy = opponent(color);
        return !isAttacked(row, col, enemy) && !isAttacked(row, (col + toCol) / 2, enemy);
    }

    private void updateRights(Move move) {
        if (move.piece.getType().equals("King")) {
            int side = move.piece.getColor().equals("White") ? 1 : 0;
            castleRights[side][0] = castleRights[side][1] = false;
        }
        // Leaving a rook's home corner or capturing there permanently loses that right.
        revokeCorner(move.row, move.col);
        revokeCorner(move.toRow, move.toCol);
        if (move.piece.getType().equals("Pawn") && Math.abs(move.row - move.toRow) == 2) {
            enPassantRow = (move.row + move.toRow) / 2;
            enPassantCol = move.col;
        } else {
            enPassantRow = enPassantCol = -1;
        }
    }

    private void revokeCorner(int row, int col) {
        if ((row == 0 || row == 7) && (col == 0 || col == 7)) {
            castleRights[row / 7][col / 7] = false;
        }
    }

    private boolean hasLegalMove(String color) {
        for (int row = 0; row < Board.SIZE; row++) {
            for (int col = 0; col < Board.SIZE; col++) {
                Piece piece = board.getPiece(row, col);
                if (piece == null || !color.equals(piece.getColor())) continue;
                for (int toRow = 0; toRow < Board.SIZE; toRow++) {
                    for (int toCol = 0; toCol < Board.SIZE; toCol++) {
                        if (legalMove(row, col, toRow, toCol) != null) return true;
                    }
                }
            }
        }
        return false;
    }

    private boolean inCheck(String color) {
        for (int row = 0; row < Board.SIZE; row++) {
            for (int col = 0; col < Board.SIZE; col++) {
                if (isPiece(row, col, color, "King")) return isAttacked(row, col, opponent(color));
            }
        }
        throw new IllegalStateException("Missing " + color + " king");
    }

    // Attack geometry is independent of whose turn it is or whether the attacker is pinned.
    private boolean isAttacked(int toRow, int toCol, String byColor) {
        for (int row = 0; row < Board.SIZE; row++) {
            for (int col = 0; col < Board.SIZE; col++) {
                Piece piece = board.getPiece(row, col);
                if (piece != null && piece.getColor().equals(byColor) && attacks(row, col, toRow, toCol)) return true;
            }
        }
        return false;
    }

    private boolean attacks(int row, int col, int toRow, int toCol) {
        int dr = Math.abs(toRow - row), dc = Math.abs(toCol - col);
        if (dr == 0 && dc == 0) return false;
        Piece piece = board.getPiece(row, col);
        switch (piece.getType()) {
            case "Pawn": return dc == 1 && toRow - row == (piece.getColor().equals("White") ? -1 : 1);
            case "Knight": return dr * dc == 2;
            case "King": return Math.max(dr, dc) == 1;
            case "Bishop": return dr == dc && clearPath(row, col, toRow, toCol);
            case "Rook": return (dr == 0 || dc == 0) && clearPath(row, col, toRow, toCol);
            case "Queen": return (dr == dc || dr == 0 || dc == 0) && clearPath(row, col, toRow, toCol);
            default: return false;
        }
    }

    private boolean clearPath(int row, int col, int toRow, int toCol) {
        int rowStep = Integer.signum(toRow - row), colStep = Integer.signum(toCol - col);
        row += rowStep;
        col += colStep;
        while (row != toRow || col != toCol) {
            if (board.getPiece(row, col) != null) return false;
            row += rowStep;
            col += colStep;
        }
        return true;
    }

    /** Stores exactly the squares needed to apply a move and reverse a trial move. */
    private class Move {
        final int row, col, toRow, toCol, captureRow;
        final Piece piece, captured;
        final boolean castles;

        Move(int row, int col, int toRow, int toCol) {
            this.row = row;
            this.col = col;
            this.toRow = toRow;
            this.toCol = toCol;
            piece = board.getPiece(row, col);
            boolean enPassant = piece.getType().equals("Pawn") && col != toCol && board.getPiece(toRow, toCol) == null;
            captureRow = enPassant ? row : toRow;
            captured = board.getPiece(captureRow, toCol);
            castles = piece.getType().equals("King") && Math.abs(toCol - col) == 2;
        }

        void apply() {
            board.clearSquare(row, col);
            board.clearSquare(captureRow, toCol);
            board.setPiece(toRow, toCol, piece);
            if (castles) moveRook(toCol < col ? 0 : 7, (col + toCol) / 2);
        }

        void undo() {
            if (castles) moveRook((col + toCol) / 2, toCol < col ? 0 : 7);
            board.clearSquare(toRow, toCol);
            board.setPiece(captureRow, toCol, captured);
            board.setPiece(row, col, piece);
        }

        private void moveRook(int fromCol, int destCol) {
            board.setPiece(row, destCol, board.getPiece(row, fromCol));
            board.clearSquare(row, fromCol);
        }
    }
}
