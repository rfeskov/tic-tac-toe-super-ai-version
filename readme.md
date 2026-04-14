# Four-Player Infinite Tic-Tac-Toe with Ranking System

## 📖 Project Description
A lightweight, real-time web application that enables **four players** to play Tic-Tac-Toe on an **infinite 2D grid**. The game features live state synchronization, automatic win detection, and a persistent ranking system. Designed to run efficiently on a standard Linux server with minimal dependencies, it provides a smooth, browser-based multiplayer experience without requiring heavy frameworks or external services.

---

## 🏗️ Architecture
The application follows a **client-server model** with an authoritative backend and a reactive frontend:

```
┌─────────────────┐       WebSocket        ┌─────────────────┐
│   Browser 1-4   │ ◄────────────────────► │   Node.js Server │
│   (Vanilla JS)  │                        │   (Express + WS)  │
└─────────────────┘                        └────────┬──────────┘
                                                    │
                                                    ▼
                                            ┌─────────────────┐
                                            │   SQLite DB      │
                                            │ (Rankings/Stats) │
                                            └─────────────────┘
```

- **Server-Authoritative State:** All move validation, turn management, and win detection happen on the backend to prevent cheating and ensure consistency.
- **Real-Time Sync:** Socket.IO broadcasts board updates, turn changes, and ranking updates instantly to all connected players.
- **Persistent Storage:** SQLite stores player profiles, match history, and ranking scores. No external database server required.
- **Stateless Frontend:** The UI only renders what's visible in the viewport and fetches game state on-demand or via socket events.

---

## 🧠 Approach

### 🎮 Gameplay Mechanics
- **Infinite Board:** Implemented as a 2D coordinate plane `(x, y)`. Moves are stored as discrete coordinate points rather than a fixed matrix.
- **Turn-Based Multiplayer:** Players join a room and take turns in a fixed order (P1 → P2 → P3 → P4). "Simultaneous" refers to real-time session presence and live updates, not concurrent move placement.
- **Win Condition:** First player to align **5 marks** horizontally, vertically, or diagonally wins. (Adapted from Gomoku to prevent trivial wins on an unbounded grid.)
- **Draw Condition:** Board is considered drawn if a configurable move limit is reached without a winner, or if players agree to draw.

### 🌐 Infinite Grid Rendering
- **Viewport-Based Rendering:** Only grid cells within the browser's visible area + a small margin are drawn.
- **Coordinate Mapping:** Canvas/DOM elements are positioned using `(x * cellSize, y * cellSize)`. Panning/zooming adjusts the viewport offset.
- **Sparse Data Structure:** Moves are stored as an array/object of `{player, x, y}`. Rendering iterates only over existing moves, keeping performance O(1) relative to visible area.

### 📊 Ranking System
- **Point-Based Scoring:** 
  - Win: `+3` points
  - Draw: `+1` point
  - Loss: `0` points
- **Leaderboard:** Stored in SQLite, queryable via REST `/api/rankings`. Resets only on manual admin action or configurable season cycle.
- **Player Identity:** Simple nickname + session cookie. No login required to reduce complexity; stats are tied to nickname.

### 🐧 Linux Deployment
- Runs as a standard Node.js process.
- Easily daemonized via `systemd`, `pm2`, or Docker.
- Serves static files and WebSocket on a single port (e.g., `3000`).
- Can be reverse-proxied via Nginx for HTTPS and production hardening.

---

## 📁 Structure
```
four-player-ttt/
├── server/
│   ├── index.js           # Express server, Socket.IO setup, static serving
│   ├── gameManager.js     # Turn logic, move validation, win detection, room state
│   └── db.js              # SQLite initialization, ranking CRUD operations
├── client/
│   ├── index.html         # Main UI, canvas/grid container, socket client init
│   ├── style.css          # Responsive layout, player colors, UI states
│   └── script.js          # Frontend: viewport panning, rendering, input handling
├── data/
│   └── rankings.db        # Auto-generated SQLite database
├── package.json           # Dependencies & scripts
└── README.md              # Project documentation
```

---

## 🛠️ Tech Stack
| Layer          | Technology                          | Rationale |
|----------------|-------------------------------------|-----------|
| **Backend**    | Node.js + Express + Socket.IO       | Minimal, event-driven, excellent real-time support |
| **Database**   | SQLite (`better-sqlite3` or `sqlite3`) | Zero-config, file-based, ideal for lightweight Linux hosts |
| **Frontend**   | Vanilla JS, HTML5 Canvas, CSS3      | No build step, fast rendering, easy to maintain |
| **Deployment** | Linux (Ubuntu/Debian), systemd/pm2  | Native process management, auto-restart on failure |
| **Optional**   | Nginx (reverse proxy), Let's Encrypt | Production-ready HTTPS & load handling |

### 💡 Why This Stack?
- **Low Complexity:** No TypeScript, bundlers, or heavy ORM required. Direct file execution.
- **Linux Friendly:** Runs on any modern Linux distro with Node.js installed. SQLite requires no separate service.
- **Scalable for Purpose:** Handles 4+ concurrent players per room efficiently. Multiple rooms can be added later without architectural changes.

---

🚀 **Next Steps:** Clone, `npm install`, `npm start`, and open `http://<linux-ip>:3000` in four browser windows to play.