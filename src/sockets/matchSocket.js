import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Ball from "../models/Ball.js";
const subscribers = new Map();
export function broadcastBall(matchId, event) {
  const listeners = subscribers.get(matchId);
  if (!listeners) return;
  for (const listener of listeners) listener.send(event);
}
export function configureSockets(io) {
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) return next(new Error("Authentication required"));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.id);
      if (!user) return next(new Error("Invalid user"));
      socket.user = user;
      next();
    } catch {
      next(new Error("Invalid token"));
    }
  });
  io.on("connection", async (socket) => {
    const matchId = String(socket.handshake.query.matchId || "demo");
    const since = Math.max(0, Number(socket.handshake.query.since || 0));
    socket.join(`match:${matchId}`);
    let replaying = true;
    const buffered = [];
    const rawEmit = socket.emit.bind(socket);
    let lastSeq = since;
    const listener = {
      send(event) {
        if (replaying) buffered.push(event);
        else if (event.seq > lastSeq) {
          rawEmit("ball", event);
          lastSeq = event.seq;
        }
      },
    };
    if (!subscribers.has(matchId)) subscribers.set(matchId, new Set());
    subscribers.get(matchId).add(listener);
    try {
      let cursor = since;
      while (true) {
        const page = await Ball.find({ matchId, seq: { $gt: cursor } })
          .sort({ seq: 1 })
          .limit(500)
          .lean();
        if (!page.length) break;
        for (const ball of page) {
          if (ball.seq > lastSeq) rawEmit("ball", { type: "ball", ...ball });
          lastSeq = Math.max(lastSeq, ball.seq);
          cursor = ball.seq;
        }
        if (page.length < 500) break;
      }
      replaying = false;
      buffered
        .sort((a, b) => a.seq - b.seq)
        .forEach((event) => {
          if (event.seq > lastSeq) {
            rawEmit("ball", event);
            lastSeq = event.seq;
          }
        });
    } catch {
      rawEmit("replay-error", { message: "Unable to replay missed balls" });
      replaying = false;
    }
    socket.on("disconnect", () => {
      subscribers.get(matchId)?.delete(listener);
      if (subscribers.get(matchId)?.size === 0) subscribers.delete(matchId);
    });
  });
}
