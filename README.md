# Krikbuzz Live – Backend

Node.js and Express backend for Krikbuzz Live, a real-time cricket match centre built with MongoDB, Socket.IO, and Gemini AI.

## Tech Stack

- Node.js
- Express.js
- MongoDB and Mongoose
- Socket.IO
- JWT Authentication
- Gemini API
- Express Rate Limit

## Features

- User signup and login with JWT authentication.
- Role-based access for admins and fans.
- Cricket match and ball-by-ball data management.
- Automated demo match simulator.
- Real-time score broadcasting using Socket.IO.
- Reconnect replay using delivery sequence numbers.
- Fan predictions and leaderboard.
- Fan chat with AI moderation.
- Gemini-powered cricket commentary.
- AI-powered Ask the Match feature.
- Deterministic fallback commentary and moderation when Gemini is unavailable.

## Project Setup

### 1. Clone the repository

```bash
git clone https://github.com/Rajeswarandev5/krikbuzz-live-server.git
cd krikbuzz-live-server
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the backend root directory.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_long_random_secret
GEMINI_API_KEY=your_gemini_api_key
ADMIN_EMAIL=admin@example.com
CLIENT_URL=http://localhost:5173
SIMULATOR_ENABLED=true
```

Replace the placeholder values with your actual configuration.

### 4. Start the development server

```bash
npm run dev
```

The backend runs at:

`http://localhost:5000`

Health check:

`http://localhost:5000/api/health`

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/signup` | Register a user |
| POST | `/api/auth/login` | Authenticate a user |

### Matches

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/matches` | Get matches |
| GET | `/api/matches/:id/balls?since=0` | Get ball history |
| POST | `/api/matches/:id/simulate` | Simulate a delivery (admin only) |

### Predictions and Leaderboard

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/matches/:id/predictions` | Submit a prediction |
| GET | `/api/matches/:id/leaderboard` | Get leaderboard |

### Fan Chat and AI

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/matches/:id/chat` | Get chat history |
| POST | `/api/matches/:id/chat` | Send a chat message |
| POST | `/api/matches/:id/ask` | Ask questions about the match |

## Socket.IO Integration

Socket.IO runs at:

`/ws`

Connection parameters:

- `matchId`: Match identifier.
- `since`: Last received delivery sequence number.
- `auth.token`: JWT authentication token.

Example:

```javascript
const socket = io(BACKEND_URL, {
  path: "/ws",
  auth: {
    token: jwtToken,
  },
  query: {
    matchId: "demo",
    since: 0,
  },
});
```

### Reliable Delivery Replay

- Every delivery is stored with a unique `(matchId, seq)` index.
- Clients send their last received sequence number when reconnecting.
- The server joins the match room before replaying missed deliveries.
- Live events are buffered during replay.
- Persisted deliveries are replayed in ascending sequence order.
- Buffered events are flushed with sequence-based deduplication.

## Simulator

The demo simulator automatically generates a legal delivery every three seconds.

- Six legal balls complete an over.
- Match state and ball information are persisted in MongoDB.
- Score updates are broadcast using Socket.IO.
- AI commentary is generated asynchronously after the score update.

Disable the simulator using:

```env
SIMULATOR_ENABLED=false
```

## AI Integration

Gemini is used for:

- Ball-by-ball commentary.
- Fan chat moderation.
- Ask-the-match questions.

AI commentary does not calculate the actual cricket score. Score calculation remains in backend application logic.

When Gemini is unavailable, deterministic fallback logic is used where implemented.

## Authentication

Protected HTTP routes require:

```http
Authorization: Bearer <token>
```

The Socket.IO connection uses the JWT through `auth.token`.

## Deployment – Render

1. Create a new Web Service in Render.
2. Connect the backend GitHub repository.
3. Set Root Directory to `backend` if deploying from a monorepo.
4. Set Build Command:

```bash
npm install
```

5. Set Start Command:

```bash
npm start
```

6. Configure the required environment variables.
7. Set `CLIENT_URL` to your deployed frontend origin.

Example:

```env
CLIENT_URL=https://krikbuzz-live-client-hdc2.vercel.app
```

## Production Hardening

Recommended improvements before scaling:

- Automated integration and load testing.
- Redis-backed rate limiting.
- Redis Socket.IO adapter for multi-instance deployments.
- Durable simulator leader election.
- Transaction-based prediction locking.
- More complete innings, player and extras accounting.
- Multi-client WebSocket testing.

The demo simulator currently uses an in-process timer. Run a single backend instance unless simulator leader election is implemented.

## Repository

[GitHub – Krikbuzz Live Backend](https://github.com/Rajeswarandev5/krikbuzz-live-server)
