import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeSectionAggregator,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/sectionAggregator.tool.integration.spec.ts
 */
export async function runSectionAggregatorIntegrationSpecs(): Promise<void> {
  let deps;
  try {
    deps = createDefaultAgent2Deps();
  } catch (e) {
    if (e instanceof Agent2OpenAINotConfiguredError) {
      console.warn("Skipping: OPENAI_API_KEY not configured");
      return;
    }
    throw e;
  }

  logSection("A1 two chunk summaries");
  const a1 = await executeSectionAggregator(
    {
      section_id: "sec-1",
      section_title: "Execution",
      chunk_summaries: [
        {
          chunk_id: "c1",
          summary: "We shipped the MVP in two weeks.",
          key_points: ["velocity", "scope cut"],
        },
        {
          chunk_id: "c2",
          summary: "Retros pointed to testing gaps.",
          key_points: ["QA", "staging"],
        },
      ],
    },
    deps
  );
  assert(a1.summary.length > 0, "section summary");
  assert(typeof a1.importance === "number", "importance number");

  logSection("A2 single chunk");
  const a2 = await executeSectionAggregator(
    {
      section_id: "sec-2",
      section_title: null,
      chunk_summaries: [
        { chunk_id: "c1", summary: "Only one chunk here.", key_points: ["singleton"] },
      ],
    },
    deps
  );
  assert(a2.title.length > 0, "title fallback");
}

if (require.main === module) {
  runSectionAggregatorIntegrationSpecs()
    .then(() => console.log("\nsectionAggregator integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
