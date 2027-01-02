import { askClaude } from "@/lib/ask/claude";
import { askConfig } from "@/lib/ask/config";
import { parseQuestion } from "@/lib/ask/question";
import { isJson, refuse, streamLines } from "@/lib/ask/respond";
import { askData, takeQuestion } from "@/lib/ask/store";
import { currentUserId } from "@/lib/auth/session";
import { getBusiness } from "@/lib/profit/store";
import { agencyContextFor } from "@/lib/research/load";

// Sends one JSON object per line: {text}, then {end} or {problem}.
export async function POST(request: Request) {
  if (!isJson(request)) return refuse(415, "That request was not understood.");
  const userId = await currentUserId();
  const context = userId ? await agencyContextFor(userId) : null;
  if (!userId || !context) return refuse(401, "You are signed out. Sign in, then try again.");
  const config = askConfig();
  if (!config) return refuse(503, "No Claude key is set up yet.");
  const question = parseQuestion(await request.json().catch(() => null));
  if (!question) return refuse(400, "That question is too long or empty. Shorten it and try again.");
  const data = await askData(userId, await getBusiness(userId));
  if (!data) return refuse(404, "Your business was not found. Reload the page.");
  const turn = await takeQuestion(userId, context.orgId, config.dailyLimit);
  if (!turn.ok) return refuse(429, `You have used all ${config.dailyLimit} questions for now. More become available as the last 24 hours pass.`);

  return streamLines(request, async (send, signal) => {
    send({ left: turn.left });
    for await (const event of askClaude(config, data, question.turns, signal)) send(event);
  });
}
