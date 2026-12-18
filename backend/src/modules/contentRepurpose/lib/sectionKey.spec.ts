import assert from "assert";
import { headingPathFromMetadata, sectionKeyFromMetadata } from "./sectionKey";

export function runSectionKeySpecs(): void {
  assert.strictEqual(
    sectionKeyFromMetadata({ headings: ["Introduction", "Problem"] }, 3),
    "Introduction > Problem"
  );
  assert.strictEqual(sectionKeyFromMetadata({}, 7), "s7");
  assert.deepStrictEqual(headingPathFromMetadata({ headings: ["Results"] }), ["Results"]);
}

if (require.main === module) {
  runSectionKeySpecs();
  console.log("sectionKey.spec.ts: ok");
}
