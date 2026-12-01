package GameLogi;

// Server-side move verification for Chess.
// Orientation (matches Board.chessBoard):
//   Black starts on rows 0-1, pawns advance toward row 7.
//   White starts on rows 6-7, pawns advance toward row 0.
//   White moves first.
public class ChessGame
{
    public static final String WHITE = "White";
    public static final String BLACK = "Black";
    public static final String MOVE_FORMAT = "(piece) (fromCol) (fromRow) (toCol) (toRow), e.g. pw 4 6 4 4";

    private final Board board;
    private String turn = WHITE;
    private String winner = null;

    public ChessGame()
    {
        this(new Board("chess"));
    }

    public ChessGame(Board board)
    {
        this.board = board;
    }

    public Board getBoard()
    {
        return board;
    }

    public String getTurn()
    {
        return turn;
    }

    public String getWinner()
    {
        return winner;
    }

    // Parses a chess move command:
    //   pw 4 6 4 4  |  move rk 0 7 0 5  |  4 6 4 4
    public MoveResult handleCommand(String player, String line)
    {
        if (line == null || line.trim().isEmpty()) {
            return error("Empty move. Format: " + MOVE_FORMAT);
        }
        String trimmed = line.trim().toLowerCase();
        if (trimmed.startsWith("move ")) {
            trimmed = trimmed.substring(5).trim();
        }
        String[] tokens = trimmed.split("\\s+");
        String expectedType = null;
        String coords;

        if (tokens.length >= 2 && !tokens[0].matches("\\d+")) {
            expectedType = parsePieceType(tokens[0]);
            if (expectedType == null) {
                return error("Unknown piece '" + tokens[0] + "'. Use pw, rk, kn, bs, q, or k.");
            }
            StringBuilder sb = new StringBuilder();
            for (int i = 1; i < tokens.length; i++) {
                sb.append(tokens[i]);
            }
            coords = sb.toString();
        } else {
            coords = trimmed.replaceAll("\\s+", "");
        }

        if (!coords.matches("\\d{4}")) {
            return error("Could not read the positions. Format: " + MOVE_FORMAT);
        }

        int fromCol = coords.charAt(0) - '0';
        int fromRow = coords.charAt(1) - '0';
        int toCol = coords.charAt(2) - '0';
        int toRow = coords.charAt(3) - '0';

        if (expectedType != null && board.inBounds(fromRow, fromCol)) {
            Piece piece = board.getPiece(fromRow, fromCol);
            if (piece != null && !piece.getType().equalsIgnoreCase(expectedType)) {
                return error("The piece at " + describe(fromRow, fromCol) + " is a " + piece.getType() + ".");
            }
        }

        return move(player, fromRow, fromCol, toRow, toCol);
    }

    public MoveResult move(String player, int fromRow, int fromCol, int toRow, int toCol)
    {
        if (winner != null) {
            return error("The game is over. " + winner + " won.");
        }
        if (!turn.equals(player)) {
            return error("It is not your turn.");
        }
        if (!board.inBounds(fromRow, fromCol) || !board.inBounds(toRow, toCol)) {
            return error("Columns and rows must be between 0 and " + (Board.SIZE - 1) + ".");
        }
        if (fromRow == toRow && fromCol == toCol) {
            return error("Start and destination squares cannot be the same.");
        }

        Piece piece = board.getPiece(fromRow, fromCol);
        if (piece == null) {
            return error("There is no piece at " + describe(fromRow, fromCol) + ".");
        }
        if (!piece.getColor().equals(player)) {
            return error("The piece at " + describe(fromRow, fromCol) + " is not yours.");
        }

        Piece target = board.getPiece(toRow, toCol);
        if (target != null && target.getColor().equals(player)) {
            return error("You cannot capture your own piece at " + describe(toRow, toCol) + ".");
        }

        if (!isPseudoLegal(piece, fromRow, fromCol, toRow, toCol)) {
            return error("Illegal " + piece.getType() + " move to " + describe(toRow, toCol) + ".");
        }

        // Simulate move to ensure player does not leave their own King in check
        board.setPiece(toRow, toCol, piece);
        board.clearSquare(fromRow, fromCol);
        boolean leavesKingInCheck = isKingInCheck(player);
        if (leavesKingInCheck) {
            board.setPiece(fromRow, fromCol, piece);
            board.setPiece(toRow, toCol, target);
            return error("That move leaves your King in check.");
        }

        // Pawn promotion to Queen
        boolean promoted = false;
        if (piece.getType().equals("Pawn") && (toRow == 0 || toRow == Board.SIZE - 1)) {
            board.setPiece(toRow, toCol, new Piece("Queen", player));
            promoted = true;
        }

        String opponent = opponentOf(player);
        if (target != null && target.getType().equals("King")) {
            winner = player;
            turn = opponent;
            return new MoveResult(true, player + " captured the King and wins!", turn, winner);
        }

        turn = opponent;
        boolean opponentInCheck = isKingInCheck(opponent);
        boolean opponentHasMove = hasAnyLegalMove(opponent);

        if (!opponentHasMove) {
            if (opponentInCheck) {
                winner = player;
                return new MoveResult(true, "Checkmate! " + player + " wins!", turn, winner);
            } else {
                winner = "Draw";
                return new MoveResult(true, "Stalemate! The game is a draw.", turn, winner);
            }
        }

        String summary = player + " moved " + piece.getType()
                + (target != null ? " capturing " + target.getType() : "")
                + " to " + describe(toRow, toCol)
                + (promoted ? " (promoted to Queen)" : "")
                + (opponentInCheck ? " — Check!" : ".");
        return new MoveResult(true, summary, turn, null);
    }

