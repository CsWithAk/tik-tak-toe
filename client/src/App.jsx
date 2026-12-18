
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";

import Home from "./components/Home";
import GameBoard from "./components/GameBoard";
import VoiceChat from "./components/VoiceChat";
import Chat from "./components/Chat";

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL || "http://localhost:5000";

function getPlayerId() {
  let playerId = sessionStorage.getItem("ttt_player_id");

  if (!playerId) {
    playerId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `player_${Date.now()}_${Math.random().toString(36).slice(2)}`;

    sessionStorage.setItem("ttt_player_id", playerId);
  }

  return playerId;
}

function App() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [game, setGame] = useState(null);
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const chatRoomRef = useRef(null);
  const playerId = getPlayerId();

  useEffect(() => {
    const newSocket = io(SERVER_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      timeout: 10000
    });

    setSocket(newSocket);

    newSocket.on("connect", () => {
      console.log("Connected to server:", newSocket.id);

      setConnected(true);
      setError("");

      // Force chat history to be synchronized after reconnect.
      chatRoomRef.current = null;

      const savedSession = sessionStorage.getItem("ttt_session");

      if (savedSession) {
        try {
          const session = JSON.parse(savedSession);

          if (session.roomCode && session.playerId) {
            newSocket.emit("rejoin-room", {
              roomCode: session.roomCode,
              playerId: session.playerId
            });
          }
        } catch (err) {
          console.error("Session restoration error:", err);
          sessionStorage.removeItem("ttt_session");
        }
      }
    });

    newSocket.on("connect_error", err => {
      console.error("Connection error:", err.message);

      setConnected(false);
      setLoading(false);
      setError("Unable to connect to game server.");
    });

    newSocket.on("disconnect", reason => {
      console.log("Disconnected:", reason);

      setConnected(false);
      setLoading(false);
      chatRoomRef.current = null;
    });

    newSocket.on("game-state", data => {
      console.log("GAME STATE:", data);

      setGame(data);
      setLoading(false);
      setError("");

      if (chatRoomRef.current !== data.roomCode) {
        chatRoomRef.current = data.roomCode;
        setMessages([]);
      }

      sessionStorage.setItem(
        "ttt_session",
        JSON.stringify({
          roomCode: data.roomCode,
          playerId
        })
      );
    });

    newSocket.on("chat-history", data => {
      if (data.roomCode !== chatRoomRef.current) return;

      setMessages(data.messages || []);
    });

    newSocket.on("new-message", message => {
      setMessages(previous => {
        const alreadyExists = previous.some(
          item => item._id === message._id
        );

        if (alreadyExists) return previous;

        return [...previous, message];
      });
    });

    newSocket.on("game-error", message => {
      console.error("SERVER ERROR:", message);

      setError(
        typeof message === "string"
          ? message
          : "Something went wrong."
      );

      setLoading(false);
    });

    newSocket.on("session-replaced", () => {
      setError("This player session was connected from another location.");
      setConnected(false);
    });

    return () => {
      newSocket.removeAllListeners();
      newSocket.disconnect();
    };
  }, []);

  // CREATE ROOM
  const createRoom = name => {
    if (!socket || !connected || loading) return;

    setLoading(true);
    setError("");

    sessionStorage.removeItem("ttt_session");

    setMessages([]);
    chatRoomRef.current = null;

    socket.emit("create-room", {
      playerId,
      name
    });
  };

  // JOIN ROOM
  const joinRoom = (name, roomCode) => {
    if (!socket || !connected || loading) return;

    setLoading(true);
    setError("");

    socket.emit("join-room", {
      playerId,
      name,
      roomCode: String(roomCode).trim().toUpperCase()
    });
  };

  // MAKE MOVE
  const makeMove = index => {
    if (!socket || !connected || !game) return;

    socket.emit("make-move", {
      roomCode: game.roomCode,
      playerId,
      index
    });
  };

  // PLAY AGAIN
  const playAgain = () => {
    if (!socket || !connected || !game) return;

    socket.emit("play-again", {
      roomCode: game.roomCode,
      playerId
    });
  };

  // LEAVE GAME
  const leaveGame = () => {
    if (socket && game) {
      socket.emit("leave-room", {
        roomCode: game.roomCode,
        playerId
      });
    }

    sessionStorage.removeItem("ttt_session");

    chatRoomRef.current = null;
    setMessages([]);
    setGame(null);
    setError("");
    setLoading(false);
  };

  return (
    <div className="app">
      {game ? (
        <>
          <div className="game-layout">
            <GameBoard
              game={game}
              onMove={makeMove}
              onPlayAgain={playAgain}
              onLeave={leaveGame}
            />

            <Chat
              socket={socket}
              game={game}
              playerId={playerId}
              messages={messages}
              connected={connected}
            />
          </div>

          <VoiceChat
            socket={socket}
            game={game}
            playerId={playerId}
          />
        </>
      ) : (
        <Home
          onCreate={createRoom}
          onJoin={joinRoom}
          connected={connected}
          error={error}
          loading={loading}
        />
      )}
    </div>
  );
}

