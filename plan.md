# Development Plan

## Current Scope (Implemented)
- Real-time 4-player Tic-Tac-Toe on an effectively infinite board (server-authoritative game state).
- Matchmaking queue plus "play with bots" mode (1 human + 3 bots by default).
- Win detection for 5-in-a-row (horizontal, vertical, both diagonals).
- Rankings stored in SQLite (`better-sqlite3`) with win/draw/loss points.
- Persistent match history with replay payloads and in-client replay playback.
- Canvas-based board rendering with pan/zoom and winner-line highlighting.
- Deployment templates for Docker Compose, PM2, systemd, and Nginx reverse proxy.

## Verification Status
- Core multiplayer flow: completed manually.
- Bot flow and leaderboard exclusion for bot matches: completed manually.
- Match replay persistence and playback: completed manually.
- API checks (`/health`, `/api/rankings`, `/api/matches`): completed manually.
- Long-running soak and adversarial stress testing (4+ active clients): pending.

## Remaining Work / Next Iteration
1. Add repeatable automated tests for:
   - game rules and win detection,
   - ranking updates and draw handling,
   - replay serialization/deserialization,
   - socket event flow (join/start/move/end).
2. Add CI pipeline (lint + tests) to prevent regressions.
3. Improve bot quality (smarter move scoring instead of mostly local random selection).
4. Add optional match filters/search in history UI for faster replay lookup.
5. Final production hardening:
   - configure HTTPS and domain in Nginx,
   - set backup/retention policy for `data/rankings.db`,
   - add structured logs and basic uptime monitoring.