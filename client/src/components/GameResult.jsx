
function GameResult({ game, onPlayAgain }) {
  const isDraw = game.winner === "draw";

  const winner = game.players.find(
    player => player && player.symbol === game.winner
  );

  return (
    <div className="result-overlay">
      <div className="result-card">
        <div className="result-icon">
          {isDraw ? "🤝" : "🏆"}
        </div>

        <h2>
          {isDraw
            ? "It's a Draw!"
            : `${winner?.name || "Player"} Wins!`}
        </h2>

        <p>
          {isDraw
            ? "Great game! Both players played well."
            : `Congratulations! ${game.winner} is the winner.`}
        </p>

        <button
          className="primary-btn"
          onClick={onPlayAgain}
          disabled={!game.players.every(p => p && p.connected)}
        >
          Play Again
        </button>

        {!game.players.every(p => p && p.connected) && (
          <p className="small-note">
            Waiting for both players to connect.
          </p>
        )}
      </div>
    </div>
  );
}

export default GameResult;