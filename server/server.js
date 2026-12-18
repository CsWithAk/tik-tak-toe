
require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const crypto = require("crypto");
const mongoose = require("mongoose");

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;

const MONGODB_URI = process.env.MONGODB_URI;

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map(origin => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST"]
}));

app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"]
  },
  transports: ["websocket", "polling"]
});

// ==========================================
// DATABASE MODELS
// ==========================================

const playerSchema = new mongoose.Schema({
  playerId: { type: String, required: true },
  name: { type: String, default: "Player" },
  symbol: { type: String, enum: ["X", "O"], required: true }
}, { _id: false });

const gameSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    unique: true,
    index: true
  },

  board: {
    type: [mongoose.Schema.Types.Mixed],
    default: () => Array(9).fill(null)
  },

  currentTurn: {
    type: String,
    default: "X"
  },

  status: {
    type: String,
    enum: ["waiting", "playing", "finished"],
    default: "waiting"
  },

  winner: {
    type: String,
    default: null
  },

  winningLine: {
    type: [Number],
    default: null
  },

  players: {
    type: [playerSchema],
    default: []
  },

  lastActivity: {
    type: Date,
    default: Date.now
  },

  expiresAt: {
    type: Date,
    required: true
  }
}, { timestamps: true });

gameSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const messageSchema = new mongoose.Schema({
  roomCode: {
    type: String,
    required: true,
    index: true
  },

  senderId: {
    type: String,
    required: true
  },

  senderName: {
    type: String,
    required: true
  },

  text: {
    type: String,
    required: true,
    maxlength: 1000
  },

  createdAt: {
    type: Date,
    default: Date.now
  }
});

messageSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30 }
);

const Game = mongoose.model("Game", gameSchema);
const Message = mongoose.model("Message", messageSchema);

// ==========================================
// ROOM SETTINGS
// ==========================================

// Inactive rooms expire after 30 days.
// Chat messages expire 30 days after they are sent.
const ROOM_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Runtime room cache.
// MongoDB remains the permanent source of truth.
const rooms = new Map();

const winningCombinations = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Tic-Tac-Toe Multiplayer Server is running!",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    activeRooms: rooms.size
  });
});

// ==========================================
// ROOM HELPERS
// ==========================================

function generateRoomCode() {
  let code;

  do {
    code = crypto.randomBytes(3).toString("hex").toUpperCase();
  } while (rooms.has(code));

  return code;
}

function normalizeRoomCode(code) {
  return String(code || "").trim().toUpperCase();
}

function isValidPlayerId(playerId) {
  return (
    typeof playerId === "string" &&
    playerId.trim().length > 0 &&
    playerId.length <= 100
  );
}

function findPlayer(room, playerId) {
  if (!room) return null;

  return room.players.find(
    player => player && player.playerId === playerId
  ) || null;
}

function findPlayerBySocket(room, socketId) {
  if (!room) return null;

  return room.players.find(
    player => player && player.socketId === socketId
  ) || null;
}

function getGameState(room, playerId) {
  const me = findPlayer(room, playerId);

  return {
    roomCode: room.roomCode,
    board: [...room.board],
    currentTurn: room.currentTurn,
    status: room.status,
    winner: room.winner,
    winningLine: room.winningLine,

    players: room.players.map(player => {
      if (!player) return null;

      return {
        name: player.name,
        symbol: player.symbol,
        connected: player.connected
      };
    }),

    yourSymbol: me ? me.symbol : null
  };
}

function broadcastRoom(room) {
  if (!room) return;

  room.players.forEach(player => {
    if (player && player.connected && player.socketId) {
      io.to(player.socketId).emit(
        "game-state",
        getGameState(room, player.playerId)
      );
    }
  });
}

function sendError(socket, message) {
  console.log("SOCKET ERROR:", socket.id, message);
  socket.emit("game-error", message);
}

function checkWinner(board) {
  for (const line of winningCombinations) {
    const [a, b, c] = line;

    if (
      board[a] &&
      board[a] === board[b] &&
      board[a] === board[c]
    ) {
      return {
        winner: board[a],
        winningLine: line
      };
    }
  }

  return null;
}

