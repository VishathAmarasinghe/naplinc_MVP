/**
 * Incremental parser for `<process>...</process><answer>...</answer>` streamed output.
 */

export type TagSplitEmit = (channel: "reasoning" | "answer", text: string) => void;

export class ProcessAnswerStreamParser {
  private buffer = "";

  /** Append raw model text; emits deltas for completed segments only. */
  push(raw: string, emit: TagSplitEmit): void {
    this.buffer += raw;
    this.drain(emit);
  }

  flush(emit: TagSplitEmit): void {
    const b = this.buffer;
    if (!b.trim()) {
      this.buffer = "";
      return;
    }
    const hasProcess = b.includes("<process>");
    const hasAnswer = b.includes("<answer>");
    if (!hasProcess && !hasAnswer) {
      emit("answer", b);
      this.buffer = "";
      return;
    }
    if (hasProcess && !b.includes("</process>")) {
      const open = "<process>";
      const i = b.indexOf(open);
      emit("reasoning", b.slice(i + open.length));
      this.buffer = "";
      return;
    }
    this.drain(emit, true);
    if (this.buffer.trim()) {
      emit("answer", this.buffer);
      this.buffer = "";
    }
  }

  private drain(emit: TagSplitEmit, isFlush = false): void {
    let b = this.buffer;
    const procOpen = "<process>";
    const procClose = "</process>";
    const ansOpen = "<answer>";
    const ansClose = "</answer>";

    while (b.length > 0) {
      const p0 = b.indexOf(procOpen);
      if (p0 === -1) {
        if (isFlush && !b.includes(ansOpen)) emit("reasoning", b);
        this.buffer = b;
        return;
      }
      if (p0 > 0) {
        emit("reasoning", b.slice(0, p0));
        b = b.slice(p0);
        continue;
      }
      const p1 = b.indexOf(procClose, procOpen.length);
      if (p1 === -1) {
        this.buffer = b;
        return;
      }
      emit("reasoning", b.slice(procOpen.length, p1));
      b = b.slice(p1 + procClose.length);

      const a0 = b.indexOf(ansOpen);
      if (a0 === -1) {
        this.buffer = b;
        return;
      }
      if (a0 > 0) b = b.slice(a0);
      const a1 = b.indexOf(ansClose, ansOpen.length);
      if (a1 === -1) {
        emit("answer", b.slice(ansOpen.length));
        b = "";
        this.buffer = b;
        return;
      }
      emit("answer", b.slice(ansOpen.length, a1));
      b = b.slice(a1 + ansClose.length);
    }
    this.buffer = b;
  }
}

/** Strip tags for persistence (final assistant text). */
export function stripProcessAnswerTags(text: string): string {
  const t = text.trim();
  const ans = t.match(/<answer>([\s\S]*?)<\/answer>/i);
  if (ans?.[1]) return ans[1].trim();
  const proc = t.match(/<process>([\s\S]*?)<\/process>/i);
  if (proc?.[1] && !t.includes("<answer>")) return proc[1].trim();
  return t.replace(/<\/?process>/gi, "").replace(/<\/?answer>/gi, "").trim();
}
