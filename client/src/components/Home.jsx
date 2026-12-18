
import { useState } from "react";

function Home({ onCreate, onJoin, connected, error, loading }) {
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [localError, setLocalError] = useState("");

  // CREATE ROOM
  const handleCreate = (e) => {
    e.preventDefault();
    setLocalError("");

    if (!name.trim()) {
      setLocalError("Please enter your name first.");
      return;
    }

    if (!connected) {
      setLocalError("Server is not connected. Please wait.");
      return;
    }

    if (loading) return;

    onCreate(name.trim());
  };

  // JOIN ROOM
  const handleJoin = (e) => {
    e.preventDefault();
    setLocalError("");

    const playerName = name.trim();
    const code = roomCode.trim().toUpperCase();

    if (!playerName) {
      setLocalError("Please enter your name first.");
      return;
    }

    if (!code) {
      setLocalError("Please enter the room code.");
      return;
    }

    if (!/^[A-F0-9]{6}$/.test(code)) {
      setLocalError("Room code must contain 6 valid characters.");
      return;
    }

    if (!connected) {
      setLocalError("Server is not connected. Please wait.");
      return;
    }

    if (loading) {
      setLocalError("Please wait. Your previous request is processing.");
      return;
    }

    console.log("Joining room:", code);

    onJoin(playerName, code);
  };

  // Clear messages when user changes input
  const handleNameChange = (e) => {
    setName(e.target.value);
    setLocalError("");
  };

  const handleRoomCodeChange = (e) => {
    const value = e.target.value
      .toUpperCase()
      .replace(/[^A-F0-9]/g, "")
      .slice(0, 6);

    setRoomCode(value);
    setLocalError("");
  };

  const displayedError = localError || error;

  return (
    <div className="home-container">
      <div className="home-card">

        {/* Logo */}
        <div className="game-logo">
          ✕ <span>VS</span> ○
        </div>

        <h1>Tic-Tac-Toe</h1>

        <p className="subtitle">
          Challenge your friend. Play in real time.
        </p>

        {/* Server Connection Status */}
        <div className={`connection-status ${connected ? "online" : ""}`}>
          <span className="status-dot"></span>

          {connected
            ? "Server Connected"
            : "Connecting to server..."}
        </div>

        {/* Player Name */}
        <form onSubmit={handleCreate}>

          <label htmlFor="player-name">
            Your Name
          </label>

          <input
            id="player-name"
            type="text"
            placeholder="Enter your name"
            value={name}
            maxLength={20}
            autoComplete="name"
            onChange={handleNameChange}
            required
          />

          <button
            type="submit"
            className="primary-btn"
            disabled={loading}
          >
            {loading ? "Please wait..." : "Create New Room"}
          </button>

        </form>

        {/* Separator */}
        <div className="separator">
          <span>OR JOIN A GAME</span>
        </div>

        {/* Join Existing Room */}
        <form onSubmit={handleJoin}>

          <label htmlFor="room-code">
            Room Code
          </label>

          <input
            id="room-code"
            type="text"
            placeholder="Enter 6-character room code"
            value={roomCode}
            maxLength={6}
            autoComplete="off"
            spellCheck="false"
            onChange={handleRoomCodeChange}
          />

          {/* Join Button */}
          <button
            type="submit"
            className="secondary-btn"
            disabled={loading}
          >
            {loading ? "Joining Room..." : "Join Room"}
          </button>

        </form>

        {/* Validation / Server Errors */}
        {displayedError && (
          <div className="error-message" role="alert">
            {displayedError}
          </div>
        )}

        {/* Connection Information */}
        {!connected && (
          <p className="footer-text">
            Waiting for server connection...
          </p>
        )}

        {/* Footer */}
        <p className="footer-text">
          Two players. One winner. Endless fun.
        </p>

      </div>
    </div>
  );
}

export default Home;