function resetGame(room) {
  room.board = Array(9).fill(null);
  room.currentTurn = "X";
  room.winner = null;
  room.winningLine = null;

  room.status =
    room.players.length === 2 &&
    room.players.every(player => player && player.connected)
      ? "playing"
      : "waiting";
}

// ==========================================
// DATABASE PERSISTENCE HELPERS
// ==========================================

async function persistRoom(room) {
  const now = new Date();

  const data = {
    roomCode: room.roomCode,
    board: room.board,
    currentTurn: room.currentTurn,
    status: room.status,
    winner: room.winner,
    winningLine: room.winningLine,

    // Socket IDs and online status are runtime-only.
    players: room.players.map(player => ({
      playerId: player.playerId,
      name: player.name,
      symbol: player.symbol
    })),

    lastActivity: now,
    expiresAt: new Date(now.getTime() + ROOM_TTL_MS)
  };

  await Game.findOneAndUpdate(
    { roomCode: room.roomCode },
    { $set: data },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

function hydrateRoom(document) {
  return {
    roomCode: document.roomCode,
    board: [...document.board],
    currentTurn: document.currentTurn,
    status: document.status,
    winner: document.winner,
    winningLine: document.winningLine,

    players: document.players.map(player => ({
      playerId: player.playerId,
      name: player.name,
      symbol: player.symbol,
      socketId: null,
      connected: false
    }))
  };
}

async function getRoom(roomCode) {
  const normalized = normalizeRoomCode(roomCode);

  if (rooms.has(normalized)) {
    return rooms.get(normalized);
  }

  const document = await Game.findOne({
    roomCode: normalized,
    expiresAt: { $gt: new Date() }
  }).lean();

  if (!document) return null;

  const room = hydrateRoom(document);
  rooms.set(normalized, room);

  return room;
}

async function loadChatHistory(socket, room, playerId) {
  const player = findPlayer(room, playerId);

  if (
    !player ||
    player.socketId !== socket.id ||
    !player.connected
  ) {
    return;
  }

  const messages = await Message.find({
    roomCode: room.roomCode
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  socket.emit("chat-history", {
    roomCode: room.roomCode,
    messages: messages.reverse().map(message => ({
      _id: String(message._id),
      senderId: message.senderId,
      senderName: message.senderName,
      text: message.text,
      createdAt: message.createdAt
    }))
  });
}

async function removePlayer(room, playerId) {
  room.players = room.players.filter(
    player => player && player.playerId !== playerId
  );

  if (room.players.length === 0) {
    rooms.delete(room.roomCode);

    await Game.deleteOne({ roomCode: room.roomCode });
    await Message.deleteMany({ roomCode: room.roomCode });

    return;
  }

  // Preserve the remaining player and chat history.
  resetGame(room);

  await persistRoom(room);
  broadcastRoom(room);
}

// ==========================================
// SOCKET CONNECTION
// ==========================================

io.on("connection", socket => {
  console.log("PLAYER CONNECTED:", socket.id);

  // ========================================
  // CREATE ROOM
  // ========================================

  socket.on("create-room", async (data = {}) => {
    try {
      const { playerId, name } = data;

      if (!isValidPlayerId(playerId)) {
        return sendError(socket, "Invalid player ID.");
      }

      for (const room of rooms.values()) {
        const existing = findPlayer(room, playerId);

        if (existing && existing.connected) {
          return sendError(socket, "This player session is already active.");
        }
      }

      let roomCode = generateRoomCode();

      while (await Game.exists({ roomCode })) {
        roomCode = generateRoomCode();
      }

      const room = {
        roomCode,
        board: Array(9).fill(null),
        currentTurn: "X",
        status: "waiting",
        winner: null,
        winningLine: null,

        players: [{
          playerId,
          socketId: socket.id,
          name: String(name || "Player 1").trim().slice(0, 20),
          symbol: "X",
          connected: true
        }]
      };

      await persistRoom(room);

      rooms.set(roomCode, room);
      socket.join(roomCode);

      console.log("ROOM CREATED:", roomCode);

      broadcastRoom(room);
      await loadChatHistory(socket, room, playerId);

    } catch (error) {
      console.error("CREATE ROOM ERROR:", error);
      sendError(socket, "Unable to create room.");
    }
  });

  // ========================================
  // JOIN ROOM
  // ========================================

  socket.on("join-room", async (data = {}) => {
    try {
      const { playerId, name } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      if (!/^[A-F0-9]{6}$/.test(roomCode)) {
        return sendError(socket, "Invalid room code.");
      }

      if (!isValidPlayerId(playerId)) {
        return sendError(socket, "Invalid player ID.");
      }

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Room not found. Please check the room code.");
      }

      const existingPlayer = findPlayer(room, playerId);

      if (existingPlayer) {
        if (existingPlayer.connected) {
          return sendError(socket, "This player is already connected to the room.");
        }

        existingPlayer.socketId = socket.id;
        existingPlayer.connected = true;

        socket.join(roomCode);

        if (
          room.players.length === 2 &&
          room.players.every(player => player.connected) &&
          room.status === "waiting"
        ) {
          room.status = "playing";
        }

        await persistRoom(room);
        broadcastRoom(room);
        await loadChatHistory(socket, room, playerId);

        return;
      }

      if (room.players.length >= 2) {
        return sendError(socket, "This room is already full.");
      }

      if (room.status !== "waiting") {
        return sendError(socket, "This room is not accepting players.");
      }

      room.players.push({
        playerId,
        socketId: socket.id,
        name: String(name || "Player 2").trim().slice(0, 20),
        symbol: "O",
        connected: true
      });

      room.status = "playing";

      socket.join(roomCode);

      await persistRoom(room);

      console.log("PLAYER JOINED:", roomCode);

      broadcastRoom(room);
      await loadChatHistory(socket, room, playerId);

    } catch (error) {
      console.error("JOIN ROOM ERROR:", error);
      sendError(socket, "Unable to join room.");
    }
  });

  // ========================================
  // REJOIN ROOM
  // ========================================

  socket.on("rejoin-room", async (data = {}) => {
    try {
      const { playerId } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      if (!isValidPlayerId(playerId)) {
        return sendError(socket, "Invalid player ID.");
      }

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Your previous game is no longer available.");
      }

      const player = findPlayer(room, playerId);

      if (!player) {
        return sendError(socket, "Player session not found.");
      }

      // Replace an old socket session if necessary.
      if (player.socketId && player.socketId !== socket.id) {
        io.to(player.socketId).emit("session-replaced");
      }

      player.socketId = socket.id;
      player.connected = true;

      socket.join(roomCode);

      if (
        room.players.length === 2 &&
        room.players.every(p => p && p.connected) &&
        room.status === "waiting"
      ) {
        room.status = "playing";
      }

      await persistRoom(room);

      console.log("PLAYER REJOINED:", roomCode);

      broadcastRoom(room);
      await loadChatHistory(socket, room, playerId);

    } catch (error) {
      console.error("REJOIN ERROR:", error);
      sendError(socket, "Unable to reconnect.");
    }
  });

  // ========================================
  // MAKE MOVE
  // ========================================

  socket.on("make-move", async (data = {}) => {
    try {
      const { playerId, index } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Game room not found.");
      }

      const player = findPlayer(room, playerId);

      if (
        !player ||
        player.socketId !== socket.id ||
        !player.connected
      ) {
        return sendError(socket, "Invalid player.");
      }

      if (room.status !== "playing") {
        return sendError(socket, "Game is not active.");
      }

      if (!Number.isInteger(index) || index < 0 || index > 8) {
        return sendError(socket, "Invalid board position.");
      }

      if (player.symbol !== room.currentTurn) {
        return sendError(socket, "It's not your turn.");
      }

      if (room.board[index] !== null) {
        return sendError(socket, "Position already occupied.");
      }

      room.board[index] = player.symbol;

      const result = checkWinner(room.board);

      if (result) {
        room.status = "finished";
        room.winner = result.winner;
        room.winningLine = result.winningLine;
      } else if (room.board.every(cell => cell !== null)) {
        room.status = "finished";
        room.winner = "draw";
        room.winningLine = null;
      } else {
        room.currentTurn = room.currentTurn === "X" ? "O" : "X";
      }

      await persistRoom(room);
      broadcastRoom(room);

    } catch (error) {
      console.error("MOVE ERROR:", error);
      sendError(socket, "Unable to make move.");
    }
  });

  // ========================================
  // PLAY AGAIN
  // ========================================

  socket.on("play-again", async (data = {}) => {
    try {
      const { playerId } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      const room = await getRoom(roomCode);

      if (!room || room.status !== "finished") {
        return sendError(socket, "Game is not finished yet.");
      }

      const player = findPlayer(room, playerId);

      if (!player || player.socketId !== socket.id) {
        return sendError(socket, "Invalid player.");
      }

      if (
        room.players.length !== 2 ||
        !room.players.every(p => p && p.connected)
      ) {
        return sendError(socket, "Both players must be connected.");
      }

      resetGame(room);

      await persistRoom(room);
      broadcastRoom(room);

    } catch (error) {
      console.error("PLAY AGAIN ERROR:", error);
      sendError(socket, "Unable to restart game.");
    }
  });

  // ========================================
  // LOAD CHAT HISTORY
  // ========================================

  socket.on("get-chat-history", async (data = {}) => {
    try {
      const { playerId } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Chat room not found.");
      }

      await loadChatHistory(socket, room, playerId);

    } catch (error) {
      console.error("CHAT HISTORY ERROR:", error);
      sendError(socket, "Unable to load chat history.");
    }
  });

  // ========================================
  // SEND CHAT MESSAGE
  // ========================================

  socket.on("send-message", async (data = {}) => {
    try {
      const { playerId } = data;
      const roomCode = normalizeRoomCode(data.roomCode);
      const text = String(data.text || "").trim();

      if (!text) return;

      if (text.length > 1000) {
        return sendError(socket, "Message cannot exceed 1000 characters.");
      }

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Chat room not found.");
      }

      const player = findPlayer(room, playerId);

      if (
        !player ||
        player.socketId !== socket.id ||
        !player.connected
      ) {
        return sendError(socket, "Invalid chat session.");
      }

      const savedMessage = await Message.create({
        roomCode,
        senderId: playerId,
        senderName: player.name,
        text
      });

      const message = {
        _id: String(savedMessage._id),
        senderId: savedMessage.senderId,
        senderName: savedMessage.senderName,
        text: savedMessage.text,
        createdAt: savedMessage.createdAt
      };

      // Update room activity and extend its recovery period.
      await persistRoom(room);

      // Send to both connected players in this room.
      io.to(roomCode).emit("new-message", message);

    } catch (error) {
      console.error("SEND MESSAGE ERROR:", error);
      sendError(socket, "Unable to send message.");
    }
  });

  // ========================================
  // LEAVE ROOM
  // ========================================

  socket.on("leave-room", async (data = {}) => {
    try {
      const { playerId } = data;
      const roomCode = normalizeRoomCode(data.roomCode);

      const room = await getRoom(roomCode);

      if (!room) return;

      const player = findPlayer(room, playerId);

      if (!player || player.socketId !== socket.id) return;

      // Notify opponent that voice chat has ended.
      room.players.forEach(other => {
        if (
          other &&
          other.playerId !== playerId &&
          other.connected &&
          other.socketId
        ) {
          io.to(other.socketId).emit("voice-peer-left");
        }
      });

      socket.leave(roomCode);

      await removePlayer(room, playerId);

    } catch (error) {
      console.error("LEAVE ERROR:", error);
    }
  });

  // ========================================
  // WEBRTC VOICE SIGNALING
  // ========================================

  socket.on("voice-signal", async (data = {}) => {
    try {
      const roomCode = normalizeRoomCode(data.roomCode);
      const { playerId, type, payload } = data;

      const allowedTypes = [
        "offer",
        "answer",
        "candidate",
        "hangup"
      ];

      if (!allowedTypes.includes(type)) {
        return sendError(socket, "Invalid voice signal.");
      }

      const room = await getRoom(roomCode);

      if (!room) {
        return sendError(socket, "Voice chat room not found.");
      }

      const player = findPlayer(room, playerId);

      if (
        !player ||
        player.socketId !== socket.id ||
        !player.connected
      ) {
        return sendError(socket, "Invalid voice chat session.");
      }

      const opponent = room.players.find(
        p => p && p.playerId !== playerId
      );

      if (!opponent || !opponent.connected || !opponent.socketId) {
        return sendError(socket, "Your opponent is not connected.");
      }

      io.to(opponent.socketId).emit("voice-signal", {
        from: player.symbol,
        type,
        payload
      });

    } catch (error) {
      console.error("VOICE SIGNAL ERROR:", error);
      sendError(socket, "Voice signaling failed.");
    }
  });

  // ========================================
  // DISCONNECT
  // ========================================

  socket.on("disconnect", async reason => {
    console.log("PLAYER DISCONNECTED:", socket.id, reason);

    try {
      for (const room of rooms.values()) {
        const player = findPlayerBySocket(room, socket.id);

        if (!player) continue;

        player.connected = false;
        player.socketId = null;

        const opponent = room.players.find(
          p => p && p.playerId !== player.playerId
        );

        if (opponent && opponent.connected && opponent.socketId) {
          io.to(opponent.socketId).emit("voice-peer-left");
        }

        await persistRoom(room);
        broadcastRoom(room);

        break;
      }
    } catch (error) {
      console.error("DISCONNECT SAVE ERROR:", error);
    }
  });
});

