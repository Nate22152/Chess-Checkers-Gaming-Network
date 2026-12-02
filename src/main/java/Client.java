import java.io.*;
import java.net.*;

public class Client 
{
    private Socket s = null;
    private BufferedReader consoleIn = null;   // reads data from the Keyboards
    private BufferedReader serverIn = null; // reads from server
    private PrintWriter serverOut = null; // sends data to the server 
    private ChessPlayer chessPlayer = null;
    public Client(String address, int port)
    {
        this(address, port, false);
    }

    public Client(String address, int port, boolean isChess)
    {
    if (isChess)
    {
        chessPlayer = new ChessPlayer();
    }
        // establish a connection
        try
        {
            s = new Socket(address, port);
            System.out.println("Connected");

            // takes input from terminal
            consoleIn = new BufferedReader(new InputStreamReader(System.in));

            serverIn = new BufferedReader(new InputStreamReader(s.getInputStream()));

            // sends output to the socket
            serverOut = new PrintWriter(s.getOutputStream(), true);
        }
        catch(IOException i)
        {
            System.out.println("Connection Error: "+ i.getMessage());
            return;
        }

        //separated thread that listens form server
        Thread listenerThread = new Thread( () ->
        {
            try{
                String serverMessage; 
                //keep reading till the server closes
                while((serverMessage = serverIn.readLine()) != null)
                {
                    System.out.println(serverMessage);

                    // Process chess server messages
                    if (chessPlayer != null)
                    {
                        chessPlayer.handleServerMessage(serverMessage);
                    }
                }
            }catch(IOException e)
            {
                System.out.println("Disconnected From Server");
            }
        });
        listenerThread.start();
        
        //main thread for the client to send to server
        try{
            String line = "";
            while(!line.equalsIgnoreCase("over") && !line.equalsIgnoreCase("quit"))
            {
                line = consoleIn.readLine();
                if (line == null)
                {
                    break;
                }

                if (chessPlayer != null)
                {
                    // Process chess player input
                    String move = chessPlayer.prepareMove(line);

                    if (move != null)
                    {
                        serverOut.println(move);
                    }
                }
                else
                {
                    // Original client behavior
                    serverOut.println(line);
                }
            }
        }
        catch(IOException e)
        {
            System.out.println(e);
        }

        //clean up for game end
        finally
        {
            try{ if(s != null) s.close();}
            catch(IOException e){ System.out.println(e);}
        }

    }

    public static void main(String[] args)
{
    boolean isChess = args.length > 0
        && args[0].equalsIgnoreCase("--chess");

    int port = isChess ? 5001 : 5000;

    new Client("localhost", port, isChess);
}
}
