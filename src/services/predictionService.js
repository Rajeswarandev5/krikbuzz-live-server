import Prediction from "../models/Prediction.js";
export function bucketFor(runs) {
  return runs <= 5 ? "0-5" : runs <= 10 ? "6-10" : "11+";
}
export async function scoreOver(matchId, innings, over, totalRuns) {
  const actual = bucketFor(totalRuns);
  const rows = await Prediction.find({ matchId, innings, over, scored: false });
  for (const row of rows) {
    const buckets = ["0-5", "6-10", "11+"];
    const distance = Math.abs(
      buckets.indexOf(row.bucket) - buckets.indexOf(actual),
    );
    row.points = distance === 0 ? 10 : distance === 1 ? 3 : 0;
    row.scored = true;
    await row.save();
  }
}
