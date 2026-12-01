# Chess-Checkers-Gaming-Network
This is a project that is associated with UTD CS 4390 Group 4 final project that is geared to using a server-client build.

## Repository layout

```text
src/
  main/java/          Java client, server, and game session
    GameLogi/         Board, pieces, and checkers rules
  test/java/          Checkers tests
ui/                   Browser host and player pages, styles, and scripts
```





## Browser UI

### Run locally with Docker Desktop

1. Start Docker Desktop.
2. From the repository root, run `docker compose up --build`.
3. Open [http://localhost:8081](http://localhost:8081), choose Chess or Checkers, and use the invite link to join with a second browser tab.
4. Stop the containers with `Ctrl+C`, then run `docker compose down` to remove them.

The browser UI is served on port 8081, while Nginx forwards its WebSocket connections to the Java server. To let another device on your local network join, open `http://<your-computer-LAN-IP>:8081` on that device and allow port 8081 through the computer's firewall if prompted. Both players must be able to reach the computer running Docker; this does not publish the game to the public internet.

The UI selects the WebSocket host from the page URL, so invite links work both on localhost and on a LAN address. The game server listens on port 8080 inside the Compose network.

## Code Updates
pull then "docker compose up --build -d"

## Move commands

Move actions should be in format of (**IT WILL NOT BE CASE SENSITIVE**)

    **move (Peice) (Col) (Row)**

Chess Ex:
    move rk 4 4

Checkers moves give the square the piece is on and the square it is going to (columns and rows are 0-7):

    **(Piece) (FromCol) (FromRow) (ToCol) (ToRow)**

Checkers Ex: 
    pw 0 5 1 4 

Chess Piece names:
    Pawn - **Pw**
    Rook - **Rk**
    Bishop - **Bs**
    Knight - **Kn**
    Queen - **Q**
    King - **K**

Checker Piece names:
    Pawn - **Pw**
    King - **K**
