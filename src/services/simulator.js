import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { makeCommentary } from "./aiService.js";
import { scoreOver } from "./predictionService.js";
import { broadcastBall } from "../sockets/matchSocket.js";
const outcomes = [0, 0, 1, 1, 2, 2, 3, 4, 4, 6, "W"];
let timer = null;
let running = false;
const state = { over: 0, legalBall: 0, overRuns: 0, innings: 1, wickets: 0, completed: false, };
export async function ensureDemoMatch() {
  let match = await Match.findOne({ matchId: "demo" });
  if (!match)
    match = await Match.create({
      matchId: "demo",
      teamA: "India",
      teamB: "Australia",
    });
  const last = await Ball.findOne({ matchId: "demo" }).sort({ seq: -1 });
  if (last) {
    state.innings = last.innings;
    state.over = last.over;
    state.legalBall = last.legal ? last.ball : Math.min(5, last.ball - 1);
    if (state.legalBall >= 6) {
      state.over += 1;
      state.legalBall = 0;
      state.overRuns = 0;
    }
    const inningsBalls = await Ball.find({
      matchId: "demo",
      innings: state.innings,
    }).lean();

    // Restore total wickets in the current innings
    state.wickets = inningsBalls.filter((b) => b.wicket).length;

    // Restore runs in the current over
    const current = inningsBalls.filter((b) => b.over === state.over);

    state.overRuns = current.reduce(
      (sum, b) => sum + b.runs + (b.extraRuns || 0),
      0,
    );
  }
    // Check whether the restored innings was already completed
  if (state.wickets >= 10 || state.over >= match.totalOvers) {
    if (state.innings === 1) {
      state.innings = 2;
      state.over = 0;
      state.legalBall = 0;
      state.overRuns = 0;
      state.wickets = 0;

      console.log("Resuming second innings");
    } else {
      state.completed = true;
      console.log("Match already completed!");
    }
  }
  return match;
}
export function startSimulator(io) {
  if (running || state.completed) return;
  running = true;
  const tick = async () => {
    if (!running) return;
    try {
      const match = await Match.findOne({ matchId: "demo" });
      if (!match) return;
      const outcome = outcomes[Math.floor(Math.random() * outcomes.length)];
      const wicket = outcome === "W";
      const runs = wicket ? 0 : outcome;
      const legal = true;
      const ballNo = state.legalBall + 1;
      const ball = await Ball.create({
        matchId: "demo",
        seq: match.currentSeq + 1,
        innings: state.innings,
        over: state.over,
        ball: ballNo,
        runs,
        wicket,
        legal,
        batsman: "R. Sharma",
        bowler: "P. Cummins",
      });
      match.currentSeq = ball.seq;
      await match.save();
      state.overRuns += runs;
      state.legalBall += 1;
      if (wicket) {
        state.wickets += 1;
      }
      // Broadcast first. AI work is deliberately detached from the delivery path.
      broadcastBall("demo", { type: "ball", ...ball.toObject() });
      makeCommentary(ball.toObject())
        .then(async (commentary) => {
          await Ball.updateOne({ _id: ball._id }, { $set: { commentary } });
          io.to("match:demo").emit("commentary", { seq: ball.seq, commentary });
        })
        .catch(() => {});
      // Complete the over
if (state.legalBall === 6) {
  await scoreOver(
    "demo",
    state.innings,
    state.over,
    state.overRuns
  );

  io.to("match:demo").emit("over-complete", {
    innings: state.innings,
    over: state.over,
    runs: state.overRuns,
  });

  state.over += 1;
  state.legalBall = 0;
  state.overRuns = 0;
}

// Check innings completion
if (state.wickets >= 10 || state.over >= match.totalOvers) {
  if (state.innings === 1) {
    console.log("First innings completed!");

    state.innings = 2;
    state.over = 0;
    state.legalBall = 0;
    state.overRuns = 0;
    state.wickets = 0;

    io.to("match:demo").emit("innings-complete", {
      innings: 1,
    });
  } else {
    state.completed = true;
    running = false;
    console.log("Match completed! Both innings finished.");
    return;
  }
}
    } catch (error) {
      console.error("Simulator error:", error.message);
    } finally {
      if(running){

        timer = setTimeout(tick, 3000);
      }
    }
  };
  timer = setTimeout(tick, 1000);
}
export function stopSimulator() {
  running = false;
  if (timer) clearTimeout(timer);
}
