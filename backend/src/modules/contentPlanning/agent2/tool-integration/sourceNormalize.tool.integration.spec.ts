import "./loadEnv";
import { executeSourceNormalize } from "../index";
import { assert, logSection } from "./testAssert";

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/sourceNormalize.tool.integration.spec.ts
 */
export async function runSourceNormalizeIntegrationSpecs(): Promise<void> {
  logSection("N1 happy path — notes + url + file id");
  const n1 = executeSourceNormalize({
    topic: "Leadership",
    goal: "LinkedIn post",
    notes: "My key insight about async communication.",
    urls: ["https://example.com/article"],
    uploadedFileIds: ["5b21e90c-745a-4428-a8fe-6510bc02d600"],
  });
  assert(n1.sources.length >= 3, "expect notes + url + file sources");
  assert(n1.errors.length === 0, "example.com should not error");

  logSection("N2 invalid URL");
  const n2 = executeSourceNormalize({
    notes: "",
    urls: ["not-a-valid-url"],
    uploadedFileIds: [],
  });
  assert(n2.errors.length >= 1, "invalid url should produce errors");

  logSection("N3 empty notes, empty lists");
  const n3 = executeSourceNormalize({
    notes: "",
    urls: [],
    uploadedFileIds: [],
  });
  assert(Array.isArray(n3.sources), "sources array exists");
  assert(Array.isArray(n3.errors), "errors array exists");

  logSection("N4 duplicate refs — multiple urls");
  const n4 = executeSourceNormalize({
    notes: "x",
    urls: ["https://example.com/a", "https://example.com/b"],
    uploadedFileIds: [],
  });
  assert(n4.sources.length >= 3, "notes + two urls");
}

if (require.main === module) {
  runSourceNormalizeIntegrationSpecs()
    .then(() => console.log("\nsourceNormalize integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
