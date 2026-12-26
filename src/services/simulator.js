import Match from "../models/Match.js";
import Ball from "../models/Ball.js";
import { makeCommentary } from "./aiService.js";
import { scoreOver } from "./predictionService.js";
import { broadcastBall } from "../sockets/matchSocket.js";
const outcomes = [0, 0, 1, 1, 2, 2, 3, 4, 4, 6, "W"];
let timer = null;
let running = false;
const state = { over: 0, legalBall: 0, overRuns: 0, innings: 1, wickets: 0, cycle: 1, };

function resetInnings(innings) {
  state.innings = innings;
  state.over = 0;
  state.legalBall = 0;
  state.overRuns = 0;
  state.wickets = 0;
}

export async function ensureDemoMatch() {
  let match = await Match.findOne({ matchId: "demo" });

  if (!match) {
    match = await Match.create({
      matchId: "demo",
      teamA: "India",
      teamB: "Australia",
    });
  }

  const last = await Ball.findOne({ matchId: "demo" })
    .sort({ seq: -1 })
    .lean();

  if (!last) {
    state.cycle = 1;
    resetInnings(1);
    return match;
  }

  // Restore the latest cycle and innings
  state.cycle = Number(last.cycle ?? 1);
  state.innings = Number(last.innings);
  state.over = Number(last.over);
  state.legalBall = last.legal
    ? Number(last.ball)
    : Math.min(5, Number(last.ball) - 1);

  if (state.legalBall >= 6) {
    state.over += 1;
    state.legalBall = 0;
  }

  // Fetch only the current cycle and innings
  const cycleFilter =
    state.cycle === 1
      ? {
          $or: [{ cycle: 1 }, { cycle: { $exists: false } }],
        }
      : { cycle: state.cycle };

  const inningsBalls = await Ball.find({
    matchId: "demo",
    innings: state.innings,
    ...cycleFilter,
  }).lean();

  state.wickets = inningsBalls.filter(
    (b) => b.wicket
  ).length;

  const currentOverBalls = inningsBalls.filter(
    (b) => b.over === state.over
  );

  state.overRuns = currentOverBalls.reduce(
    (sum, b) => sum + b.runs + (b.extraRuns || 0),
    0
  );

  // If the previous innings was completed before restart,
  // move to the correct next innings or cycle.
  if (
    state.wickets >= 10 ||
    state.over >= match.totalOvers
  ) {
    if (state.innings === 1) {
      resetInnings(2);
    } else {
      state.cycle += 1;
      resetInnings(1);
    }
  }

  console.log("Restored match state:", state);

  return match;
}
export function startSimulator(io) {
  if (running) return;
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
        cycle: state.cycle,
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
   // Check whether the over is completed
const overCompleted = state.legalBall === 6;

if (overCompleted) {
  await scoreOver(
    "demo",
    state.innings,
    state.over,
    state.overRuns
  );

  io.to("match:demo").emit("over-complete", {
    cycle: state.cycle,
    innings: state.innings,
    over: state.over,
    runs: state.overRuns,
  });

  state.over += 1;
  state.legalBall = 0;
  state.overRuns = 0;
}

// Check whether the innings is completed
const inningsCompleted =
  state.wickets >= 10 ||
  state.over >= match.totalOvers;

if (inningsCompleted) {

  // Score the incomplete over if the innings ended
  // because the 10th wicket fell before the over finished.
  if (!overCompleted && state.legalBall > 0) {
    await scoreOver(
      "demo",
      state.innings,
      state.over,
      state.overRuns
    );

    io.to("match:demo").emit("over-complete", {
      cycle: state.cycle,
      innings: state.innings,
      over: state.over,
      runs: state.overRuns,
    });
  }

  io.to("match:demo").emit("innings-complete", {
    cycle: state.cycle,
    innings: state.innings,
  });

  if (state.innings === 1) {

    // Start second innings
    console.log("Starting second innings");

    resetInnings(2);

  } else {

    // Both innings finished. Start a new match cycle.
    console.log(
      `Cycle ${state.cycle} completed. Starting next cycle.`
    );

    state.cycle += 1;

    resetInnings(1);

    io.to("match:demo").emit("new-match", {
      cycle: state.cycle,
      matchId: "demo",
      teamA: "India",
      teamB: "Australia",
    });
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
