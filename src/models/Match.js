import mongoose from "mongoose";
const matchSchema = new mongoose.Schema(
  {
    matchId: { type: String, unique: true, required: true },
    teamA: { type: String, default: "India" },
    teamB: { type: String, default: "Australia" },
    status: { type: String, enum: ["live", "completed"], default: "live" },
    innings: { type: Number, default: 1 },
    currentSeq: { type: Number, default: 0 },
    totalOvers: { type: Number, default: 20 },
  },
  { timestamps: true },
);
export default mongoose.model("Match", matchSchema);
