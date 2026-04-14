const STORAGE_SESSION_KEY = "ittt_session_id";
const STORAGE_NICKNAME_KEY = "ittt_nickname";
const MARKER_COLORS = { X: "#e53e3e", O: "#2b6cb0", A: "#2f855a", B: "#805ad5" };

let sessionId = localStorage.getItem(STORAGE_SESSION_KEY) || "";
let nickname = localStorage.getItem(STORAGE_NICKNAME_KEY) || "";

const socket = io({ auth: { sessionId } });

const nicknameInput = document.getElementById("nickname");
const saveNicknameBtn = document.getElementById("saveNickname");
const joinQueueBtn = document.getElementById("joinQueue");
const playBotsBtn = document.getElementById("playBots");
const connectionEl = document.getElementById("connection");
const queueEl = document.getElementById("queue");
const messageEl = document.getElementById("message");
const turnInfoEl = document.getElementById("turnInfo");
const playersEl = document.getElementById("players");
const rankingsBody = document.getElementById("rankingsBody");
const postGameActionsEl = document.getElementById("postGameActions");
const playAgainBtn = document.getElementById("playAgainBtn");
const replayLastBtn = document.getElementById("replayLastBtn");
const matchHistoryEl = document.getElementById("matchHistory");

const canvas = document.getElementById("boardCanvas");
const ctx = canvas.getContext("2d");

const state = {
  room: null,
  panX: 0,
  panY: 0,
  scale: 40,
  dragging: false,
  lastMouseX: 0,
  lastMouseY: 0,
  viewportWidth: 0,
  viewportHeight: 0,
  winnerSessionId: null,
  winningLine: null,
  winningAnimationActive: false,
  matchHistory: [],
  replayTimeoutId: null
};

nicknameInput.value = nickname;

function setMessage(msg) {
  messageEl.textContent = msg || "";
}

function markerForSession(id) {
  return state.room?.players.find((p) => p.sessionId === id)?.marker || "";
}

function isMyTurn() {
  return Boolean(state.room && state.room.turnSessionId === sessionId && state.room.status === "active");
}

function renderRankings(rankings) {
  rankingsBody.innerHTML = "";
  for (const row of rankings) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${row.nickname}</td><td>${row.points}</td><td>${row.wins}</td><td>${row.losses}</td><td>${row.draws}</td>`;
    rankingsBody.appendChild(tr);
  }
}

function formatMatchLabel(match) {
  const winner = match.winnerNickname || "Draw";
  const when = match.finishedAt ? new Date(match.finishedAt.replace(" ", "T")).toLocaleTimeString() : "";
  return `#${match.id} - ${winner}${when ? ` - ${when}` : ""}`;
}

function renderMatchHistory(matches) {
  state.matchHistory = matches || [];
  matchHistoryEl.innerHTML = "";
  for (const match of state.matchHistory) {
    const item = document.createElement("div");
    item.className = "match-item";
    const meta = document.createElement("div");
    meta.className = "match-meta";
    meta.textContent = formatMatchLabel(match);
    const btn = document.createElement("button");
    btn.className = "replay-btn";
    btn.type = "button";
    btn.textContent = "Replay";
    btn.dataset.matchId = String(match.id);
    btn.disabled = !match.replay || !Array.isArray(match.replay.moves) || match.replay.moves.length === 0;
    item.appendChild(meta);
    item.appendChild(btn);
    matchHistoryEl.appendChild(item);
  }
}

function stopReplayTimer() {
  if (state.replayTimeoutId) {
    window.clearTimeout(state.replayTimeoutId);
    state.replayTimeoutId = null;
  }
}

function getCanvasPoint(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ev.clientX - rect.left,
    y: ev.clientY - rect.top
  };
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.viewportWidth = rect.width;
  state.viewportHeight = rect.height;
  draw();
}

