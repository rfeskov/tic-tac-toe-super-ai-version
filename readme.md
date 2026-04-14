# Four-Player Tic-Tac-Toe with Ranking System

## 📖 Project Description
A lightweight, real-time web-based Tic-Tac-Toe variant designed for **four simultaneous players**. The game adapts the classic 2-player format into a 4x4 grid where players take turns placing their unique markers. The first player to align **3 marks** horizontally, vertically, or diagonally wins. 

The application includes a **persistent ranking system** that tracks wins, losses, draws, and calculates a simple player rating. Matches are synchronized in real-time, and the ranking leaderboard is accessible from the main lobby. The app is optimized for straightforward deployment on any Linux server.

> *Note: "Simultaneous" refers to real-time multiplayer connectivity. Gameplay remains strictly turn-based to preserve fair play and deterministic state.*

## 🏗️ Architecture
The application follows a classic **client-server model** with real-time bidirectional communication:
- **Backend Server**: Handles HTTP requests (serving static assets), WebSocket connections, game matchmaking, turn management, and ranking persistence.
- **Game Engine**: Stateless logic module that validates moves, checks win/draw conditions, and emits state updates to connected clients.
- **Client UI**: Lightweight frontend that renders the board, listens for server events, and handles user input without external frameworks.
- **Storage Layer**: Flat JSON file or SQLite database (configurable) stores player profiles and match history for ranking calculations.
- **Linux Deployment**: Runs as a long-lived process managed by `systemd` or `PM2`. Optionally reverse-proxied via Nginx and containerized with Docker.

**Data Flow**:
`Browser → WebSocket Connect → Lobby (wait for 4) → Game Room → Real-time Sync → Win/Loss → Update Ranking → Return to Lobby`

## 🛠️ Approach
1. **Rule Adaptation**: Standard 3×3 Tic-Tac-Toe is too small for 4 players. A 4×4 board with a 3-in-a-row win condition balances gameplay length and strategic depth.
2. **Real-Time Sync**: Use `Socket.io` for low-latency, event-driven state broadcasting. Server-authoritative design prevents client-side cheating.
3. **Turn & Lobby Management**: Server queues incoming players. Once 4 join, a room is created, turn order is randomized, and the game begins.
4. **Ranking Logic**: Simple point-based system:
   - Win: `+15` points
   - Loss: `-8` points
   - Draw: `+3` points
   - Minimum rank: `0` (prevents negative scores)
   Stats are persisted per session/player name and updated atomically after each match.
5. **Keep It Simple**: No build steps, no heavy frameworks, no external auth. Player identity is session-based (localStorage + name input). Code is modular but flat for easy maintenance.
6. **Linux Ready**: Includes `systemd` service template and optional `docker-compose` for one-command deployment.

## 📁 Project Structure
```
four-player-ttt/
├── server/
│   ├── index.js          # Express + Socket.io server, HTTP & WS setup
│   ├── game.js           # Board logic, turn management, win/draw detection
│   ├── ranking.js        # Player stats, rating calc, persistence layer
│   └── package.json      # Backend dependencies
├── public/
│   ├── index.html        # Lobby + Game UI
│   ├── style.css         # Responsive grid & leaderboard styling
│   └── app.js            # Client-side Socket.io integration & UI renderer
├── data/
│   └── players.json      # Persistent ranking storage (gitignored)
├── deploy/
│   ├── ttt.service       # systemd unit file template
│   └── docker-compose.yml# Optional containerized setup
├── README.md             # This file
└── .gitignore
```

## 💻 Tech Stack
| Layer        | Technology                          | Reason |
|--------------|-------------------------------------|--------|
| **Backend**  | Node.js + Express.js                | Lightweight, mature, easy Linux deployment |
| **Real-Time**| Socket.io                           | Automatic fallbacks, room/namespace support, simple API |
| **Frontend** | Vanilla HTML5, CSS3, ES6 JavaScript | Zero build step, fast, highly maintainable |
| **Storage**  | `better-sqlite3` or native `fs` JSON| Embedded, zero-config, sufficient for lightweight rankings |
| **Process Mgmt** | `systemd` or `PM2`              | Native Linux service management, auto-restart on crash |
| **Deployment**   | Ubuntu/Debian, Nginx (optional), Docker (optional) | Standard, reproducible, production-ready |

---
📦 **Next Steps**: Clone, run `npm install` in `/server`, start with `node index.js`, and open `http://<linux-ip>:3000` on four browsers. Add to systemd or Docker for production.