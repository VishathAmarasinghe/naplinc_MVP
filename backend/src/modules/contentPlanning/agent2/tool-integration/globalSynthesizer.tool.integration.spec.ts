import "./loadEnv";
import {
  createDefaultAgent2Deps,
  executeGlobalSynthesizer,
  Agent2OpenAINotConfiguredError,
} from "../index";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/globalSynthesizer.tool.integration.spec.ts
 */
export async function runGlobalSynthesizerIntegrationSpecs(): Promise<void> {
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

  logSection("G1 multi-section document model");
  const g1 = await executeGlobalSynthesizer(
    {
      doc_client_ref: "doc-test-1",
      section_models: [
        {
          title: "Problem",
          summary: "Teams drowning in meetings.",
          insights: ["cost", "fatigue"],
          importance: 0.8,
        },
        {
          title: "Solution",
          summary: "Async updates and batched reviews.",
          insights: ["writing culture"],
          importance: 0.9,
        },
      ],
    },
    deps
  );
  assert(g1.global_summary.length > 0, "global_summary");
  assert(["low", "medium", "high"].includes(g1.content_value), "content_value enum");
  assert(g1.themes.length >= 0, "themes array");

  logSection("G2 single section");
  const g2 = await executeGlobalSynthesizer(
    {
      doc_client_ref: "doc-test-2",
      section_models: [
        {
          title: "Only",
          summary: "Solo section.",
          insights: [],
          importance: 0.5,
        },
      ],
    },
    deps
  );
  assert(g2.doc_id === "doc-test-2", "doc id echoed");
}

if (require.main === module) {
  runGlobalSynthesizerIntegrationSpecs()
    .then(() => console.log("\nglobalSynthesizer integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
