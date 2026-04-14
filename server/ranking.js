const fs = require("node:fs");
const path = require("node:path");

const POINTS = {
  win: 15,
  loss: -8,
  draw: 3
};

class RankingStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.players = {};
    this.ensureStorage();
    this.load();
  }

  ensureStorage() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify({ players: {} }, null, 2), "utf-8");
    }
  }

  load() {
    const raw = fs.readFileSync(this.filePath, "utf-8");
    const data = JSON.parse(raw);
    this.players = data.players || {};
  }

  save() {
    fs.writeFileSync(this.filePath, JSON.stringify({ players: this.players }, null, 2), "utf-8");
  }

  getOrCreate(name) {
    if (!this.players[name]) {
      this.players[name] = {
        name,
        points: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        matches: 0
      };
    }
    return this.players[name];
  }

  updateMatch({ winnerName, participantNames }) {
    const unique = [...new Set(participantNames)];
    const hasWinner = Boolean(winnerName);

    for (const name of unique) {
      const player = this.getOrCreate(name);
      player.matches += 1;

      if (!hasWinner) {
        player.draws += 1;
        player.points = Math.max(0, player.points + POINTS.draw);
        continue;
      }

      if (name === winnerName) {
        player.wins += 1;
        player.points = Math.max(0, player.points + POINTS.win);
      } else {
        player.losses += 1;
        player.points = Math.max(0, player.points + POINTS.loss);
      }
    }

    this.save();
    return this.getLeaderboard();
  }

  getLeaderboard(limit = 20) {
    return Object.values(this.players)
      .sort((a, b) => {
        if (b.points !== a.points) {
          return b.points - a.points;
        }
        if (b.wins !== a.wins) {
          return b.wins - a.wins;
        }
        return a.name.localeCompare(b.name);
      })
      .slice(0, limit);
  }
}

module.exports = {
  RankingStore
};