// ==========================================
// START SERVER AFTER DATABASE CONNECTION
// ==========================================

async function startServer() {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is missing from server/.env");
  }

  await mongoose.connect(MONGODB_URI);

  console.log("MONGODB CONNECTED");

  // Restore unexpired rooms after a server restart.
  const savedGames = await Game.find({
    expiresAt: { $gt: new Date() }
  }).lean();

  for (const document of savedGames) {
    const room = hydrateRoom(document);
    rooms.set(room.roomCode, room);
  }

  console.log("RESTORED ROOMS:", rooms.size);

  server.listen(PORT, "0.0.0.0", () => {
    console.log("==================================");
    console.log("TIC-TAC-TOE SERVER STARTED");
    console.log("PORT:", PORT);
    console.log("ALLOWED ORIGINS:", allowedOrigins);
    console.log("MONGODB: CONNECTED");
    console.log("VOICE CHAT: ENABLED");
    console.log("PERSISTENT CHAT: ENABLED");
    console.log("==================================");
  });
}

startServer().catch(error => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});















// require("dotenv").config();

// const express = require("express");
// const http = require("http");
// const cors = require("cors");
// const { Server } = require("socket.io");
// const crypto = require("crypto");

// const app = express();
// const server = http.createServer(app);

// const PORT = process.env.PORT || 5000;

