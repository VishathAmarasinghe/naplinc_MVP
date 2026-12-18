import assert from "assert";
import type { FileUnderstanding } from "../contentRepurpose.types";
import { mergeSessionUnderstanding } from "./mergeSessionUnderstanding";

function fakeFile(partial: Partial<FileUnderstanding>): FileUnderstanding {
  return {
    fileId: "f1",
    filename: "deck.pdf",
    summary: "Summary one.",
    themes: [{ topic: "Theme A", description: "Theme A description." }],
    insights: [{ topic: "Insight 1", description: "Insight detail." }],
    angles: [{ topic: "Angle 1", description: "Angle detail." }],
    sectionsReviewed: [],
    evidenceChunkIds: [],
    contentValue: "medium",
    ...partial,
  };
}

export async function runMergeSessionUnderstandingSpecs(): Promise<void> {
  const empty = await mergeSessionUnderstanding([]);
  assert.ok(empty.summary.includes("No document"));
  assert.deepStrictEqual(empty.themes, []);

  const merged = await mergeSessionUnderstanding([
    fakeFile({
      themes: [
        { topic: "Shared theme", description: "A" },
        { topic: "Only in A", description: "" },
      ],
      filename: "a.pdf",
    }),
    fakeFile({
      fileId: "f2",
      filename: "b.pdf",
      themes: [
        { topic: "shared theme", description: "B" },
        { topic: "Only in B", description: "" },
      ],
      summary: "Summary two.",
    }),
  ]);
  assert.ok(merged.themes.some((t) => t.topic.toLowerCase() === "shared theme"));
  assert.ok(merged.insights.length > 0);
  assert.ok(merged.themes.length <= 6);
}

if (require.main === module) {
  runMergeSessionUnderstandingSpecs()
    .then(() => console.log("mergeSessionUnderstanding.spec.ts: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
