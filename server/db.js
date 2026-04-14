const fs = require("node:fs");
const path = require("node:path");
const Database = require("better-sqlite3");

class RankingDB {
  constructor(dbPath) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new Database(dbPath);
    this.init();
    this.upsertPlayerStmt = this.db.prepare(
      "INSERT INTO players (nickname, points, wins, losses, draws, matches) VALUES (?, 0, 0, 0, 0, 0) ON CONFLICT(nickname) DO NOTHING"
    );
    this.matchStmt = this.db.prepare("INSERT INTO matches (room_id, winner_nickname, finished_at) VALUES (?, ?, CURRENT_TIMESTAMP)");
    this.matchReplayStmt = this.db.prepare("INSERT OR REPLACE INTO match_replays (match_id, replay_json) VALUES (?, ?)");
    this.playerUpdateStmt = this.db.prepare(
      "UPDATE players SET points = ?, wins = ?, losses = ?, draws = ?, matches = ? WHERE nickname = ?"
    );
    this.playerGetStmt = this.db.prepare("SELECT * FROM players WHERE nickname = ?");
    this.recentMatchesStmt = this.db.prepare(`
      SELECT m.id, m.room_id, m.winner_nickname, m.finished_at, mr.replay_json
      FROM matches m
      LEFT JOIN match_replays mr ON mr.match_id = m.id
      ORDER BY m.id DESC
      LIMIT ?
    `);
  }

  init() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS players (
        nickname TEXT PRIMARY KEY,
        points INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        matches INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_id TEXT NOT NULL,
        winner_nickname TEXT,
        finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS match_replays (
        match_id INTEGER PRIMARY KEY,
        replay_json TEXT NOT NULL,
        FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE
      );
    `);
  }

  ensurePlayer(nickname) {
    this.upsertPlayerStmt.run(nickname);
  }

  applyMatchResult(roomId, nicknames, winnerNickname, replayData = null) {
    const uniqueNames = [...new Set(nicknames)];
    let matchId = null;
    const tx = this.db.transaction(() => {
      for (const nickname of uniqueNames) {
        this.ensurePlayer(nickname);
      }
      const result = this.matchStmt.run(roomId, winnerNickname || null);
      matchId = result.lastInsertRowid;
      if (replayData && matchId !== null) {
        this.matchReplayStmt.run(matchId, JSON.stringify(replayData));
      }

      for (const nickname of uniqueNames) {
        const player = this.playerGetStmt.get(nickname);
        const isWinner = Boolean(winnerNickname) && nickname === winnerNickname;
        const isDraw = !winnerNickname;
        const next = {
          points: player.points + (isWinner ? 3 : isDraw ? 1 : 0),
          wins: player.wins + (isWinner ? 1 : 0),
          losses: player.losses + (!isWinner && !isDraw ? 1 : 0),
          draws: player.draws + (isDraw ? 1 : 0),
          matches: player.matches + 1
        };
        this.playerUpdateStmt.run(next.points, next.wins, next.losses, next.draws, next.matches, nickname);
      }
    });

    tx();
    return {
      rankings: this.getRankings(),
      matchId
    };
  }

  getRankings(limit = 50) {
    return this.db
      .prepare(
        "SELECT nickname, points, wins, losses, draws, matches FROM players ORDER BY points DESC, wins DESC, matches ASC, nickname ASC LIMIT ?"
      )
      .all(limit);
  }

  getRecentMatches(limit = 20) {
    return this.recentMatchesStmt.all(limit).map((row) => ({
      id: row.id,
      roomId: row.room_id,
      winnerNickname: row.winner_nickname,
      finishedAt: row.finished_at,
      replay: row.replay_json ? JSON.parse(row.replay_json) : null
    }));
  }
}

module.exports = {
  RankingDB
};
