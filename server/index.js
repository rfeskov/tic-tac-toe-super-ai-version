const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const express = require("express");
const { Server } = require("socket.io");
const { RoomManager } = require("./gameManager");
const { RankingDB } = require("./db");

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = path.resolve(__dirname, "..");
const CLIENT_DIR = path.join(ROOT_DIR, "client");
const DB_PATH = path.join(ROOT_DIR, "data", "rankings.db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const roomManager = new RoomManager();
const rankingDb = new RankingDB(DB_PATH);

const sessions = new Map();
const socketToSession = new Map();
const sessionToSocket = new Map();
const roomBotTimers = new Map();

function sanitizeNickname(input) {
  if (typeof input !== "string") return null;
  const value = input.trim().slice(0, 24);
  return value || null;
}

function emitQueueState() {
  io.emit("lobby:queue", { count: roomManager.waiting.length });
}

function emitRankings(socket = null) {
  const payload = { rankings: rankingDb.getRankings() };
  if (socket) {
    socket.emit("rankings:update", payload);
  } else {
    io.emit("rankings:update", payload);
  }
}

function emitMatches(socket = null) {
  const payload = { matches: rankingDb.getRecentMatches() };
  if (socket) {
    socket.emit("matches:update", payload);
  } else {
    io.emit("matches:update", payload);
  }
}

function clearRoomBotTimer(roomId) {
  const timerId = roomBotTimers.get(roomId);
  if (timerId) {
    clearTimeout(timerId);
    roomBotTimers.delete(roomId);
  }
}

function isBotSession(sessionId) {
  return String(sessionId).startsWith("bot:");
}

function pickBotMove(room) {
  const occupied = new Set(Array.from(room.moves.values()).map((m) => `${m.x},${m.y}`));
  if (occupied.size === 0) return { x: 0, y: 0 };

  const candidates = [];
  for (const move of room.moves.values()) {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const x = move.x + dx;
        const y = move.y + dy;
        const key = `${x},${y}`;
        if (!occupied.has(key)) {
          candidates.push({ x, y });
        }
      }
    }
  }

  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  let radius = 2;
  while (radius < 200) {
    const x = Math.floor(Math.random() * radius * 2) - radius;
    const y = Math.floor(Math.random() * radius * 2) - radius;
    if (!occupied.has(`${x},${y}`)) return { x, y };
    radius += 1;
  }
  return { x: Math.floor(Math.random() * 200) - 100, y: Math.floor(Math.random() * 200) - 100 };
}

function maybeRunBotTurn(room) {
  if (!room || room.status !== "active") return;
  const current = room.currentPlayer();
  if (!current || !isBotSession(current.sessionId)) return;

  clearRoomBotTimer(room.id);
  const timerId = setTimeout(() => {
    if (room.status !== "active") return;
    const botMove = pickBotMove(room);
    const outcome = room.makeMove(current.sessionId, botMove.x, botMove.y);
    if (!outcome.ok) {
      maybeRunBotTurn(room);
      return;
    }
    io.to(room.id).emit("game:update", room.toState());
    if (outcome.ended) {
      finishRoom(room, outcome.winnerSessionId || null);
    } else {
      maybeRunBotTurn(room);
    }
  }, 550);
  roomBotTimers.set(room.id, timerId);
}

function finishRoom(room, winnerSessionId = null) {
  clearRoomBotTimer(room.id);
  const hasBots = room.players.some((p) => isBotSession(p.sessionId));
  const winner = room.players.find((p) => p.sessionId === winnerSessionId) || null;
  const replayData = {
    players: room.players.map((p) => ({ sessionId: p.sessionId, nickname: p.nickname, marker: p.marker })),
    moves: Array.from(room.moves.values()),
    winnerSessionId: winner ? winner.sessionId : null,
    winnerNickname: winner ? winner.nickname : null,
    winningLine: room.winningLine || null
  };
  const result = hasBots
    ? { rankings: rankingDb.getRankings(), matchId: null }
    : rankingDb.applyMatchResult(
        room.id,
        room.players.filter((p) => !isBotSession(p.sessionId)).map((p) => p.nickname),
        winner && !isBotSession(winner.sessionId) ? winner.nickname : null,
        replayData
      );
  const { rankings, matchId } = result;

  io.to(room.id).emit("game:end", {
    matchId,
    roomId: room.id,
    winnerSessionId: winner ? winner.sessionId : null,
    winnerNickname: winner ? winner.nickname : null,
    winningLine: room.winningLine || null,
    rankings,
    replay: replayData
  });

  for (const player of room.players) {
    const currentSocketId = sessionToSocket.get(player.sessionId);
    if (currentSocketId) {
      const sock = io.sockets.sockets.get(currentSocketId);
      if (sock) {
        sock.leave(room.id);
        sock.join("lobby");
      }
    }
    const session = sessions.get(player.sessionId);
    if (session) session.roomId = null;
  }
  roomManager.removeRoom(room.id);
  emitQueueState();
  emitRankings();
  emitMatches();
}

function startRoom(room) {
  for (const player of room.players) {
    const socketId = sessionToSocket.get(player.sessionId);
    if (socketId) {
      const sock = io.sockets.sockets.get(socketId);
      if (sock) {
        sock.leave("lobby");
        sock.join(room.id);
      }
    }
    const session = sessions.get(player.sessionId);
    if (session) session.roomId = room.id;
  }
  io.to(room.id).emit("game:start", room.toState());
  maybeRunBotTurn(room);
}