// const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
//   .split(",")
//   .map(origin => origin.trim().replace(/\/$/, ""))
//   .filter(Boolean);

// app.use(cors({
//   origin: allowedOrigins,
//   methods: ["GET", "POST"]
// }));

// app.use(express.json());

// const io = new Server(server, {
//   cors: {
//     origin: allowedOrigins,
//     methods: ["GET", "POST"]
//   },
//   transports: ["websocket", "polling"]
// });

// const rooms = new Map();

// const winningCombinations = [
//   [0, 1, 2],
//   [3, 4, 5],
//   [6, 7, 8],
//   [0, 3, 6],
//   [1, 4, 7],
//   [2, 5, 8],
//   [0, 4, 8],
//   [2, 4, 6]
// ];

// // HEALTH CHECK
// app.get("/", (req, res) => {
//   res.json({
//     success: true,
//     message: "Tic-Tac-Toe Multiplayer Server is running!",
//     activeRooms: rooms.size
//   });
// });

// // ROOM HELPERS
// function generateRoomCode() {
//   let code;

//   do {
//     code = crypto.randomBytes(3).toString("hex").toUpperCase();
//   } while (rooms.has(code));

//   return code;
// }

// function normalizeRoomCode(code) {
//   return String(code || "").trim().toUpperCase();
// }

