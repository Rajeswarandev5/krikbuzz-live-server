import mongoose from "mongoose";
const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    innings: { type: Number, default: 1 },
    over: { type: Number, required: true },
    ball: { type: Number, required: true },
    runs: { type: Number, default: 0 },
    batsman: { type: String, default: " batter" },
    bowler: { type: String, default: " bowler" },
    wicket: { type: Boolean, default: false },
    extraType: { type: String, default: null },
    extraRuns: { type: Number, default: 0 },
    legal: { type: Boolean, default: true },
    commentary: { type: String, default: "" },
    cycle: { type: Number, default: 1 },
  },
  { timestamps: true },
);
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
export default mongoose.model("Ball", ballSchema);