function draw() {
  const w = state.viewportWidth || canvas.clientWidth;
  const h = state.viewportHeight || canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fcfdff";
  ctx.fillRect(0, 0, w, h);

  const cell = state.scale;
  const startX = Math.floor((-state.panX) / cell) - 2;
  const endX = Math.ceil((w - state.panX) / cell) + 2;
  const startY = Math.floor((-state.panY) / cell) - 2;
  const endY = Math.ceil((h - state.panY) / cell) + 2;

  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 1;
  for (let x = startX; x <= endX; x += 1) {
    const px = Math.round(state.panX + x * cell);
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  for (let y = startY; y <= endY; y += 1) {
    const py = Math.round(state.panY + y * cell);
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }

  if (!state.room) return;

  const winningKeys = new Set((state.winningLine || []).map((cell) => `${cell.x},${cell.y}`));
  if (winningKeys.size > 0) {
    const alpha = 0.2 + (Math.sin(Date.now() / 170) + 1) * 0.12;
    ctx.fillStyle = `rgba(255, 215, 0, ${alpha.toFixed(3)})`;
    for (const cellInfo of state.winningLine) {
      const x = state.panX + cellInfo.x * cell;
      const y = state.panY + cellInfo.y * cell;
      if (x < -cell || y < -cell || x > w + cell || y > h + cell) continue;
      ctx.fillRect(x, y, cell, cell);
    }
  }

  for (const move of state.room.moves) {
    const cx = state.panX + move.x * cell + cell / 2;
    const cy = state.panY + move.y * cell + cell / 2;
    if (cx < -cell || cy < -cell || cx > w + cell || cy > h + cell) continue;
    ctx.fillStyle = MARKER_COLORS[move.marker] || "#1a202c";
    ctx.font = `${Math.floor(cell * 0.65)}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(move.marker, cx, cy);
  }
}

function animateWinningLine() {
  if (!state.winningAnimationActive) return;
  draw();
  window.requestAnimationFrame(animateWinningLine);
}

function setPostGameVisible(visible) {
  postGameActionsEl.classList.toggle("hidden", !visible);
}

function setWinningAnimation(active) {
  if (state.winningAnimationActive === active) return;
  state.winningAnimationActive = active;
  if (active) {
    animateWinningLine();
  }
}

function playReplay(match) {
  if (!match?.replay?.moves?.length) {
    setMessage("Replay is not available for this match.");
    return;
  }

  stopReplayTimer();
  setWinningAnimation(false);
  const players = match.replay.players || [];
  const replayMoves = match.replay.moves || [];
  const room = {
    roomId: match.roomId || `replay-${match.id}`,
    status: "replay",
    turnSessionId: null,
    players,
    moves: []
  };

  state.room = room;
  state.winnerSessionId = null;
  state.winningLine = null;
  setPostGameVisible(false);
  setMessage(`Replaying match #${match.id}...`);
  updateRoomUI();
  draw();

  let i = 0;
  const step = () => {
    if (i >= replayMoves.length) {
      state.winnerSessionId = match.replay.winnerSessionId || null;
      state.winningLine = match.replay.winningLine || null;
      setWinningAnimation(Boolean(state.winningLine?.length));
      setMessage(match.winnerNickname ? `Replay finished. Winner: ${match.winnerNickname}` : "Replay finished. Draw.");
      updateRoomUI();
      draw();
      return;
    }
    state.room.moves.push(replayMoves[i]);
    i += 1;
    draw();
    state.replayTimeoutId = window.setTimeout(step, 300);
  };
  step();
}

function updateRoomUI() {
  if (!state.room) {
    turnInfoEl.textContent = "Turn: -";
    playersEl.innerHTML = "";
    return;
  }
  if (state.room.status === "finished") {
    const winnerName = state.room.players.find((p) => p.sessionId === state.winnerSessionId)?.nickname || "";
    turnInfoEl.textContent = winnerName ? `Winner: ${winnerName}` : "Game finished: Draw";
  } else {
    const turnMarker = markerForSession(state.room.turnSessionId);
    const turnNickname = state.room.players.find((p) => p.sessionId === state.room.turnSessionId)?.nickname || "-";
    turnInfoEl.textContent = `Turn: ${turnNickname} (${turnMarker})`;
  }
  playersEl.innerHTML = "";
  for (const p of state.room.players) {
    const div = document.createElement("div");
    div.className = "player";
    if (state.winnerSessionId && p.sessionId === state.winnerSessionId) {
      div.classList.add("winner");
    }
    div.style.borderLeft = `4px solid ${MARKER_COLORS[p.marker] || "#1a202c"}`;
    div.textContent = `${p.nickname} (${p.marker}) ${p.connected ? "" : "[offline]"}`;
    playersEl.appendChild(div);
  }
}

function sendSessionInit() {
  if (!nickname) return;
  socket.emit("session:init", { sessionId, nickname });
}

saveNicknameBtn.addEventListener("click", () => {
  const value = nicknameInput.value.trim().slice(0, 24);
  if (!value) return setMessage("Enter nickname first.");
  nickname = value;
  localStorage.setItem(STORAGE_NICKNAME_KEY, nickname);
  sendSessionInit();
});

joinQueueBtn.addEventListener("click", () => {
  socket.emit("lobby:joinQueue");
});

playBotsBtn.addEventListener("click", () => {
  socket.emit("lobby:playWithBots", { botCount: 3 });
  setMessage("Starting a match with bots...");
});

playAgainBtn.addEventListener("click", () => {
  socket.emit("lobby:joinQueue");
  setMessage("Joined queue for the next match.");
  setPostGameVisible(false);
});

replayLastBtn.addEventListener("click", () => {
  if (!state.matchHistory.length) {
    setMessage("No completed matches yet.");
    return;
  }
  playReplay(state.matchHistory[0]);
});

matchHistoryEl.addEventListener("click", (event) => {
  const node = event.target;
  if (!(node instanceof Element)) return;
  const button = node.closest("button.replay-btn");
  if (!(button instanceof HTMLButtonElement)) return;
  const matchId = button.dataset.matchId;
  if (!matchId) return;
  const match = state.matchHistory.find((m) => String(m.id) === String(matchId));
  if (match) playReplay(match);
});

socket.on("connect", () => {
  connectionEl.textContent = "Connected";
  sendSessionInit();
  socket.emit("rankings:get");
  socket.emit("matches:get");
});

socket.on("disconnect", () => {
  connectionEl.textContent = "Disconnected";
});

socket.on("session:ready", (payload) => {
  sessionId = payload.sessionId;
  nickname = payload.nickname;
  localStorage.setItem(STORAGE_SESSION_KEY, sessionId);
  localStorage.setItem(STORAGE_NICKNAME_KEY, nickname);
  setMessage(`Session ready as ${nickname}.`);
});

socket.on("lobby:queue", ({ count }) => {
  queueEl.textContent = `Waiting players: ${count} / 4`;
});

socket.on("game:start", (room) => {
  stopReplayTimer();
  state.room = room;
  state.winnerSessionId = null;
  state.winningLine = null;
  setWinningAnimation(false);
  setPostGameVisible(false);
  setMessage("Game started. Align 5 in a row to win.");
  updateRoomUI();
  draw();
});

socket.on("game:update", (room) => {
  state.room = room;
  state.winnerSessionId = room.winnerSessionId || null;
  state.winningLine = room.winningLine || null;
  setWinningAnimation(Boolean(state.winningLine?.length));
  updateRoomUI();
  draw();
});

socket.on("game:end", ({ winnerNickname, winnerSessionId, winningLine }) => {
  if (state.room) {
    state.room.status = "finished";
  }
  state.winnerSessionId = winnerSessionId || null;
  state.winningLine = winningLine || null;
  if (winnerNickname) {
    setMessage(`Winner: ${winnerNickname}`);
  } else {
    setMessage("Draw (move limit reached).");
  }
  setPostGameVisible(true);
  setWinningAnimation(Boolean(state.winningLine?.length));
  updateRoomUI();
  draw();
});

socket.on("rankings:update", ({ rankings }) => {
  renderRankings(rankings || []);
});

socket.on("matches:update", ({ matches }) => {
  renderMatchHistory(matches || []);
});

socket.on("error:message", ({ message }) => {
  setMessage(message);
});

canvas.addEventListener("mousedown", (ev) => {
  state.dragging = true;
  state.lastMouseX = ev.clientX;
  state.lastMouseY = ev.clientY;
});

window.addEventListener("mouseup", () => {
  state.dragging = false;
});

window.addEventListener("mousemove", (ev) => {
  if (!state.dragging) return;
  const dx = ev.clientX - state.lastMouseX;
  const dy = ev.clientY - state.lastMouseY;
  state.panX += dx;
  state.panY += dy;
  state.lastMouseX = ev.clientX;
  state.lastMouseY = ev.clientY;
  draw();
});

canvas.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    const delta = ev.deltaY < 0 ? 1.08 : 0.92;
    const nextScale = Math.max(18, Math.min(90, state.scale * delta));
    const point = getCanvasPoint(ev);
    const mx = point.x;
    const my = point.y;
    state.panX = mx - ((mx - state.panX) * nextScale) / state.scale;
    state.panY = my - ((my - state.panY) * nextScale) / state.scale;
    state.scale = nextScale;
    draw();
  },
  { passive: false }
);

canvas.addEventListener("click", (ev) => {
  if (!isMyTurn()) return;
  const point = getCanvasPoint(ev);
  const x = Math.floor((point.x - state.panX) / state.scale);
  const y = Math.floor((point.y - state.panY) / state.scale);
  socket.emit("game:move", { x, y });
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
