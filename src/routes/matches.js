import { Router } from "express";
import rateLimit from "express-rate-limit";
import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import Prediction from "../models/Prediction.js";
import Chat from "../models/Chat.js";
import { requireAuth, requireAdmin } from "../middleware/auth.js";
import { moderateText, answerFromFacts } from "../services/aiService.js";
import { startSimulator } from "../services/simulator.js";
const router = Router();
const chatLimiter = rateLimit({
  windowMs: 10_000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Chat rate limit: maximum 5 messages per 10 seconds" },
});
router.get("/", async (_req, res, next) => {
  try {
    res.json(await Match.find().lean());
  } catch (e) {
    next(e);
  }
});
router.get("/:id/balls", async (req, res, next) => {
  try {
    const since = Math.max(0, Number(req.query.since || 0));
    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .limit(1000)
      .lean();
    res.json({ balls });
  } catch (e) {
    next(e);
  }
});
router.post("/:id/predictions", requireAuth, async (req, res, next) => {
  try {
    const { innings, over, bucket } = req.body;
    if (!["0-5", "6-10", "11+"].includes(bucket))
      return res
        .status(400)
        .json({ message: "bucket must be 0-5, 6-10 or 11+" });
    if (
      !Number.isInteger(Number(innings)) ||
      !Number.isInteger(Number(over)) ||
      Number(over) < 0
    )
      return res
        .status(400)
        .json({ message: "Valid innings and over are required" });
    const latest = await Ball.findOne({
      matchId: req.params.id,
      innings: Number(innings),
    }).sort({ seq: -1 });
    if (
      latest &&
      (latest.over > Number(over) ||
        (latest.over === Number(over) && latest.ball > 0))
    )
      return res
        .status(409)
        .json({ message: "Predictions are locked once the over starts" });
    const prediction = await Prediction.create({
      userId: req.user._id,
      matchId: req.params.id,
      innings: Number(innings),
      over: Number(over),
      bucket,
    });
    res.status(201).json({ prediction });
  } catch (e) {
    if (e.code === 11000)
      return res
        .status(409)
        .json({ message: "You already predicted this over" });
    next(e);
  }
});
router.get("/:id/leaderboard", async (req, res, next) => {
  try {
    const rows = await Prediction.aggregate([
      { $match: { matchId: req.params.id } },
      { $group: { _id: "$userId", points: { $sum: "$points" } } },
      { $sort: { points: -1 } },
      { $limit: 50 },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: "$user" },
      { $project: { _id: 0, userId: "$_id", name: "$user.name", points: 1 } },
    ]);
    res.json({ leaderboard: rows });
  } catch (e) {
    next(e);
  }
});
router.get("/:id/chat", requireAuth, async (req, res, next) => {
  try {
    const chats = await Chat.find({ matchId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ chats: chats.reverse() });
  } catch (e) {
    next(e);
  }
});
router.post("/:id/chat", requireAuth, chatLimiter, async (req, res, next) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text || text.length > 500)
      return res
        .status(400)
        .json({ message: "Message must contain 1–500 characters" });
    const allowed = await moderateText(text);
    if (!allowed)
      return res
        .status(422)
        .json({ message: "Message blocked by AI moderation" });
    const chat = await Chat.create({
      matchId: req.params.id,
      userId: req.user._id,
      userName: req.user.name,
      text,
    });
    req.app
      .get("io")
      .to(`match:${req.params.id}`)
      .emit("chat", chat.toObject());
    res.status(201).json({ chat });
  } catch (e) {
    next(e);
  }
});
router.post("/:id/ask", requireAuth, async (req, res, next) => {
  try {
    const question = String(req.body.question || "").trim();

    if (!question)
      return res.status(400).json({ message: "question is required" });

    const balls = await Ball.find({ matchId: req.params.id })
      .sort({ seq: 1 })
      .lean();

    if (!balls.length)
      return res.json({
        answer: "I don't have enough match data to answer that question.",
      });

    const byBatter = new Map();

    let totalRuns = 0,
      wickets = 0,
      legalBalls = 0;

    for (const b of balls) {
      const stat = byBatter.get(b.batsman) || {
        player: b.batsman,
        runs: 0,
        balls: 0,
      };

      stat.runs += b.runs;

      if (b.legal) stat.balls += 1;

      byBatter.set(b.batsman, stat);

      totalRuns += b.runs + b.extraRuns;

      if (b.wicket) wickets++;

      if (b.legal) legalBalls++;
    }

    const batters = [...byBatter.values()].sort(
      (a, b) => b.runs - a.runs
    );

    const facts = [
      {
        totalRuns,
        wickets,
        legalBalls,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
        topScorer: batters[0] || null,
        batting: batters,
      },
    ];

    res.json({
      answer: await answerFromFacts(question, facts),
    });

  } catch (e) {
    next(e);
  }
});
router.post(
  "/:id/simulate",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (req.params.id !== "demo")
        return res
          .status(404)
          .json({ message: "Only demo match is available" });
      startSimulator(req.app.get("io"));
      res.json({ message: "Simulator is running" });
    } catch (e) {
      next(e);
    }
  },
);
export default router;
