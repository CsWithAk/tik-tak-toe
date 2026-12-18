<div align="center">

# ✕ Tic-Tac-Toe ○

### Real-time multiplayer. Room-based gameplay. In-game chat and voice.

A browser-based multiplayer Tic-Tac-Toe game built with **React, Node.js, Express, Socket.IO, MongoDB, and WebRTC**.

[![GitHub repository](https://img.shields.io/badge/GitHub-CsWithAk%2Ftik--tak--toe-181717?style=for-the-badge&logo=github)](https://github.com/CsWithAk/tik-tak-toe)
[![Frontend](https://img.shields.io/badge/Frontend-React%2018-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Backend](https://img.shields.io/badge/Backend-Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Realtime](https://img.shields.io/badge/Realtime-Socket.IO-010101?style=for-the-badge&logo=socketdotio)](https://socket.io/)
[![Database](https://img.shields.io/badge/Database-MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)

**[Repository](https://github.com/CsWithAk/tik-tak-toe) · [Report a bug](https://github.com/CsWithAk/tik-tak-toe/issues) · [Request a feature](https://github.com/CsWithAk/tik-tak-toe/issues)**

</div>

---

## 📌 Table of Contents

- [About the Project](#-about-the-project)
- [Features](#-features)
- [How to Play](#-how-to-play)
- [Technology Stack](#-technology-stack)
- [Application Architecture](#-application-architecture)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Clone the Repository](#1-clone-the-repository)
  - [Configure the Backend](#2-configure-the-backend)
  - [Configure the Frontend](#3-configure-the-frontend)
  - [Run the Application](#4-run-the-application)
- [Environment Variables](#-environment-variables)
- [Real-Time Communication](#-real-time-communication)
- [Database Design](#-database-design)
- [Deployment Guide](#-deployment-guide)
- [Troubleshooting](#-troubleshooting)
- [Security Notes](#-security-notes)
- [Contributing](#-contributing)
- [Roadmap](#-roadmap)
- [License](#-license)
- [Author](#-author)

---

## 🎮 About the Project

**Tic-Tac-Toe** is a real-time, room-based multiplayer web application that lets two players challenge each other online. One player creates a game room and shares its unique six-character room code. The second player joins with that code, and both players can play together with synchronized game state.

The application goes beyond a basic local Tic-Tac-Toe game by providing:

- Live multiplayer gameplay using Socket.IO.
- Room creation and joining through a short room code.
- In-game text messaging.
- Peer-to-peer voice communication using WebRTC.
- MongoDB-backed game-room and chat-message persistence.
- Reconnection support and restoration of a saved player session.

The frontend and backend are maintained in separate folders: `client/` and `server/`.

## ✨ Features

### 🕹️ Multiplayer Gameplay
- Two-player online Tic-Tac-Toe.
- Create a new room or join an existing room.
- Unique six-character hexadecimal room codes.
- Player symbols are assigned as **X** and **O**.
- Real-time board and turn synchronization.
- Server-side game-state management.
- Win detection across rows, columns, and diagonals.
- Winning cells are identified when a player wins.
- Play-again and leave-game actions.

### 💬 Real-Time Text Chat
- Send messages to the other player inside the game.
- Messages are delivered in real time.
- Chat history is loaded when a player joins or reconnects.
- Message length is limited to 1,000 characters.
- Messages are associated with a room and sender.

### 🎙️ Peer-to-Peer Voice Chat
- Optional microphone-based voice communication.
- Browser microphone permission handling.
- WebRTC audio connection between the two players.
- Socket.IO is used for exchanging WebRTC signaling information.
- Microphone can be enabled or muted during a session.
- Connection status and microphone errors are displayed.

> **Network note:** The current WebRTC configuration uses Google's public STUN server. Some restrictive networks and NAT configurations may require a TURN server for reliable voice connectivity. Voice access also requires HTTPS in deployed environments (localhost is permitted for development).

### 🔄 Connection and Session Handling
- Socket.IO connection status is shown in the interface.
- Automatic reconnection is configured on the client.
- The active room and player session are stored in browser `sessionStorage`.
- A saved session can be used to request room rejoining after reconnection.
- Player connection status is reflected in the game interface.

### 🗄️ Data Persistence
- MongoDB is used to store game rooms and chat messages.
- Game-room state includes the board, turn, status, players, and winner.
- Room records have a 30-day expiry policy.
- Chat messages have a 30-day TTL policy.
- A lightweight in-memory room cache is used at runtime.

## 🧩 How to Play

1. Open the application in your browser.
2. Enter your player name.
3. Select **Create New Room** to start a room.
4. Share the generated room code with your opponent.
5. Your opponent enters their name and the room code, then selects **Join Room**.
6. Once both players are connected, the match begins.
7. Players take turns selecting empty cells on the 3 × 3 board.
8. The first player to align three symbols horizontally, vertically, or diagonally wins.
9. Use the in-game chat to exchange messages. Enable the microphone if you want to talk.
10. Select **Play Again** for another round or **Exit Game** to leave.

### Game rules

- The game is designed for two players.
- One player uses **X** and the other uses **O**.
- Players take turns.
- A move can only be made in an empty cell on the current player's turn.
- Three matching symbols in a row, column, or diagonal win the game.
- If all nine cells are filled without a winning combination, the result is a draw.

## 🛠️ Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 18 | Component-based user interface |
| Frontend tooling | Vite | Development server and production build |
| Language | JavaScript (ES modules in client) | Application logic |
| Styling | CSS | UI styling |
| Real-time client | Socket.IO Client 4 | Live game, chat, and signaling events |
| Backend | Node.js | JavaScript runtime |
| Server framework | Express 4 | HTTP server and health-check route |
| Real-time server | Socket.IO 4 | Multiplayer event communication |
| Database | MongoDB | Persistent game and chat data |
| ODM | Mongoose 8 | MongoDB schemas and database operations |
| Configuration | dotenv | Environment-variable loading |
| Cross-origin support | CORS | Frontend/backend origin configuration |
| Voice communication | WebRTC | Peer-to-peer audio |
| Connectivity discovery | STUN | WebRTC ICE candidate discovery |

## 🏗️ Application Architecture

```mermaid
flowchart TD
    A["Player 1 - Browser"] <-->|"Socket.IO events"| C["Node.js + Express + Socket.IO Server"]
    B["Player 2 - Browser"] <-->|"Socket.IO events"| C
    A <-->|"WebRTC audio (P2P)"| B
    C <-->|"Mongoose"| D[("MongoDB")]
    C --- E["Room state cache"]
    C --> F["Game state / chat / voice signaling"]
```

### Communication flow

1. The React application connects to the backend using Socket.IO.
2. A player creates a room or joins using a room code.
3. The backend validates the request and manages the room and player state.
4. Game-state updates are sent to the connected players.
5. Chat messages are relayed through Socket.IO and stored in MongoDB.
6. For voice chat, Socket.IO exchanges WebRTC offer, answer, and ICE-candidate signaling data. Audio travels peer-to-peer when the network permits it.
7. MongoDB stores room and message records so room data can be restored while it remains valid.

## 📁 Project Structure

The repository is organized into separate frontend and backend applications.

```text
tik-tak-toe/
│
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── Home.jsx            # Create/join room screen
│   │   │   ├── GameBoard.jsx       # Multiplayer game board
│   │   │   ├── Chat.jsx            # In-game text chat
│   │   │   ├── VoiceChat.jsx       # WebRTC voice chat
│   │   │   └── ...                 # Supporting UI components/styles
│   │   ├── App.jsx                 # Main app and Socket.IO integration
│   │   ├── App.css                 # Main application styles
│   │   └── main.jsx                # React entry point
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── server/                         # Node.js + Express backend
│   ├── server.js                   # HTTP, Socket.IO, game and chat logic
│   └── package.json
│
└── README.md
```

> The tree highlights the principal files and components. Supporting component files and styles may be present in the repository but are abbreviated above.

## 🚀 Getting Started

Follow these instructions to run the project locally.

### Prerequisites

Install the following tools before starting:

- [Node.js](https://nodejs.org/) (a current LTS release is recommended).
- npm (included with Node.js).
- [MongoDB Atlas](https://www.mongodb.com/atlas) account or a reachable MongoDB instance.
- [Git](https://git-scm.com/).
- A modern browser with WebRTC and microphone support.

### 1. Clone the Repository

```bash
git clone https://github.com/CsWithAk/tik-tak-toe.git
cd tik-tak-toe
```

### 2. Configure the Backend

Open a terminal in the project root:

```bash
cd server
npm install
```

Create a `.env` file inside the `server/` directory:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/<database-name>
CLIENT_URL=http://localhost:5173
```

Replace the MongoDB URI placeholder with your own connection string. Do not commit your `.env` file.

Start the backend:

```bash
# Development mode (Node.js watch mode)
npm run dev
```

Or run the normal start command:

```bash
npm start
```

The backend listens on port `5000` by default.

**Backend health check:** Open `http://localhost:5000/` in your browser. The server responds with a JSON status indicating whether the service is running, the database connection state, and the active room count.

### 3. Configure the Frontend

Open a second terminal from the project root:

```bash
cd client
npm install
```

Create a `.env` file inside the `client/` directory:

```env
VITE_SERVER_URL=http://localhost:5000
```

The frontend already uses `http://localhost:5000` as its fallback server URL, so this variable is optional for local development. It is useful when the backend is hosted at a different address.

### 4. Run the Application

Make sure the backend is running, then start the frontend:

```bash
# Run inside client/
npm run dev
```

Open the local Vite URL shown in your terminal. With the default Vite configuration, it is:

```text
http://localhost:5173
```

### Available scripts

**Client (`client/package.json`)**

| Command | Description |
|---|---|
| `npm run dev` | Starts the Vite development server |
| `npm run build` | Creates the production frontend build |
| `npm run preview` | Previews the production build locally |

**Server (`server/package.json`)**

| Command | Description |
|---|---|
| `npm run dev` | Starts the backend with Node.js watch mode |
| `npm start` | Starts the backend normally |

## 🔐 Environment Variables

### Backend — `server/.env`

| Variable | Required | Description | Example |
|---|---|---|---|
| `PORT` | No | HTTP server port; defaults to `5000` | `5000` |
| `MONGODB_URI` | Yes for database persistence | MongoDB connection string | `mongodb+srv://...` |
| `CLIENT_URL` | Recommended | Allowed frontend origin(s), comma-separated | `http://localhost:5173` |

### Frontend — `client/.env`

| Variable | Required | Description | Example |
|---|---|---|---|
| `VITE_SERVER_URL` | No | Backend URL; defaults to `http://localhost:5000` | `http://localhost:5000` |

For multiple allowed frontend origins, set `CLIENT_URL` as a comma-separated list:

```env
CLIENT_URL=http://localhost:5173,https://your-frontend-domain.example
```

Vite exposes variables prefixed with `VITE_` to client-side code. Never put secrets, database credentials, or private API keys in frontend environment variables.

## 🔌 Real-Time Communication

The application uses Socket.IO events for game-room management, game updates, text chat, reconnection, and WebRTC signaling.

### Client-to-server events

The following event names are used by the client:

| Event | Purpose |
|---|---|
| `create-room` | Create a new room using the player's ID and name |
| `join-room` | Join an existing room using its room code |
| `make-move` | Submit a board-cell move |
| `play-again` | Request another round |
| `leave-room` | Leave the current room |
| `rejoin-room` | Restore a previous room session |
| `send-message` | Send a text-chat message |
| `voice-signal` | Relay WebRTC signaling data |

### Server-to-client events

| Event | Purpose |
|---|---|
| `game-state` | Sends the latest game state to a player |
| `game-error` | Reports a game or room operation error |
| `chat-history` | Sends stored messages for the room |
| `new-message` | Delivers a newly sent chat message |
| `session-replaced` | Indicates that the player session was replaced |
| `voice-signal` | Delivers WebRTC signaling data |
| `voice-peer-left` | Notifies the client that the voice peer left |

> These are application-level Socket.IO events, not REST API endpoints. The documented HTTP route is the backend health check at `GET /`.

## 🗃️ Database Design

The backend defines two primary Mongoose models.

### Game

Stores the room and game state.

| Field | Description |
|---|---|
| `roomCode` | Unique six-character room identifier |
| `board` | Nine-cell board state |
| `currentTurn` | Current symbol (`X` or `O`) |
| `status` | `waiting`, `playing`, or `finished` |
| `winner` | Winning symbol, or `null` |
| `winningLine` | Board indexes that form the winning line |
| `players` | Player IDs, names, and assigned symbols |
| `lastActivity` | Last persisted room activity |
| `expiresAt` | Room expiry timestamp |

Room records use a MongoDB TTL index based on `expiresAt`. The backend sets the room expiry to 30 days after persistence.

### Message

Stores room chat messages.

| Field | Description |
|---|---|
| `roomCode` | Room associated with the message |
| `senderId` | ID of the sending player |
| `senderName` | Display name of the sender |
| `text` | Message text (maximum 1,000 characters) |
| `createdAt` | Message creation timestamp |

Chat records use a TTL index configured to expire messages after 30 days. The server loads up to the latest 100 messages for a room when synchronizing chat history.

## ☁️ Deployment Guide

The project can be deployed as two services:

- **Frontend:** a static-site hosting provider that supports Vite builds.
- **Backend:** a Node.js hosting provider that supports persistent HTTP/WebSocket connections.
- **Database:** MongoDB Atlas or another reachable MongoDB deployment.

### Frontend deployment settings

| Setting | Value |
|---|---|
| Root directory | `client` |
| Build command | `npm install && npm run build` |
| Output directory | `dist` |
| Environment variable | `VITE_SERVER_URL=https://<your-backend-domain>` |

### Backend deployment settings

| Setting | Value |
|---|---|
| Root directory | `server` |
| Install command | `npm install` |
| Start command | `npm start` |
| `PORT` | Use the hosting provider's assigned port, if required |
| `MONGODB_URI` | Your production MongoDB connection string |
| `CLIENT_URL` | Your deployed frontend origin |

### Deployment checklist

- [ ] Create a production MongoDB database.
- [ ] Configure the backend environment variables.
- [ ] Deploy the backend and verify its `GET /` health-check route.
- [ ] Configure `CLIENT_URL` with the exact frontend origin.
- [ ] Set `VITE_SERVER_URL` to the deployed backend URL.
- [ ] Build and deploy the frontend.
- [ ] Verify Socket.IO connectivity and room creation.
- [ ] Test joining from a second browser/device.
- [ ] Test text chat and reconnection.
- [ ] Test microphone permissions and voice connectivity over HTTPS.
- [ ] Configure a TURN service if users' networks require relay connectivity.

Hosting providers may require additional WebSocket, CORS, or health-check configuration. Follow the selected provider's current deployment documentation.

## 🧰 Troubleshooting

| Problem | Possible cause | What to check |
|---|---|---|
| Frontend cannot connect | Backend is stopped or URL is incorrect | Check `VITE_SERVER_URL` and backend availability |
| Database shows disconnected | Invalid URI or network access is blocked | Verify `MONGODB_URI`, credentials, and Atlas network access |
| Room cannot be joined | Invalid, expired, or unavailable room code | Confirm the six-character code and that the room still exists |
| Browser shows a CORS error | Frontend origin is not allowed | Add the exact frontend origin to `CLIENT_URL` |
| Voice chat does not connect | Microphone permission, HTTPS, STUN/TURN, or NAT issue | Allow microphone access; test on HTTPS; configure TURN if needed |
| Microphone is unavailable | No microphone or permission denied | Check browser permissions and device input settings |
| Reconnection does not restore a match | Saved session or room state is unavailable | Refresh the session and verify that the room has not expired |

## 🛡️ Security Notes

- Keep `.env` files out of version control.
- Never publish MongoDB credentials or private connection strings.
- Restrict MongoDB network access and use a database user with only the permissions required by the application.
- Configure `CLIENT_URL` with trusted production origins rather than allowing every origin.
- Deploy microphone and WebRTC functionality over HTTPS.
- Treat room codes as identifiers, not as authentication credentials.
- Review and validate all client-provided data on the server before production use.

## 🤝 Contributing

Contributions, suggestions, and bug reports are welcome.

1. Fork the repository.
2. Create a feature branch:

   ```bash
   git checkout -b feature/your-feature-name
   ```

3. Make your changes and test them locally.
4. Commit your work:

   ```bash
   git commit -m "Add: describe your change"
   ```

5. Push your branch:

   ```bash
   git push origin feature/your-feature-name
   ```

6. Open a Pull Request with a clear description of the changes.

For bugs or feature suggestions, [open a GitHub issue](https://github.com/CsWithAk/tik-tak-toe/issues).

## 🗺️ Roadmap

Potential improvements for future releases:

- [ ] Add a dedicated TURN-server configuration for improved voice connectivity.
- [ ] Add automated frontend and backend tests.
- [ ] Add match history and player statistics.
- [ ] Improve accessibility and keyboard navigation.
- [ ] Add stronger player identity and room-access controls.
- [ ] Add deployment and uptime monitoring.
- [ ] Add an optional spectator mode.

*The roadmap lists possible future enhancements; it does not imply that these features are currently implemented.*

## 📄 License

No license file was visible in the repository at the time this README was prepared. Unless a license is added, the repository should not be assumed to grant permission for reuse, modification, or redistribution.

To make the project open source, add a license such as the [MIT License](https://choosealicense.com/licenses/mit/) after deciding which terms you want to use.

## 👨‍💻 Author

<div align="center">

### Amit Kumar

**Full-Stack Developer | CSE Student**

[![GitHub](https://img.shields.io/badge/GitHub-CsWithAk-181717?style=for-the-badge&logo=github)](https://github.com/CsWithAk)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin)](https://www.linkedin.com/in/cswithak/)

If you find this project useful, consider giving the repository a ⭐ on GitHub.

</div>

---

<div align="center">

**Built with ❤️ by Amit Kumar**

*Challenge your friend. Play in real time.*

</div>
