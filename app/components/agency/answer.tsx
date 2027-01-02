import { Fragment } from "react";

const bold = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));

// Claude's answer is always shown as text, never as HTML.
export function Answer({ text }: { text: string }) {
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = /^[-*•]\s+(.*)/.exec(line);
    if (!line) continue;
    if (item && blocks.at(-1)?.list) blocks.at(-1)!.lines.push(item[1]);
    else blocks.push({ list: !!item, lines: [item ? item[1] : line.replace(/^#+\s*/, "")] });
  }
  return <div className="grid gap-2.5 break-words">{blocks.map((b, i) => (b.list ? <ul key={i} className="grid list-disc gap-1 pl-5">{b.lines.map((l, j) => <li key={j}>{bold(l)}</li>)}</ul> : <p key={i}>{bold(b.lines[0])}</p>))}</div>;
}