app.use(express.static(CLIENT_DIR));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/api/rankings", (_req, res) => res.json({ rankings: rankingDb.getRankings() }));
app.get("/api/matches", (_req, res) => res.json({ matches: rankingDb.getRecentMatches() }));
app.get("*", (_req, res) => res.sendFile(path.join(CLIENT_DIR, "index.html")));

io.on("connection", (socket) => {
  socket.join("lobby");
  emitQueueState();
  emitRankings(socket);
  emitMatches(socket);

  socket.on("session:init", ({ sessionId, nickname }) => {
    const safeNickname = sanitizeNickname(nickname);
    if (!safeNickname) {
      socket.emit("error:message", { message: "Nickname is required." });
      return;
    }
    const safeSessionId = typeof sessionId === "string" && sessionId ? sessionId : crypto.randomUUID();

    let session = sessions.get(safeSessionId);
    if (!session) {
      session = { sessionId: safeSessionId, nickname: safeNickname, roomId: null, connected: true };
      sessions.set(safeSessionId, session);
    } else {
      session.nickname = safeNickname;
      session.connected = true;
    }

    if (sessionToSocket.has(safeSessionId)) {
      const oldSocketId = sessionToSocket.get(safeSessionId);
      const oldSocket = io.sockets.sockets.get(oldSocketId);
      if (oldSocket && oldSocket.id !== socket.id) {
        oldSocket.disconnect(true);
      }
    }

    socketToSession.set(socket.id, safeSessionId);
    sessionToSocket.set(safeSessionId, socket.id);
    rankingDb.ensurePlayer(safeNickname);

    const activeRoom = roomManager.findRoomBySession(safeSessionId);
    if (activeRoom) {
      activeRoom.setPlayerConnection(safeSessionId, true);
      socket.leave("lobby");
      socket.join(activeRoom.id);
      socket.emit("session:ready", { sessionId: safeSessionId, nickname: safeNickname, roomId: activeRoom.id });
      socket.emit("game:update", activeRoom.toState());
    } else {
      socket.emit("session:ready", { sessionId: safeSessionId, nickname: safeNickname, roomId: null });
    }
  });

  socket.on("lobby:joinQueue", () => {
    const sessionId = socketToSession.get(socket.id);
    if (!sessionId) return socket.emit("error:message", { message: "Initialize session first." });

    const session = sessions.get(sessionId);
    if (!session) return;
    if (session.roomId) return socket.emit("error:message", { message: "Already in a room." });

    const room = roomManager.enqueuePlayer({
      sessionId,
      nickname: session.nickname,
      connected: true
    });
    emitQueueState();
    if (room) startRoom(room);
  });

  socket.on("lobby:playWithBots", ({ botCount } = {}) => {
    const sessionId = socketToSession.get(socket.id);
    if (!sessionId) return socket.emit("error:message", { message: "Initialize session first." });
    const session = sessions.get(sessionId);
    if (!session) return;
    if (session.roomId) return socket.emit("error:message", { message: "Already in a room." });

    const safeBotCount = Math.max(1, Math.min(3, Number.isInteger(botCount) ? botCount : 3));
    const players = [{ sessionId, nickname: session.nickname, connected: true }];
    for (let i = 1; i <= safeBotCount; i += 1) {
      players.push({
        sessionId: `bot:${Date.now()}:${i}:${Math.floor(Math.random() * 10000)}`,
        nickname: `Bot ${i}`,
        connected: true
      });
    }
    while (players.length < 4) {
      const idx = players.length;
      players.push({
        sessionId: `bot:${Date.now()}:${idx}:${Math.floor(Math.random() * 10000)}`,
        nickname: `Bot ${idx}`,
        connected: true
      });
    }

    const room = roomManager.createRoom(players);
    session.roomId = room.id;
    socket.leave("lobby");
    socket.join(room.id);
    startRoom(room);
  });

  socket.on("game:move", ({ x, y }) => {
    const sessionId = socketToSession.get(socket.id);
    if (!sessionId) return;
    const room = roomManager.findRoomBySession(sessionId);
    if (!room || room.status !== "active") return;

    const outcome = room.makeMove(sessionId, x, y);
    if (!outcome.ok) {
      socket.emit("error:message", { message: outcome.reason });
      return;
    }

    io.to(room.id).emit("game:update", room.toState());
    if (outcome.ended) {
      finishRoom(room, outcome.winnerSessionId || null);
    } else {
      maybeRunBotTurn(room);
    }
  });

  socket.on("rankings:get", () => emitRankings(socket));
  socket.on("matches:get", () => emitMatches(socket));

  socket.on("disconnect", () => {
    const sessionId = socketToSession.get(socket.id);
    socketToSession.delete(socket.id);
    if (!sessionId) return;

    if (sessionToSocket.get(sessionId) === socket.id) {
      sessionToSocket.delete(sessionId);
    }
    const session = sessions.get(sessionId);
    if (session) session.connected = false;

    roomManager.removeFromQueue(sessionId);
    const room = roomManager.findRoomBySession(sessionId);
    if (room && room.status === "active") {
      room.setPlayerConnection(sessionId, false);
      io.to(room.id).emit("game:update", room.toState());
    }
    emitQueueState();
  });
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server started at http://localhost:${PORT}`);
});
