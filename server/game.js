const BOARD_SIZE = 4;
const WIN_LENGTH = 3;
const MARKERS = ["X", "O", "A", "B"];

class GameRoom {
  constructor(roomId, players) {
    this.roomId = roomId;
    this.players = players.map((player, index) => ({
      ...player,
      marker: MARKERS[index]
    }));
    this.board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
    this.turnIndex = Math.floor(Math.random() * this.players.length);
    this.status = "active";
    this.winner = null;
    this.moves = 0;
  }

  getCurrentPlayer() {
    return this.players[this.turnIndex];
  }

  toClientState() {
    return {
      roomId: this.roomId,
      board: this.board,
      turnPlayerId: this.getCurrentPlayer().id,
      players: this.players.map((player) => ({
        id: player.id,
        name: player.name,
        marker: player.marker
      })),
      status: this.status,
      winner: this.winner
    };
  }

  makeMove(playerId, row, col) {
    if (this.status !== "active") {
      return { ok: false, reason: "Game is not active." };
    }

    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) {
      return { ok: false, reason: "Move out of bounds." };
    }

    const currentPlayer = this.getCurrentPlayer();
    if (currentPlayer.id !== playerId) {
      return { ok: false, reason: "Not your turn." };
    }

    if (this.board[row][col] !== null) {
      return { ok: false, reason: "Cell is already occupied." };
    }

    this.board[row][col] = currentPlayer.marker;
    this.moves += 1;

    if (this.hasWinningLine(currentPlayer.marker)) {
      this.status = "finished";
      this.winner = currentPlayer.id;
      return { ok: true, ended: true, result: "win", playerId: currentPlayer.id };
    }

    if (this.moves >= BOARD_SIZE * BOARD_SIZE) {
      this.status = "finished";
      this.winner = null;
      return { ok: true, ended: true, result: "draw" };
    }

    this.turnIndex = (this.turnIndex + 1) % this.players.length;
    return { ok: true, ended: false };
  }

  hasWinningLine(marker) {
    const dirs = [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, -1]
    ];

    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        if (this.board[row][col] !== marker) {
          continue;
        }

        for (const [dr, dc] of dirs) {
          let count = 1;
          for (let step = 1; step < WIN_LENGTH; step += 1) {
            const nextRow = row + dr * step;
            const nextCol = col + dc * step;
            if (
              nextRow < 0 ||
              nextCol < 0 ||
              nextRow >= BOARD_SIZE ||
              nextCol >= BOARD_SIZE ||
              this.board[nextRow][nextCol] !== marker
            ) {
              break;
            }
            count += 1;
          }
          if (count === WIN_LENGTH) {
            return true;
          }
        }
      }
    }
    return false;
  }
}

module.exports = {
  GameRoom
};
