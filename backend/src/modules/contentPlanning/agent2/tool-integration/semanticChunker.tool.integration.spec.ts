import "./loadEnv";
import { executeSemanticChunker, executeStructureExtractor } from "../index";
import { assert, logSection } from "./testAssert";

const BODY = `# Part A

Content for section A with several sentences.

## Part B

More content here for the second part.
`;

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/semanticChunker.tool.integration.spec.ts
 */
export async function runSemanticChunkerIntegrationSpecs(): Promise<void> {
  logSection("C1 chain from structure extractor");
  const st = executeStructureExtractor({ text: BODY });
  const c1 = executeSemanticChunker({ text: BODY, sections: st.sections });
  assert(c1.chunks.length >= 1, "chunks produced");
  for (const ch of c1.chunks) {
    assert(ch.start_char >= 0 && ch.end_char <= BODY.length, "char range in bounds");
    assert(ch.text.length > 0, "chunk non-empty");
  }

  logSection("C2 token targets");
  const c2 = executeSemanticChunker({
    text: BODY,
    sections: st.sections,
    options: { targetTokensMin: 20, targetTokensMax: 200, overlapChars: 50 },
  });
  assert(c2.chunks.length >= 1, "chunks with options");
}

if (require.main === module) {
  runSemanticChunkerIntegrationSpecs()
    .then(() => console.log("\nsemanticChunker integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
