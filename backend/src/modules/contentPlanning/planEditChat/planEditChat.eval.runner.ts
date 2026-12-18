/**
 * Offline eval: patch allow-list + tag split (no HTTP / no OpenAI).
 * Run: npm run test:planEditChat && npx ts-node --transpile-only src/modules/contentPlanning/planEditChat/planEditChat.eval.runner.ts
 */
import { runPlanEditChatPatchSpecs } from "./planEditChat.patch.spec";
import { ProcessAnswerStreamParser, stripProcessAnswerTags } from "./nappyPlanChat.tagSplit";

function runTagSplitSpecs(): void {
  const p = new ProcessAnswerStreamParser();
  const parts: string[] = [];
  p.push("<process>think</process><answer>hi</answer>", (ch, t) => {
    parts.push(`${ch}:${t}`);
  });
  p.flush(() => {});
  if (!parts.some((x) => x.includes("reasoning:think"))) throw new Error("tag split reasoning missing");
  if (!parts.some((x) => x.includes("answer:hi"))) throw new Error("tag split answer missing");
  const stripped = stripProcessAnswerTags("<process>x</process><answer>y</answer>");
  if (stripped !== "y") throw new Error("stripProcessAnswerTags");
}

async function main() {
  runPlanEditChatPatchSpecs();
  runTagSplitSpecs();
  console.log("planEditChat.eval.runner OK (patch + tag split)");
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
