import java.net.InetSocketAddress;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.BlockingDeque;
import java.util.concurrent.LinkedBlockingDeque;

import org.java_websocket.*;
import org.java_websocket.handshake.*;
import org.java_websocket.server.WebSocketServer;

public class WsServer extends WebSocketServer{
    
    private final BlockingDeque<WebSocket> waitingPlayers = new LinkedBlockingDeque<>();
    private final Map<WebSocket, WsPlayerChannel> channels = new HashMap<>();

    public WsServer(int port)
    {
        super(new InetSocketAddress(port));
    }

    @Override 
    public void onStart()
    {
        System.out.println("WebSocket Server started on port " + getPort());
    }

    @Override 
    public void onOpen(WebSocket conn, ClientHandshake handshake)
    {
        System.out.println("New Socket connection from " + conn.getRemoteSocketAddress());
        channels.put(conn, new WsPlayerChannel(conn));
        waitingPlayers.add(conn);

        // If we have 2 players waiting, start a game!
        if (waitingPlayers.size() >= 2) {
            WebSocket ws1 = waitingPlayers.poll();
            WebSocket ws2 = waitingPlayers.poll();

            PlayerChannel p1 = channels.get(ws1);
            PlayerChannel p2 = channels.get(ws2);

            System.out.println("Starting a New Game Session (WebSocket)");
            GameSession gameSession = new GameSession(p1, p2, "checkers");
            new Thread(gameSession).start();
        }
    }

    @Override
    public void onMessage(WebSocket conn, String message) {
        WsPlayerChannel channel = channels.get(conn);
        if (channel != null) {
            channel.onMessage(message);
        }
    }

    @Override
    public void onClose(WebSocket conn, int code, String reason, boolean remote) {
        System.out.println("Connection closed: " + conn.getRemoteSocketAddress());
        WsPlayerChannel channel = channels.remove(conn);
        if (channel != null) {
            channel.onClose();
        }
        waitingPlayers.remove(conn); // in case they left while waiting
    }

    @Override
    public void onError(WebSocket conn, Exception ex) {
        System.out.println("WebSocket Error: " + ex.getMessage());
    }

    public static void main(String[] args) {
        WsServer server = new WsServer(8080); // Note: using 8080 instead of 5000
        server.start();
    }
}

