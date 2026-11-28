//This file is a socket wrapper to allow for TCP communication while sill using sockets
import java.net.*;
import java.io.*;

public class TcpPlayerChannel implements PlayerChannel 
{
    private final Socket s;
    private final BufferedReader in;
    private final PrintWriter out;
    
    public TcpPlayerChannel(Socket s) throws IOException {
        this.s = s;
        this.in = new BufferedReader(new InputStreamReader(s.getInputStream()));
        this.out = new PrintWriter(s.getOutputStream(), true);
    }
    
    public String receive() throws IOException { return in.readLine(); }
    public void send(String message) { out.println(message); }
    public void close() throws IOException { s.close(); }
}