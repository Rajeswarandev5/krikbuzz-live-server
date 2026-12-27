import "dotenv/config";
import express from "express";
import http from "http";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { Server } from "socket.io";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.js";
import matchRoutes from "./routes/matches.js";
import { configureSockets } from "./sockets/matchSocket.js";
import { ensureDemoMatch, startSimulator } from "./services/simulator.js";
const app = express();
const server = http.createServer(app);
const allowed = (process.env.CLIENT_URL || "http://localhost:5173").split(",").split(",").map((url) => url.trim());
const io = new Server(server, {
  path: "/ws",
  cors: { origin: allowed, methods: ["GET", "POST"] },
});
app.set("io", io);
app.use(cors({ origin: allowed, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Internal server error" });
});
async function boot() {
  await connectDB();
  await ensureDemoMatch();
  configureSockets(io);
  if (process.env.SIMULATOR_ENABLED !== "false") startSimulator(io);
  const port = process.env.PORT || 5000;
  server.listen(port, () => console.log(`Krikbuzz API listening on ${port}`));
}
boot().catch((err) => {
  console.error("Startup failed:", err);
  process.exit(1);
});
