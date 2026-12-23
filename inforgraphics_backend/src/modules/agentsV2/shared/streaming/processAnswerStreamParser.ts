/**
 * Incremental parser for `<process>...</process><answer>...</answer>` streamed output.
 */

export type TagSplitEmit = (channel: "reasoning" | "answer", text: string) => void;

const PROC_OPEN = "<process>";
const PROC_CLOSE = "</process>";
const ANS_OPEN = "<answer>";
const ANS_CLOSE = "</answer>";

function holdPartialTagSuffix(buffer: string): { emit: string; hold: string } {
  const lt = buffer.lastIndexOf("<");
  if (lt === -1) return { emit: buffer, hold: "" };
  const tail = buffer.slice(lt);
  if (tail.includes(">")) return { emit: buffer, hold: "" };
  const openTags = [PROC_OPEN, PROC_CLOSE, ANS_OPEN, ANS_CLOSE];
  const mightBeTag = openTags.some(
    (tag) => tag.startsWith(tail) || tail.startsWith("<")
  );
  if (!mightBeTag || tail.length > 12) return { emit: buffer, hold: "" };
  return { emit: buffer.slice(0, lt), hold: tail };
}

export class ProcessAnswerStreamParser {
  private buffer = "";
  private inProcess = false;
  private inAnswer = false;
  private sawTags = false;

  push(raw: string, emit: TagSplitEmit): void {
    this.buffer += raw;
    this.drain(emit);
  }

  flush(emit: TagSplitEmit): void {
    this.drain(emit, true);
    if (this.buffer.trim()) {
      if (this.inAnswer) {
        emit("answer", this.buffer.replace(new RegExp(`${ANS_CLOSE}\\s*$`, "i"), ""));
      } else if (this.inProcess) {
        emit("reasoning", this.buffer.replace(new RegExp(`${PROC_CLOSE}\\s*$`, "i"), ""));
      } else if (!this.sawTags) {
        emit("answer", this.buffer);
      }
    }
    this.buffer = "";
    this.inProcess = false;
    this.inAnswer = false;
  }

  private drain(emit: TagSplitEmit, isFlush = false): void {
    while (this.buffer.length > 0) {
      if (this.inProcess) {
        const close = this.buffer.indexOf(PROC_CLOSE);
        if (close === -1) {
          if (isFlush) {
            emit("reasoning", this.buffer);
            this.buffer = "";
            this.inProcess = false;
            break;
          }
          const { emit: safe, hold } = holdPartialTagSuffix(this.buffer);
          if (safe) emit("reasoning", safe);
          this.buffer = hold;
          return;
        }
        if (close > 0) emit("reasoning", this.buffer.slice(0, close));
        this.buffer = this.buffer.slice(close + PROC_CLOSE.length);
        this.inProcess = false;
        continue;
      }

      if (this.inAnswer) {
        const close = this.buffer.indexOf(ANS_CLOSE);
        if (close === -1) {
          if (isFlush) {
            emit("answer", this.buffer);
            this.buffer = "";
            this.inAnswer = false;
            break;
          }
          const { emit: safe, hold } = holdPartialTagSuffix(this.buffer);
          if (safe) emit("answer", safe);
          this.buffer = hold;
          return;
        }
        if (close > 0) emit("answer", this.buffer.slice(0, close));
        this.buffer = this.buffer.slice(close + ANS_CLOSE.length);
        this.inAnswer = false;
        continue;
      }

      const procIdx = this.buffer.indexOf(PROC_OPEN);
      const ansIdx = this.buffer.indexOf(ANS_OPEN);

      if (procIdx === -1 && ansIdx === -1) {
        if (isFlush) {
          emit("answer", this.buffer);
          this.buffer = "";
          break;
        }
        const { emit: safe, hold } = holdPartialTagSuffix(this.buffer);
        if (safe && !this.sawTags) emit("answer", safe);
        else if (safe && this.sawTags) {
          emit("reasoning", safe);
        }
        this.buffer = hold;
        return;
      }

      this.sawTags = true;

      if (procIdx !== -1 && (ansIdx === -1 || procIdx <= ansIdx)) {
        if (procIdx > 0) emit("reasoning", this.buffer.slice(0, procIdx));
        this.buffer = this.buffer.slice(procIdx + PROC_OPEN.length);
        this.inProcess = true;
        continue;
      }

      if (ansIdx !== -1) {
        if (ansIdx > 0) emit("reasoning", this.buffer.slice(0, ansIdx));
        this.buffer = this.buffer.slice(ansIdx + ANS_OPEN.length);
        this.inAnswer = true;
        continue;
      }
    }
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
