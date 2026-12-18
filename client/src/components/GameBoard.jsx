
import GameResult from "./GameResult";

function GameBoard({ game, onMove, onPlayAgain, onLeave }) {
  const me = game.players.find(
    player => player && player.symbol === game.yourSymbol
  );

  const opponent = game.players.find(
    player => player && player.symbol !== game.yourSymbol
  );

  const myTurn =
    game.status === "playing" &&
    game.currentTurn === game.yourSymbol;

  const currentPlayer = game.players.find(
    player => player && player.symbol === game.currentTurn
  );

  return (
    <div className="game-container">
      <header className="game-header">
        <button className="back-btn" onClick={onLeave}>
          ← Exit Game
        </button>

        <div className="room-badge">
          ROOM: <strong>{game.roomCode}</strong>
        </div>
      </header>

      <div className="game-content">
        <h1>Tic-Tac-Toe</h1>

        <p className="subtitle">
          Your symbol: <strong>{game.yourSymbol}</strong>
        </p>

        <div className="players-row">
          <div className={`player-card ${game.currentTurn === "X" && game.status === "playing" ? "active-player" : ""}`}>
            <div className="player-symbol x-symbol">X</div>

            <h3>
              {game.players[0]?.name || "Player 1"}
              {game.yourSymbol === "X" ? " (You)" : ""}
            </h3>

            <span className="player-role">Player 1</span>

            <span className={`player-connection ${game.players[0]?.connected ? "connected" : "disconnected"}`}>
              {game.players[0]?.connected ? "● Online" : "● Offline"}
            </span>
          </div>

          <div className="vs-text">VS</div>

          <div className={`player-card ${game.currentTurn === "O" && game.status === "playing" ? "active-player" : ""}`}>
            <div className="player-symbol o-symbol">O</div>

            <h3>
              {game.players[1]?.name || "Player 2"}
              {game.yourSymbol === "O" ? " (You)" : ""}
            </h3>

            <span className="player-role">Player 2</span>

            <span className={`player-connection ${game.players[1]?.connected ? "connected" : "disconnected"}`}>
              {game.players[1]?.connected ? "● Online" : "● Offline"}
            </span>
          </div>
        </div>

        {game.status === "waiting" ? (
          <div className="waiting-message">
            <div className="waiting-spinner"></div>
            <h3>Waiting for opponent...</h3>
            <p>Share this room code with your friend.</p>

            <button
              className="secondary-btn"
              onClick={() => navigator.clipboard.writeText(game.roomCode)}
            >
              Copy Room Code
            </button>
          </div>
        ) : (
          <>
            <div className={`turn-indicator ${myTurn ? "my-turn" : ""}`}>
              {game.status === "finished"
                ? "Game Finished"
                : myTurn
                  ? "Your Turn!"
                  : `${currentPlayer?.name || "Opponent"}'s Turn`}
            </div>

            <div className="board">
              {game.board.map((cell, index) => {
                const winningCell =
                  game.winningLine?.includes(index);

                return (
                  <button
                    key={index}
                    className={`cell ${cell === "X" ? "cell-x" : ""} ${cell === "O" ? "cell-o" : ""} ${winningCell ? "winning-cell" : ""}`}
                    disabled={
                      !myTurn ||
                      cell !== null ||
                      game.status !== "playing"
                    }
                    onClick={() => onMove(index)}
                  >
                    {cell}
                  </button>
                );
              })}
            </div>

            <p className="game-help">
              {myTurn
                ? "Choose an empty box to make your move."
                : "Please wait for your opponent."}
            </p>
          </>
        )}
      </div>

      {game.status === "finished" && (
        <GameResult
          game={game}
          onPlayAgain={onPlayAgain}
        />
      )}
    </div>
  );
}

export default GameBoard;