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

    public void start() throws IOException
    {
        while(true)
        {
            System.out.println("Waiting for a client ...");

            PlayerChannel p1 = new TcpPlayerChannel(ss.accept());
            System.out.println("Client 1 accepted" );
            
            System.out.println("Waiting for a second client ...");

            PlayerChannel p2 = new TcpPlayerChannel(ss.accept());
            System.out.println("Client 2 accepted");
            
            // takes input from the client socket
            System.out.println("Starting a New Game Session");
            String gameType = "checkers"; // test case 
            GameSession gameSession = new GameSession(p1, p2, gameType);
            new Thread(gameSession).start();
        }
        
    }

    public static void main(String[] args) {
        try {
            new Server(5000).start();
        } catch (IOException e) {
            e.printStackTrace();
        }
    }
}