// function isValidPlayerId(playerId) {
//   return (
//     typeof playerId === "string" &&
//     playerId.trim().length > 0 &&
//     playerId.length <= 100
//   );
// }

// function findPlayer(room, playerId) {
//   if (!room) return null;

//   return room.players.find(
//     player => player && player.playerId === playerId
//   ) || null;
// }

// function findPlayerBySocket(room, socketId) {
//   if (!room) return null;

//   return room.players.find(
//     player => player && player.socketId === socketId
//   ) || null;
// }

// function getGameState(room, playerId) {
//   const me = findPlayer(room, playerId);

//   return {
//     roomCode: room.roomCode,
//     board: [...room.board],
//     currentTurn: room.currentTurn,
//     status: room.status,
//     winner: room.winner,
//     winningLine: room.winningLine,
//     players: room.players.map(player => {
//       if (!player) return null;

//       return {
//         name: player.name,
//         symbol: player.symbol,
//         connected: player.connected
//       };
//     }),
//     yourSymbol: me ? me.symbol : null
//   };
// }

// function broadcastRoom(room) {
//   if (!room) return;

//   room.players.forEach(player => {
//     if (player && player.connected && player.socketId) {
//       io.to(player.socketId).emit(
//         "game-state",
//         getGameState(room, player.playerId)
//       );
//     }
//   });
// }

