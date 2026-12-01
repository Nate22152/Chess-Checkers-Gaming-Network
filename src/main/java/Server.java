/*
This is  a console based server that host. this is protype 
*/

import java.io.*;
import java.net.*;

public class Server
{   
    //initialize the server socket and input stream
    private ServerSocket ss; 
    // constructor with port
    public Server(int port) throws IOException
    {
        ss = new ServerSocket(port);
        System.out.println("Server started on port: " + port);
    }

    public void start() throws IOException {
        start("checkers");
    }

    public void start(String gameType) throws IOException
    {
        while(true)
        {
            try{
                System.out.println("Waiting for a client ...");

                Socket s1 = ss.accept();
                System.out.println("Client 1 accepted" );
                
                System.out.println("Waiting for a second client ...");

                Socket s2 = ss.accept();
                System.out.println("Client 2 accepted");
                

                PlayerChannel p1 = new TcpPlayerChannel(s1);
                PlayerChannel p2 = new TcpPlayerChannel(s2);

                // takes input from the client socket
                System.out.println("Starting a New Game Session");
                GameSession gameSession = new GameSession(p1, p2, gameType);
                new Thread(gameSession).start();

                System.out.println("Game has ended, Starting new lobby");
            }
            catch(Exception e)
            {
                System.out.println("Error in Server Loop" + e.getMessage());
                e.printStackTrace();
                break;
            }
            finally 
            {
                // This ALWAYS runs, even if an exception happens
                System.out.println("SERVER LOOP RESET: Ready for the next pair.");
            }
        }
        
    }

    // we are never getting a job fellas
    public static void main(String[] args)
{
    try
    {
        Server checkersServer = new Server(5000);
        Server chessServer = new Server(5001);

        Thread chessThread = new Thread(() ->
        {
            try
            {
                chessServer.start("chess");
            }
            catch (IOException e)
            {
                e.printStackTrace();
            }
        }, "chess-server");
        chessThread.start();
        checkersServer.start();
    }
    catch (IOException e)
    {
        e.printStackTrace();
    }
}
}
