import http from "node:http";

// A pretend Claude for tests. It keeps what it was sent and answers by what the last question says.
export async function startFakeClaude(port = 0) {
  const seen: { headers: http.IncomingHttpHeaders; url: string; body: Record<string, unknown> & { system: { text: string }[]; messages: { role: string; content: string }[] } }[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", async () => {
      const body = JSON.parse(raw);
      seen.push({ headers: req.headers, url: req.url!, body });
      const question: string = body.messages.at(-1).content;
      const fail = /^error (\d+)/.exec(question);
      if (fail) {
        res.writeHead(Number(fail[1]), { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: question.includes("credit") ? "Your credit balance is too low" : "secret detail" } }));
      }
      res.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type: string, data: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      const text = question.startsWith("Plan this week") ? "Here is the order I suggest.\n\n- **Limit first:** know what one order can cost\n- **Then the ads:** three different openings\n\n@Meera: Write 3 ads for Test Skincare, each with a different opening. Keep the main point in the first 125 characters.\n@Rohan: Suggest a safe daily test budget for Test Skincare and show the sum." : "Start with **your costs**. <b>Plain text</b>\n\n- Enter the order value\n- Check the margin";
      for (const piece of text.match(/[\s\S]{1,12}/g)!) {
        send("content_block_delta", { index: 0, delta: { type: "text_delta", text: piece } });
        await new Promise((r) => setTimeout(r, question.startsWith("slow") ? 400 : 5));
      }
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: question.startsWith("decline") ? "refusal" : question.startsWith("long") ? "max_tokens" : "end_turn", stop_sequence: null }, usage: { output_tokens: 9 } });
      send("message_stop", {});
      res.end();
    });
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}`, seen, close: () => server.close() };
}
