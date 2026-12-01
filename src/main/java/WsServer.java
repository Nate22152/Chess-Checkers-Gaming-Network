import java.net.InetSocketAddress;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.BlockingDeque;
import java.util.concurrent.LinkedBlockingDeque;

import org.java_websocket.*;
import org.java_websocket.handshake.*;
import org.java_websocket.server.WebSocketServer;

public class WsServer extends WebSocketServer{
    
    private final BlockingDeque<WebSocket> waitingCheckers = new LinkedBlockingDeque<>();
    private final BlockingDeque<WebSocket> waitingChess = new LinkedBlockingDeque<>();
    private final Map<WebSocket, WsPlayerChannel> channels = new HashMap<>();

    public WsServer(int port)
    {
        super(new InetSocketAddress(port));
    }

    // Extracts ?game=chess or ?game=checkers from the WebSocket handshake path (defaults to checkers)
    private String parseGameType(ClientHandshake handshake)
    {
        if (handshake != null && handshake.getResourceDescriptor() != null) {
            String desc = handshake.getResourceDescriptor().toLowerCase();
            if (desc.contains("game=chess")) {
                return "chess";
            }
        }
        return "checkers";
    }

    @Override 
    public void onStart()
    {
        System.out.println("WebSocket Server started on port " + getPort());
    }

    @Override 
    public void onOpen(WebSocket conn, ClientHandshake handshake)
    {
        String gameType = parseGameType(handshake);
        System.out.println("New Socket connection from " + conn.getRemoteSocketAddress() + " (" + gameType + ")");
        channels.put(conn, new WsPlayerChannel(conn));

        BlockingDeque<WebSocket> queue = gameType.equals("chess") ? waitingChess : waitingCheckers;
        queue.add(conn);

        // If we have 2 players waiting for the same game, start a session!
        if (queue.size() >= 2) {
            WebSocket ws1 = queue.poll();
            WebSocket ws2 = queue.poll();

            PlayerChannel p1 = channels.get(ws1);
            PlayerChannel p2 = channels.get(ws2);

            System.out.println("Starting a New Game Session (WebSocket - " + gameType + ")");
            GameSession gameSession = new GameSession(p1, p2, gameType);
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
        waitingCheckers.remove(conn); // in case they left while waiting
        waitingChess.remove(conn);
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

