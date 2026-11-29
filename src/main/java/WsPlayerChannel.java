import org.java_websocket.WebSocket;
import java.io.IOException;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;

public class WsPlayerChannel implements PlayerChannel {
    private final WebSocket conn;
    private final BlockingQueue<String> inbox = new LinkedBlockingQueue<>(); // we use block queue as WS are pushed messages whenever
    private static final String EOF = "___EOF___";

    public WsPlayerChannel(WebSocket conn)
    {
        this.conn = conn;
    }

        // This is called by the WsServer when a message arrives from the browser
    public void onMessage(String message)
    {
        inbox.offer(message);
    }

     // This is called by the WsServer when the browser disconnects
    public void onClose() {
        inbox.offer(EOF);
    }

    @Override 
    public String receive() throws IOException    
    {
        try{
            String msg = inbox.take(); // blocks untill the message is ready
            return EOF.equals(msg) ? null : msg;
        } catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
            throw new IOException("interrupted", e);
        }
    }

    @Override 
    public void send(String msg) throws IOException // sends a message through an open socket only
    {
        if(!conn.isOpen())
        {
            throw new IOException("WebSocket is closed");
        }
        conn.send(msg);
    }

    @Override 
    public void close() throws IOException
    {
        conn.close();
    }

}