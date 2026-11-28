import java.io.*;
import java.net.*;

public class Client 
{
    private Socket s = null;
    private BufferedReader consoleIn = null;   // reads data from the Keyboards
    private BufferedReader serverIn = null; // reads from server
    private PrintWriter serverOut = null; // sends data to the server 

    public Client(String address, int port)
    {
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
                if(line != null)
                {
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
        new Client("localhost", 5000);
    }
}
