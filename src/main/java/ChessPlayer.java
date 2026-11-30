import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Converts basic algebraic chess input to the documented server protocol. */
public class ChessPlayer {
    private String color = "";
    private String currentTurn = "";
    private boolean pending = false;
    private boolean gameOver = false;

    private static final Pattern SHORT_MOVE = Pattern.compile("([nbrqk]?)([a-h][1-8])");
    private static final Pattern LONG_MOVE = Pattern.compile("move\\s+(pw|rk|bs|kn|q|k)\\s+([a-h][1-8])");
    private static final Pattern EXPLICIT_MOVE = Pattern.compile(
            "(?:move\\s+)?(?:pw|rk|bs|kn|q|k)(?:\\s+[0-7]){4}(?:\\s+(?:q|rk|bs|kn))?");

    public synchronized void handleServerMessage(String message) {
        String line = message.trim().toLowerCase(Locale.ROOT);
        if (line.equals("you are playing as white") || line.equals("you are playing as black")) {
            color = line.substring("you are playing as ".length());
            System.out.println("Enter a chess move: E4, D4, Nf3, Bc4, or move pw E4");
        } else if (line.equals("current turn: white") || line.equals("current turn: black")) {
            currentTurn = line.substring("current turn: ".length());
            pending = false;
        } else if (line.startsWith("error:")) {
            pending = false;
        } else if (line.startsWith("game over:") || line.startsWith("your opponent left")) {
            gameOver = true;
            pending = false;
        }
    }

    /** Returns the outgoing command, or null for invalid/unsupported input. */
    public synchronized String prepareMove(String input) {
        if (input == null) return null;
        String command = input.trim().toLowerCase(Locale.ROOT);
        if (command.equals("quit") || command.equals("over")) return "quit";
        if (gameOver) {
            System.out.println("The game has ended.");
            return null;
        }
        if (pending) {
            System.out.println("Wait for the server response.");
            return null;
        }
        if (color.isEmpty() || !color.equals(currentTurn)) {
            System.out.println("Wait for your turn.");
            return null;
        }

        if (EXPLICIT_MOVE.matcher(command).matches()) {
            pending = true;
            return command;
        }
        String piece;
        String square;
        Matcher shortMove = SHORT_MOVE.matcher(command);
        Matcher longMove = LONG_MOVE.matcher(command);
        if (shortMove.matches()) {
            piece = pieceCode(shortMove.group(1));
            square = shortMove.group(2);
        } else if (longMove.matches()) {
            piece = longMove.group(1);
            square = longMove.group(2);
        } else {
            System.out.println("Invalid input. Examples: E4, Nf3, Bc4, move pw D4.");
            System.out.println("To specify both squares, use e.g. kn 6 7 5 5. For promotion, append q, rk, bs or kn.");
            return null;
        }

        int col = square.charAt(0) - 'a';
        int row = 8 - Character.getNumericValue(square.charAt(1));
        pending = true;
        return "move " + piece + " " + col + " " + row;
    }

    private static String pieceCode(String letter) {
        switch (letter) {
            case "n": return "kn";
            case "b": return "bs";
            case "r": return "rk";
            case "q": return "q";
            case "k": return "k";
            default: return "pw";
        }
    }
}