// function sendError(socket, message) {
//   console.log("SOCKET ERROR:", socket.id, message);
//   socket.emit("game-error", message);
// }

// function checkWinner(board) {
//   for (const line of winningCombinations) {
//     const [a, b, c] = line;

//     if (
//       board[a] &&
//       board[a] === board[b] &&
//       board[a] === board[c]
//     ) {
//       return {
//         winner: board[a],
//         winningLine: line
//       };
//     }
//   }

//   return null;
// }

// function resetGame(room) {
//   room.board = Array(9).fill(null);
//   room.currentTurn = "X";
//   room.winner = null;
//   room.winningLine = null;

//   room.status =
//     room.players.length === 2 &&
//     room.players.every(player => player && player.connected)
//       ? "playing"
//       : "waiting";
// }

// function removePlayer(room, playerId) {
//   room.players = room.players.filter(
//     player => player && player.playerId !== playerId
//   );

//   if (room.players.length === 0) {
//     rooms.delete(room.roomCode);
//     return;
//   }

//   room.board = Array(9).fill(null);
//   room.currentTurn = "X";
//   room.winner = null;
//   room.winningLine = null;
//   room.status = "waiting";

//   broadcastRoom(room);
// }

// // SOCKET CONNECTION
// io.on("connection", socket => {
//   console.log("PLAYER CONNECTED:", socket.id);

//   // CREATE ROOM
//   socket.on("create-room", (data = {}) => {
//     try {
//       const { playerId, name } = data;

//       if (!isValidPlayerId(playerId)) {
//         return sendError(socket, "Invalid player ID.");
//       }

//       // Avoid duplicate active player sessions
//       for (const room of rooms.values()) {
//         const existing = findPlayer(room, playerId);

//         if (existing && existing.connected) {
//           return sendError(
//             socket,
//             "This player session is already active."
//           );
//         }
//       }

//       const roomCode = generateRoomCode();

//       const room = {
//         roomCode,
//         board: Array(9).fill(null),
//         currentTurn: "X",
//         status: "waiting",
//         winner: null,
//         winningLine: null,
//         players: [
//           {
//             playerId,
//             socketId: socket.id,
//             name: String(name || "Player 1").trim().slice(0, 20),
//             symbol: "X",
//             connected: true
//           }
//         ]
//       };

//       rooms.set(roomCode, room);
//       socket.join(roomCode);

//       console.log("ROOM CREATED:", roomCode);

//       broadcastRoom(room);
//     } catch (error) {
//       console.error("CREATE ROOM ERROR:", error);
//       sendError(socket, "Unable to create room.");
//     }
//   });

//   // JOIN ROOM
//   socket.on("join-room", (data = {}) => {
//     try {
//       const { playerId, name } = data;
//       const roomCode = normalizeRoomCode(data.roomCode);

//       console.log("JOIN REQUEST:", {
//         roomCode,
//         playerId,
//         socketId: socket.id
//       });

//       if (!/^[A-F0-9]{6}$/.test(roomCode)) {
//         return sendError(socket, "Invalid room code.");
//       }

//       if (!isValidPlayerId(playerId)) {
//         return sendError(socket, "Invalid player ID.");
//       }

