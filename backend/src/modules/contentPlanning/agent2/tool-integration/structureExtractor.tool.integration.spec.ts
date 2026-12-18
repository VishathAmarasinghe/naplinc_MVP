import "./loadEnv";
import { executeStructureExtractor } from "../index";
import { assert, logSection } from "./testAssert";

const SAMPLE_MD = `# Introduction

First paragraph with enough characters to matter.

## Methods

Second section here.

### Detail

Nested detail content.
`;

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/structureExtractor.tool.integration.spec.ts
 */
export async function runStructureExtractorIntegrationSpecs(): Promise<void> {
  logSection("T1 markdown — multiple headings");
  const t1 = executeStructureExtractor({ text: SAMPLE_MD });
  assert(t1.sections.length >= 1, "at least one section");
  assert(t1.full_text_sha256.length === 64, "sha256 hex length");

  logSection("T2 plain blob — no headings");
  const t2 = executeStructureExtractor({ text: "Just one paragraph without any hash headings at all." });
  assert(t2.full_text_sha256.length === 64, "hash for plain text");

  logSection("T3 options — maxSections");
  const t3 = executeStructureExtractor({
    text: SAMPLE_MD,
    options: { maxSections: 1 },
  });
  assert(t3.sections.length <= 1, "maxSections respected");
}

if (require.main === module) {
  runStructureExtractorIntegrationSpecs()
    .then(() => console.log("\nstructureExtractor integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
