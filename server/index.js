const path = require("node:path");
const http = require("node:http");
const express = require("express");
const { Server } = require("socket.io");

const { GameRoom } = require("./game");
const { RankingStore } = require("./ranking");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const DATA_FILE = path.join(ROOT_DIR, "data", "players.json");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const ranking = new RankingStore(DATA_FILE);

app.use(express.static(PUBLIC_DIR));
app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/api/leaderboard", (_req, res) => res.json({ leaderboard: ranking.getLeaderboard() }));
app.get("*", (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

const waitingQueue = [];
const roomsById = new Map();
const playerSessionBySocketId = new Map();
let roomCounter = 1;

function sanitizeName(name) {
  if (typeof name !== "string") return null;
  const value = name.trim().slice(0, 20);
  return value.length > 0 ? value : null;
}

function createRoomFromQueue() {
  if (waitingQueue.length < 4) return;
  const participants = waitingQueue.splice(0, 4);
  const roomId = `room-${roomCounter++}`;
  const room = new GameRoom(roomId, participants);
  roomsById.set(roomId, room);

  for (const participant of participants) {
    participant.socket.leave("lobby");
    participant.socket.join(roomId);
    const session = playerSessionBySocketId.get(participant.id);
    if (session) {
      session.roomId = roomId;
    }
  }

  io.to(roomId).emit("game:start", room.toClientState());
  io.to("lobby").emit("lobby:queue", { count: waitingQueue.length });
}

function removeFromQueue(socketId) {
  const index = waitingQueue.findIndex((entry) => entry.id === socketId);
  if (index >= 0) {
    waitingQueue.splice(index, 1);
    io.to("lobby").emit("lobby:queue", { count: waitingQueue.length });
  }
}

function finishRoom(room, winnerId) {
  const winner = room.players.find((player) => player.id === winnerId) || null;
  const participantNames = room.players.map((player) => player.name);
  const leaderboard = ranking.updateMatch({
    winnerName: winner ? winner.name : null,
    participantNames
  });

  io.to(room.roomId).emit("game:end", {
    winnerId: winner ? winner.id : null,
    winnerName: winner ? winner.name : null,
    leaderboard
  });
  io.emit("leaderboard:update", { leaderboard });

  for (const player of room.players) {
    const session = playerSessionBySocketId.get(player.id);
    if (session) {
      session.roomId = null;
      session.socket.leave(room.roomId);
      session.socket.join("lobby");
      session.socket.emit("lobby:joined", {
        name: session.name,
        leaderboard
      });
    }
  }

  roomsById.delete(room.roomId);
  io.to("lobby").emit("lobby:queue", { count: waitingQueue.length });
}

io.on("connection", (socket) => {
  socket.join("lobby");
  socket.emit("leaderboard:update", { leaderboard: ranking.getLeaderboard() });
  socket.emit("lobby:queue", { count: waitingQueue.length });

  socket.on("lobby:join", ({ name }) => {
    const safeName = sanitizeName(name);
    if (!safeName) {
      socket.emit("error:message", { message: "Please enter a valid name." });
      return;
    }

    const existing = playerSessionBySocketId.get(socket.id);
    if (existing) {
      existing.name = safeName;
      socket.emit("lobby:joined", { name: safeName, leaderboard: ranking.getLeaderboard() });
      return;
    }

    playerSessionBySocketId.set(socket.id, {
      id: socket.id,
      socket,
      name: safeName,
      roomId: null
    });

    socket.emit("lobby:joined", { name: safeName, leaderboard: ranking.getLeaderboard() });
  });

  socket.on("lobby:queue", () => {
    const session = playerSessionBySocketId.get(socket.id);
    if (!session) {
      socket.emit("error:message", { message: "Join the lobby first." });
      return;
    }
    if (session.roomId) {
      socket.emit("error:message", { message: "You are already in a game." });
      return;
    }
    if (waitingQueue.some((entry) => entry.id === socket.id)) {
      return;
    }

    waitingQueue.push(session);
    io.to("lobby").emit("lobby:queue", { count: waitingQueue.length });
    createRoomFromQueue();
  });

  socket.on("game:move", ({ row, col }) => {
    const session = playerSessionBySocketId.get(socket.id);
    if (!session || !session.roomId) {
      socket.emit("error:message", { message: "You are not in a game room." });
      return;
    }

    const room = roomsById.get(session.roomId);
    if (!room) {
      socket.emit("error:message", { message: "Game room not found." });
      return;
    }

    const outcome = room.makeMove(socket.id, row, col);
    if (!outcome.ok) {
      socket.emit("error:message", { message: outcome.reason });
      return;
    }

    io.to(room.roomId).emit("game:update", room.toClientState());

    if (outcome.ended) {
      finishRoom(room, outcome.playerId || null);
    }
  });

  socket.on("leaderboard:get", () => {
    socket.emit("leaderboard:update", { leaderboard: ranking.getLeaderboard() });
  });

  socket.on("disconnect", () => {
    const session = playerSessionBySocketId.get(socket.id);
    removeFromQueue(socket.id);
    if (!session) return;

    if (session.roomId) {
      const room = roomsById.get(session.roomId);
      if (room && room.status === "active") {
        room.status = "finished";
        const candidates = room.players.filter((p) => p.id !== socket.id);
        const fallbackWinner = candidates.length ? candidates[0].id : null;
        finishRoom(room, fallbackWinner);
      }
    }

    playerSessionBySocketId.delete(socket.id);
  });
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Server started at http://localhost:${PORT}`);
});
