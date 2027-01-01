import { useEffect, useRef, useState } from "react";
import { ApiError, type Personal } from "./api.ts";

type Choice = "remove" | "send";
// Sends once. If the backend spots personal details, waits for the person to decide, then sends again.
export function usePersonal() {
  const [found, setFound] = useState<Personal[] | null>(null);
  const decide = useRef<(c: Choice | null) => void>(() => {});
  async function ask<T>(send: (choice?: Choice) => Promise<T>): Promise<T | null> {
    try { return await send(); } catch (e) {
      if (!(e instanceof ApiError && e.personal)) throw e;
      const list = e.personal;
      const choice = await new Promise<Choice | null>((done) => { decide.current = done; setFound(list); });
      setFound(null);
      return choice ? send(choice) : null;
    }
  }
  return { ask, found, pick: (c: Choice | null) => decide.current(c) };
}

export function PersonalWarning({ found, pick }: Pick<ReturnType<typeof usePersonal>, "found" | "pick">) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (found) { box.current?.focus(); box.current?.scrollIntoView({ block: "nearest" }); } }, [found]);
  if (!found) return null;
  return (
    <div className="warn" role="alertdialog" aria-labelledby="warn-t" aria-describedby="warn-d" tabIndex={-1} ref={box}>
      <h2 id="warn-t">Nothing has been sent yet</h2>
      <div id="warn-d"><p>This looks like it has personal details in it:</p>
        <ul>{found.map((f) => <li key={f.kind}>{f.count} {f.kind}{f.count === 1 ? "" : f.kind.endsWith("s") ? "es" : "s"} ({f.examples.join(", ")})</li>)}</ul>
        <p>The AI rarely needs them. Names and postal addresses can't be spotted, so check for those yourself.</p></div>
      <div className="actions"><button type="button" className="btn" onClick={() => pick("remove")}>Remove and continue</button><button type="button" className="btn second" onClick={() => pick(null)}>Go back and edit</button><button type="button" className="text-btn danger" onClick={() => pick("send")}>Send them anyway</button></div>
    </div>
  );
}
