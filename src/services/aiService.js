import { GoogleGenerativeAI } from "@google/generative-ai";
let model;
function getModel() {

  console.log(
    "Gemini API key available:",
    Boolean(process.env.GEMINI_API_KEY)
  );

  if (!process.env.GEMINI_API_KEY) return null;
  if (!model)
    model = new GoogleGenerativeAI(
      process.env.GEMINI_API_KEY,
    ).getGenerativeModel({ model: "gemini-3.5-flash-lite" });
  return model;
}
export async function makeCommentary(ball) {
  const ai = getModel();
  if (!ai)
    return `${ball.wicket ? "WICKET!" : `${ball.runs} run(s).`} ${ball.over}.${ball.ball} — ${ball.batsman} faces ${ball.bowler}.`;
  try {
    const prompt = `Write one concise cricket commentary sentence using ONLY these facts. Do not add any other facts or infer match context. Facts: ${JSON.stringify({ over: ball.over, ball: ball.ball, runs: ball.runs, wicket: ball.wicket, extraType: ball.extraType, batsman: ball.batsman, bowler: ball.bowler })}`;
    const result = await ai.generateContent(prompt);
    return result.response.text().trim().slice(0, 240);
  } catch {
    return `${ball.wicket ? "Wicket!" : `${ball.runs} run(s).`} Delivery ${ball.over}.${ball.ball}.`;
  }
}
export async function moderateText(text) {
  const ai = getModel();
  const fallback = /\b(fuck|shit|bitch|asshole|idiot)\b/i.test(text);
  if (!ai) return !fallback;
  try {
    const result = await ai.generateContent(
      `Classify this fan chat message for abusive, hateful, threatening or sexually harassing content. Reply with exactly SAFE or BLOCK. Message: ${JSON.stringify(text)}`,
    );
    return result.response.text().trim().toUpperCase().startsWith("SAFE");
  } catch {
    return !fallback;
  }
}
export async function answerFromFacts(question, facts) {
  const ai = getModel();

  if (!facts || !facts.length) {
    return "I don't have enough match data to answer that question.";
  }

  if (!ai) {
    console.error("Gemini API key is missing");

    return "AI answers are currently unavailable. Please check the live scorecard.";
  }

  const prompt = `
    Answer the question using ONLY the supplied JSON match facts.

    Never invent a number, player, event or statistic.

    If the facts do not contain the answer,
    say you do not have enough match data.

    Facts: ${JSON.stringify(facts)}

    Question: ${question}
  `;

  try {
    const result = await ai.generateContent(prompt);

    const answer = result.response.text().trim();

    console.log("Gemini generated answer:", answer);

    return answer;

  } catch (error) {
    console.error("Gemini Ask AI Error:", error.message);
    console.error("Gemini error details:", error);

    return "I can't answer that right now because the match assistant is unavailable.";
  }
}
