const socket = io();

const state = {
  selfName: localStorage.getItem("ttt_name") || "",
  game: null
};

const nameInput = document.getElementById("nameInput");
const saveNameBtn = document.getElementById("saveNameBtn");
const queueBtn = document.getElementById("queueBtn");
const connectionStatus = document.getElementById("connectionStatus");
const queueStatus = document.getElementById("queueStatus");
const gamePanel = document.getElementById("gamePanel");
const turnLabel = document.getElementById("turnLabel");
const board = document.getElementById("board");
const playerLegend = document.getElementById("playerLegend");
const leaderboardBody = document.getElementById("leaderboardBody");
const message = document.getElementById("message");

nameInput.value = state.selfName;

function setMessage(text) {
  message.textContent = text || "";
}

function renderLeaderboard(leaderboard) {
  leaderboardBody.innerHTML = "";
  for (const row of leaderboard) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.name}</td>
      <td>${row.points}</td>
      <td>${row.wins}</td>
      <td>${row.losses}</td>
      <td>${row.draws}</td>
      <td>${row.matches}</td>
    `;
    leaderboardBody.appendChild(tr);
  }
}

function renderGame(game) {
  state.game = game;
  gamePanel.classList.remove("hidden");
  playerLegend.innerHTML = "";
  board.innerHTML = "";

  const me = game.players.find((p) => p.name === state.selfName);
  const turnPlayer = game.players.find((p) => p.id === game.turnPlayerId);
  turnLabel.textContent = turnPlayer
    ? `Current turn: ${turnPlayer.name} (${turnPlayer.marker})`
    : "Current turn: -";

  for (const player of game.players) {
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = `${player.name}: ${player.marker}`;
    playerLegend.appendChild(badge);
  }

  for (let row = 0; row < game.board.length; row += 1) {
    for (let col = 0; col < game.board[row].length; col += 1) {
      const cell = document.createElement("button");
      cell.className = "cell";
      cell.type = "button";
      cell.textContent = game.board[row][col] || "";
      cell.disabled = Boolean(game.board[row][col]) || !me || game.turnPlayerId !== me.id;
      cell.addEventListener("click", () => {
        socket.emit("game:move", { row, col });
      });
      board.appendChild(cell);
    }
  }
}

saveNameBtn.addEventListener("click", () => {
  const name = nameInput.value.trim().slice(0, 20);
  if (!name) {
    setMessage("Enter your name.");
    return;
  }
  localStorage.setItem("ttt_name", name);
  state.selfName = name;
  socket.emit("lobby:join", { name });
  setMessage("Name saved.");
});

queueBtn.addEventListener("click", () => {
  socket.emit("lobby:queue");
});

socket.on("connect", () => {
  connectionStatus.textContent = "Connected";
  if (state.selfName) {
    socket.emit("lobby:join", { name: state.selfName });
  }
  socket.emit("leaderboard:get");
});

socket.on("disconnect", () => {
  connectionStatus.textContent = "Disconnected";
});

socket.on("lobby:joined", ({ name }) => {
  state.selfName = name;
  localStorage.setItem("ttt_name", name);
  setMessage(`Welcome, ${name}.`);
});

socket.on("lobby:queue", ({ count }) => {
  queueStatus.textContent = `Players waiting: ${count} / 4`;
});

socket.on("game:start", (game) => {
  setMessage("Match started.");
  renderGame(game);
});

socket.on("game:update", (game) => {
  renderGame(game);
});

socket.on("game:end", ({ winnerName }) => {
  if (winnerName) {
    setMessage(`Game over. Winner: ${winnerName}`);
  } else {
    setMessage("Game over. Draw.");
  }
  state.game = null;
  gamePanel.classList.add("hidden");
});

socket.on("leaderboard:update", ({ leaderboard }) => {
  renderLeaderboard(leaderboard || []);
});

socket.on("error:message", ({ message: msg }) => {
  setMessage(msg);
});
