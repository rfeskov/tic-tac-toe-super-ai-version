const WIN_LENGTH = 5;
const MAX_MOVES = Number(process.env.MAX_MOVES || 300);
const MARKERS = ["X", "O", "A", "B"];

function keyFor(x, y) {
  return `${x},${y}`;
}

class GameRoom {
  constructor(id, players) {
    this.id = id;
    this.status = "active";
    this.turnIndex = 0;
    this.moves = new Map();
    this.moveCount = 0;
    this.winnerSessionId = null;
    this.winningLine = null;
    this.players = players.map((player, index) => ({
      ...player,
      marker: MARKERS[index]
    }));
  }

  currentPlayer() {
    return this.players[this.turnIndex];
  }

  toState() {
    return {
      roomId: this.id,
      status: this.status,
      turnSessionId: this.currentPlayer() ? this.currentPlayer().sessionId : null,
      players: this.players.map((p) => ({
        sessionId: p.sessionId,
        nickname: p.nickname,
        marker: p.marker,
        connected: p.connected
      })),
      moves: Array.from(this.moves.values()),
      winnerSessionId: this.winnerSessionId,
      winningLine: this.winningLine
    };
  }

  hasPlayer(sessionId) {
    return this.players.some((p) => p.sessionId === sessionId);
  }

  setPlayerConnection(sessionId, connected) {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (player) player.connected = connected;
  }

  makeMove(sessionId, x, y) {
    if (this.status !== "active") return { ok: false, reason: "Game already finished." };
    if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, reason: "Invalid coordinates." };

    const current = this.currentPlayer();
    if (!current || current.sessionId !== sessionId) return { ok: false, reason: "Not your turn." };

    const k = keyFor(x, y);
    if (this.moves.has(k)) return { ok: false, reason: "Cell is already occupied." };

    this.moves.set(k, { x, y, marker: current.marker, sessionId: current.sessionId });
    this.moveCount += 1;

    const winningLine = this.getWinningLine(x, y, current.marker);
    if (winningLine) {
      this.status = "finished";
      this.winnerSessionId = current.sessionId;
      this.winningLine = winningLine;
      return { ok: true, ended: true, winnerSessionId: current.sessionId, winningLine };
    }

    if (this.moveCount >= MAX_MOVES) {
      this.status = "finished";
      this.winnerSessionId = null;
      this.winningLine = null;
      return { ok: true, ended: true, winnerSessionId: null, draw: true };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    return { ok: true, ended: false };
  }

  getWinningLine(x, y, marker) {
    const dirs = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1]
    ];
    for (const [dx, dy] of dirs) {
      const backward = this.collectDir(x, y, -dx, -dy, marker).reverse();
      const forward = this.collectDir(x, y, dx, dy, marker);
      const fullLine = [...backward, { x, y }, ...forward];
      if (fullLine.length >= WIN_LENGTH) {
        const centerIndex = backward.length;
        const start = Math.max(0, Math.min(centerIndex, fullLine.length - WIN_LENGTH));
        return fullLine.slice(start, start + WIN_LENGTH);
      }
    }
    return null;
  }

  collectDir(x, y, dx, dy, marker) {
    const coords = [];
    let cx = x + dx;
    let cy = y + dy;
    while (this.moves.get(keyFor(cx, cy))?.marker === marker) {
      coords.push({ x: cx, y: cy });
      cx += dx;
      cy += dy;
    }
    return coords;
  }
}

class RoomManager {
  constructor() {
    this.waiting = [];
    this.rooms = new Map();
    this.roomCounter = 1;
  }

  enqueuePlayer(player) {
    if (this.waiting.some((p) => p.sessionId === player.sessionId)) return null;
    this.waiting.push(player);
    return this.tryCreateRoom();
  }

  removeFromQueue(sessionId) {
    this.waiting = this.waiting.filter((p) => p.sessionId !== sessionId);
  }

  tryCreateRoom() {
    if (this.waiting.length < 4) return null;
    const players = this.waiting.splice(0, 4);
    const id = `room-${this.roomCounter++}`;
    const room = new GameRoom(id, players);
    this.rooms.set(id, room);
    return room;
  }

  createRoom(players) {
    const id = `room-${this.roomCounter++}`;
    const room = new GameRoom(id, players);
    this.rooms.set(id, room);
    return room;
  }

  getRoomById(id) {
    return this.rooms.get(id);
  }

  findRoomBySession(sessionId) {
    for (const room of this.rooms.values()) {
      if (room.hasPlayer(sessionId)) return room;
    }
    return null;
  }

  removeRoom(roomId) {
    this.rooms.delete(roomId);
  }
}

module.exports = {
  RoomManager
};
