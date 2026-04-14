# Four-Player Infinite Tic-Tac-Toe

Real-time browser game for up to 4 players on an effectively infinite board.  
The Node.js server is authoritative, synchronization runs over Socket.IO, rankings and match history are stored in SQLite, and finished matches can be replayed from saved move data.

## Features
- 4-player queue matchmaking with server-side turn enforcement.
- "Play with bots" mode for instant matches.
- Infinite-grid gameplay with 5-in-a-row win condition.
- Canvas renderer with pan/zoom navigation.
- Persistent leaderboard (`win +3`, `draw +1`, `loss +0`).
- Match history with replay payloads and replay controls in the UI.
- Winner announcement and winning-line highlight after game end.

## Architecture
```
Browser clients (HTML/CSS/JS + Canvas)
        <-> Socket.IO / HTTP
Node.js server (Express + game manager + ranking DB adapter)
        <-> better-sqlite3
SQLite database (players, matches, replay data)
```

Key points:
- Game state is in memory and validated on the server.
- Rankings and replay-enabled match history are persisted.
- Bot matches are excluded from ranking updates by design.

## API and Realtime Events
HTTP endpoints:
- `GET /health`
- `GET /api/rankings`
- `GET /api/matches`

Important Socket.IO events:
- Lobby/session: `session:init`, `session:ready`, `lobby:joinQueue`, `lobby:playWithBots`, `lobby:queue`
- Game flow: `game:start`, `game:move`, `game:update`, `game:end`
- Data sync: `rankings:get`, `rankings:update`, `matches:get`, `matches:update`
- Errors: `error:message`

## Local Run
Prerequisites:
- Node.js 20+ recommended
- npm

```bash
npm install
npm start
```

Open `http://localhost:3000`.

Environment variables:
- `PORT` (default: `3000`)
- `MAX_MOVES` (default: `300`) for draw cap

## Data Storage
- SQLite file: `data/rankings.db` (auto-created on first run)
- Tables:
  - `players`
  - `matches`
  - `match_replays`

Reset local database:
```bash
rm -f data/rankings.db data/rankings.db-shm data/rankings.db-wal
```

## Deployment Templates
- `deploy/docker-compose.yml` - simple containerized run.
- `deploy/ecosystem.config.cjs` - PM2 process config.
- `deploy/ttt.service` - systemd unit file.
- `deploy/nginx.conf` - reverse proxy config for websockets.

## Project Structure
```
tic-tac/
├── client/
│   ├── index.html
│   ├── script.js
│   └── style.css
├── deploy/
│   ├── docker-compose.yml
│   ├── ecosystem.config.cjs
│   ├── nginx.conf
│   └── ttt.service
├── server/
│   ├── db.js
│   ├── gameManager.js
│   └── index.js
├── data/                 # runtime SQLite files
├── package.json
├── plan.md
└── readme.md
```