//       const room = rooms.get(roomCode);

//       if (!room) {
//         return sendError(
//           socket,
//           "Room not found. Please check the room code."
//         );
//       }

//       const existingPlayer = findPlayer(room, playerId);

//       if (existingPlayer) {
//         if (existingPlayer.connected) {
//           return sendError(
//             socket,
//             "This player is already connected to the room."
//           );
//         }

//         existingPlayer.socketId = socket.id;
//         existingPlayer.connected = true;

//         socket.join(roomCode);

//         if (
//           room.players.length === 2 &&
//           room.players.every(player => player.connected)
//         ) {
//           room.status = room.winner ? "finished" : "playing";
//         }

//         broadcastRoom(room);
//         return;
//       }

//       if (room.players.length >= 2) {
//         return sendError(socket, "This room is already full.");
//       }

//       if (room.status !== "waiting") {
//         return sendError(socket, "This room is not accepting players.");
//       }

//       room.players.push({
//         playerId,
//         socketId: socket.id,
//         name: String(name || "Player 2").trim().slice(0, 20),
//         symbol: "O",
//         connected: true
//       });

//       room.status = "playing";

//       socket.join(roomCode);

//       console.log("PLAYER JOINED:", roomCode);

//       broadcastRoom(room);
//     } catch (error) {
//       console.error("JOIN ROOM ERROR:", error);
//       sendError(socket, "Unable to join room.");
//     }
//   });

//   // REJOIN ROOM
//   socket.on("rejoin-room", (data = {}) => {
//     try {
//       const { playerId } = data;
//       const roomCode = normalizeRoomCode(data.roomCode);

//       if (!isValidPlayerId(playerId)) {
//         return sendError(socket, "Invalid player ID.");
//       }

//       const room = rooms.get(roomCode);

//       if (!room) {
//         return sendError(
//           socket,
//           "Your previous game is no longer available."
//         );
//       }

//       const player = findPlayer(room, playerId);

//       if (!player) {
//         return sendError(socket, "Player session not found.");
//       }

//       player.socketId = socket.id;
//       player.connected = true;

//       socket.join(roomCode);

//       if (
//         room.players.length === 2 &&
//         room.players.every(p => p && p.connected) &&
//         room.status === "waiting"
//       ) {
//         room.status = "playing";
//       }

//       console.log("PLAYER REJOINED:", roomCode);

//       broadcastRoom(room);
//     } catch (error) {
//       console.error("REJOIN ERROR:", error);
//       sendError(socket, "Unable to reconnect.");
//     }
//   });

//   // MAKE MOVE
//   socket.on("make-move", (data = {}) => {
//     try {
//       const { playerId, index } = data;
//       const roomCode = normalizeRoomCode(data.roomCode);

//       const room = rooms.get(roomCode);

//       if (!room) {
//         return sendError(socket, "Game room not found.");
//       }

//       const player = findPlayer(room, playerId);

//       if (
//         !player ||
//         player.socketId !== socket.id ||
//         !player.connected
//       ) {
//         return sendError(socket, "Invalid player.");
//       }

//       if (room.status !== "playing") {
//         return sendError(socket, "Game is not active.");
//       }

//       if (!Number.isInteger(index) || index < 0 || index > 8) {
//         return sendError(socket, "Invalid board position.");
//       }

//       if (player.symbol !== room.currentTurn) {
//         return sendError(socket, "It's not your turn.");
//       }

//       if (room.board[index] !== null) {
//         return sendError(socket, "Position already occupied.");
//       }

//       room.board[index] = player.symbol;

//       const result = checkWinner(room.board);

//       if (result) {
//         room.status = "finished";
//         room.winner = result.winner;
//         room.winningLine = result.winningLine;
//       } else if (room.board.every(cell => cell !== null)) {
//         room.status = "finished";
//         room.winner = "draw";
//         room.winningLine = null;
//       } else {
//         room.currentTurn =
//           room.currentTurn === "X" ? "O" : "X";
//       }

//       broadcastRoom(room);
//     } catch (error) {
//       console.error("MOVE ERROR:", error);
//       sendError(socket, "Unable to make move.");
//     }
//   });

