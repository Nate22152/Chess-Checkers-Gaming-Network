package GameLogi;

// What the server gets back after asking the game logic to verify a move.
public class MoveResult
{
    private final boolean valid;
    private final String message;  // error text when invalid, short description when valid
    private final String nextTurn; // color of the player who moves next
    private final String winner;   // null for an ongoing game or a draw
    private final boolean gameOver;

    public MoveResult(boolean valid, String message, String nextTurn, String winner)
    {
        this(valid, message, nextTurn, winner, winner != null);
    }

    MoveResult(boolean valid, String message, String nextTurn, String winner, boolean gameOver)
    {
        this.valid = valid;
        this.message = message;
        this.nextTurn = nextTurn;
        this.winner = winner;
        this.gameOver = gameOver;
    }

    public static MoveResult draw(String message, String nextTurn)
    {
        return new MoveResult(true, message, nextTurn, null, true);
    }

    public boolean isValid()
    {
        return valid;
    }

    public String getMessage()
    {
        return message;
    }

    public String getNextTurn()
    {
        return nextTurn;
    }

    public String getWinner()
    {
        return winner;
    }

    public boolean isGameOver()
    {
        return gameOver;
    }
}