export default App;












// import { useEffect, useState } from "react";
// import { io } from "socket.io-client";

// import Home from "./components/Home";
// import GameBoard from "./components/GameBoard";
// import VoiceChat from "./components/VoiceChat";

// const SERVER_URL =
//   import.meta.env.VITE_SERVER_URL || "http://localhost:5000";

// function getPlayerId() {
//   let playerId = sessionStorage.getItem("ttt_player_id");

//   if (!playerId) {
//     playerId =
//       typeof crypto !== "undefined" && crypto.randomUUID
//         ? crypto.randomUUID()
//         : `player_${Date.now()}_${Math.random().toString(36).slice(2)}`;

//     sessionStorage.setItem("ttt_player_id", playerId);
//   }

//   return playerId;
// }

// function App() {
//   const [socket, setSocket] = useState(null);
//   const [connected, setConnected] = useState(false);
//   const [game, setGame] = useState(null);
//   const [error, setError] = useState("");
//   const [loading, setLoading] = useState(false);

//   const playerId = getPlayerId();

//   useEffect(() => {
//     const newSocket = io(SERVER_URL, {
//       transports: ["websocket", "polling"],
//       reconnection: true,
//       reconnectionAttempts: Infinity,
//       reconnectionDelay: 1000,
//       timeout: 10000
//     });

//     setSocket(newSocket);

//     newSocket.on("connect", () => {
//       console.log("Connected to server:", newSocket.id);

//       setConnected(true);
//       setError("");

//       const savedSession = sessionStorage.getItem("ttt_session");

//       if (savedSession) {
//         try {
//           const session = JSON.parse(savedSession);

//           if (session.roomCode && session.playerId) {
//             newSocket.emit("rejoin-room", {
//               roomCode: session.roomCode,
//               playerId: session.playerId
//             });
//           }
//         } catch (err) {
//           console.error("Session restoration error:", err);
//           sessionStorage.removeItem("ttt_session");
//         }
//       }
//     });

//     newSocket.on("connect_error", err => {
//       console.error("Connection error:", err.message);

//       setConnected(false);
//       setLoading(false);
//       setError("Unable to connect to game server.");
//     });

//     newSocket.on("disconnect", reason => {
//       console.log("Disconnected:", reason);

//       setConnected(false);
//       setLoading(false);
//     });

//     newSocket.on("game-state", data => {
//       console.log("GAME STATE:", data);

//       setGame(data);
//       setLoading(false);
//       setError("");

//       sessionStorage.setItem(
//         "ttt_session",
//         JSON.stringify({
//           roomCode: data.roomCode,
//           playerId
//         })
//       );
//     });

//     newSocket.on("game-error", message => {
//       console.error("SERVER ERROR:", message);

//       setError(
//         typeof message === "string"
//           ? message
//           : "Something went wrong."
//       );

//       setLoading(false);
//     });

//     return () => {
//       newSocket.removeAllListeners();
//       newSocket.disconnect();
//     };
//   }, []);

//   // CREATE ROOM
//   const createRoom = name => {
//     if (!socket || !connected || loading) return;

//     setLoading(true);
//     setError("");

//     sessionStorage.removeItem("ttt_session");

//     socket.emit("create-room", {
//       playerId,
//       name
//     });
//   };

//   // JOIN ROOM
//   const joinRoom = (name, roomCode) => {
//     if (!socket || !connected || loading) return;

//     setLoading(true);
//     setError("");

//     socket.emit("join-room", {
//       playerId,
//       name,
//       roomCode: String(roomCode).trim().toUpperCase()
//     });
//   };

//   // MAKE MOVE
//   const makeMove = index => {
//     if (!socket || !connected || !game) return;

//     socket.emit("make-move", {
//       roomCode: game.roomCode,
//       playerId,
//       index
//     });
//   };

//   // PLAY AGAIN
//   const playAgain = () => {
//     if (!socket || !connected || !game) return;

//     socket.emit("play-again", {
//       roomCode: game.roomCode,
//       playerId
//     });
//   };

//   // LEAVE GAME
//   const leaveGame = () => {
//     if (socket && game) {
//       socket.emit("leave-room", {
//         roomCode: game.roomCode,
//         playerId
//       });
//     }

//     sessionStorage.removeItem("ttt_session");

//     setGame(null);
//     setError("");
//     setLoading(false);
//   };

//   return (
//     <div className="app">
//       {game ? (
//         <>
//           <GameBoard
//             game={game}
//             onMove={makeMove}
//             onPlayAgain={playAgain}
//             onLeave={leaveGame}
//           />

//           <VoiceChat
//             socket={socket}
//             game={game}
//             playerId={playerId}
//           />
//         </>
//       ) : (
//         <Home
//           onCreate={createRoom}
//           onJoin={joinRoom}
//           connected={connected}
//           error={error}
//           loading={loading}
//         />
//       )}
//     </div>
//   );
// }

// export default App;