    // ---- rules helpers ----

    private boolean isPseudoLegal(Piece piece, int r1, int c1, int r2, int c2)
    {
        int dr = r2 - r1;
        int dc = c2 - c1;
        int adr = Math.abs(dr);
        int adc = Math.abs(dc);
        Piece target = board.getPiece(r2, c2);

        switch (piece.getType()) {
            case "Pawn": {
                int dir = piece.getColor().equals(WHITE) ? -1 : 1;
                int startRow = piece.getColor().equals(WHITE) ? 6 : 1;
                if (dc == 0 && dr == dir && target == null) {
                    return true;
                }
                if (dc == 0 && r1 == startRow && dr == 2 * dir
                        && target == null && board.getPiece(r1 + dir, c1) == null) {
                    return true;
                }
                if (adc == 1 && dr == dir && target != null && !target.getColor().equals(piece.getColor())) {
                    return true;
                }
                return false;
            }
            case "Rook":
                return (dr == 0 || dc == 0) && isPathClear(r1, c1, r2, c2);
            case "Bishop":
                return (adr == adc) && isPathClear(r1, c1, r2, c2);
            case "Queen":
                return (dr == 0 || dc == 0 || adr == adc) && isPathClear(r1, c1, r2, c2);
            case "Knight":
                return (adr == 2 && adc == 1) || (adr == 1 && adc == 2);
            case "King":
                return adr <= 1 && adc <= 1;
            default:
                return false;
        }
    }

    private boolean isPathClear(int r1, int c1, int r2, int c2)
    {
        int stepR = Integer.signum(r2 - r1);
        int stepC = Integer.signum(c2 - c1);
        int r = r1 + stepR;
        int c = c1 + stepC;
        while (r != r2 || c != c2) {
            if (board.getPiece(r, c) != null) {
                return false;
            }
            r += stepR;
            c += stepC;
        }
        return true;
    }

    private boolean isKingInCheck(String player)
    {
        int kingR = -1, kingC = -1;
        for (int r = 0; r < Board.SIZE; r++) {
            for (int c = 0; c < Board.SIZE; c++) {
                Piece p = board.getPiece(r, c);
                if (p != null && p.getColor().equals(player) && p.getType().equals("King")) {
                    kingR = r;
                    kingC = c;
                    break;
                }
            }
        }
        if (kingR == -1) {
            return false;
        }
        String attacker = opponentOf(player);
        for (int r = 0; r < Board.SIZE; r++) {
            for (int c = 0; c < Board.SIZE; c++) {
                Piece p = board.getPiece(r, c);
                if (p != null && p.getColor().equals(attacker)) {
                    if (isPseudoLegal(p, r, c, kingR, kingC)) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    private boolean hasAnyLegalMove(String player)
    {
        for (int r1 = 0; r1 < Board.SIZE; r1++) {
            for (int c1 = 0; c1 < Board.SIZE; c1++) {
                Piece p = board.getPiece(r1, c1);
                if (p == null || !p.getColor().equals(player)) continue;
                for (int r2 = 0; r2 < Board.SIZE; r2++) {
                    for (int c2 = 0; c2 < Board.SIZE; c2++) {
                        if (r1 == r2 && c1 == c2) continue;
                        Piece target = board.getPiece(r2, c2);
                        if (target != null && target.getColor().equals(player)) continue;
                        if (!isPseudoLegal(p, r1, c1, r2, c2)) continue;
                        board.setPiece(r2, c2, p);
                        board.clearSquare(r1, c1);
                        boolean inCheck = isKingInCheck(player);
                        board.setPiece(r1, c1, p);
                        board.setPiece(r2, c2, target);
                        if (!inCheck) {
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    private static String parsePieceType(String code)
    {
        switch (code) {
            case "pw": case "p": case "pawn": return "Pawn";
            case "rk": case "r": case "rook": return "Rook";
            case "kn": case "n": case "knight": return "Knight";
            case "bs": case "b": case "bishop": return "Bishop";
            case "q":  case "queen": return "Queen";
            case "k":  case "king": return "King";
            default: return null;
        }
    }

    private MoveResult error(String message)
    {
        return new MoveResult(false, message, turn, winner);
    }

    private static String describe(int row, int col)
    {
        return "col " + col + ", row " + row;
    }

    private static String opponentOf(String player)
    {
        return player.equals(WHITE) ? BLACK : WHITE;
    }
}