//   // PLAY AGAIN
//   socket.on("play-again", (data = {}) => {
//     try {
//       const { playerId } = data;
//       const roomCode = normalizeRoomCode(data.roomCode);

//       const room = rooms.get(roomCode);

//       if (!room || room.status !== "finished") {
//         return sendError(socket, "Game is not finished yet.");
//       }

//       const player = findPlayer(room, playerId);

//       if (!player || player.socketId !== socket.id) {
//         return sendError(socket, "Invalid player.");
//       }

//       if (
//         room.players.length !== 2 ||
//         !room.players.every(p => p && p.connected)
//       ) {
//         return sendError(socket, "Both players must be connected.");
//       }

//       resetGame(room);
//       broadcastRoom(room);
//     } catch (error) {
//       console.error("PLAY AGAIN ERROR:", error);
//       sendError(socket, "Unable to restart game.");
//     }
//   });

//   // LEAVE ROOM
//   socket.on("leave-room", (data = {}) => {
//     try {
//       const { playerId } = data;
//       const roomCode = normalizeRoomCode(data.roomCode);

//       const room = rooms.get(roomCode);
//       if (!room) return;

//       const player = findPlayer(room, playerId);

//       if (!player || player.socketId !== socket.id) return;

//       // Notify the other player that voice chat has ended
//       room.players.forEach(other => {
//         if (
//           other &&
//           other.playerId !== playerId &&
//           other.connected &&
//           other.socketId
//         ) {
//           io.to(other.socketId).emit("voice-peer-left");
//         }
//       });

//       socket.leave(roomCode);
//       removePlayer(room, playerId);
//     } catch (error) {
//       console.error("LEAVE ERROR:", error);
//     }
//   });

//   // WEBRTC SIGNALING
//   socket.on("voice-signal", (data = {}) => {
//     try {
//       const roomCode = normalizeRoomCode(data.roomCode);
//       const { playerId, type, payload } = data;

//       const allowedTypes = [
//         "offer",
//         "answer",
//         "candidate",
//         "hangup"
//       ];

//       if (!allowedTypes.includes(type)) {
//         return sendError(socket, "Invalid voice signal.");
//       }

//       const room = rooms.get(roomCode);

//       if (!room) {
//         return sendError(socket, "Voice chat room not found.");
//       }

//       const player = findPlayer(room, playerId);

//       if (
//         !player ||
//         player.socketId !== socket.id ||
//         !player.connected
//       ) {
//         return sendError(socket, "Invalid voice chat session.");
//       }

//       const opponent = room.players.find(
//         p => p && p.playerId !== playerId
//       );

//       if (!opponent || !opponent.connected || !opponent.socketId) {
//         return sendError(socket, "Your opponent is not connected.");
//       }

//       // Only relay signaling data to the other player
//       io.to(opponent.socketId).emit("voice-signal", {
//         from: player.symbol,
//         type,
//         payload
//       });

//       console.log("VOICE SIGNAL:", {
//         roomCode,
//         from: player.symbol,
//         type
//       });
//     } catch (error) {
//       console.error("VOICE SIGNAL ERROR:", error);
//       sendError(socket, "Voice signaling failed.");
//     }
//   });

//   // DISCONNECT
//   socket.on("disconnect", reason => {
//     console.log("PLAYER DISCONNECTED:", socket.id, reason);

//     for (const room of rooms.values()) {
//       const player = findPlayerBySocket(room, socket.id);

//       if (player) {
//         player.connected = false;
//         player.socketId = null;

//         const opponent = room.players.find(
//           p => p && p.playerId !== player.playerId
//         );

//         if (opponent && opponent.connected && opponent.socketId) {
//           io.to(opponent.socketId).emit("voice-peer-left");
//         }

//         broadcastRoom(room);
//         break;
//       }
//     }
//   });
// });

// // START SERVER
// server.listen(PORT, () => {
//   console.log("==================================");
//   console.log("TIC-TAC-TOE SERVER STARTED");
//   console.log("PORT:", PORT);
//   console.log("ALLOWED ORIGINS:", allowedOrigins);
//   console.log("VOICE CHAT: ENABLED");
//   console.log("==================================");
// });

