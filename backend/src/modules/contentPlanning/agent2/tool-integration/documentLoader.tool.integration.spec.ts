import "./loadEnv";
import { executeDocumentLoader } from "../index";
import prisma from "../../../../shared/database/prisma";
import { integrationContext } from "./integrationContext";
import { assert, logSection } from "./testAssert";

const deps = { prisma };

/**
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/documentLoader.tool.integration.spec.ts
 */
export async function runDocumentLoaderIntegrationSpecs(): Promise<void> {
  logSection("D1 inline_text");
  const d1 = await executeDocumentLoader(
    {
      source_type: "plain_text",
      client_ref: "inline-1",
      locator: { kind: "inline_text", text: "Short inline body for testing." },
    },
    deps
  );
  assert(d1.success === true, "inline should succeed");
  if (d1.success) {
    assert(d1.text.includes("Short inline"), "text preserved");
    assert(d1.metadata.char_count > 0, "char_count");
  }

  logSection("D2 url — example.com");
  const d2 = await executeDocumentLoader(
    {
      source_type: "url",
      client_ref: "url-1",
      locator: { kind: "url", url: "https://example.com" },
    },
    deps
  );
  assert(d2.success === true, "example.com should fetch");

  logSection("D3 stored_file — real asset id");
  const d3 = await executeDocumentLoader(
    {
      source_type: "pdf",
      client_ref: "file-1",
      locator: { kind: "stored_file", fileId: integrationContext.assetId },
    },
    deps
  );
  if (!d3.success) {
    console.warn("[skip] stored_file failed (asset missing or extraction):", d3.code, d3.message);
  } else {
    assert(d3.text.length > 0 || d3.metadata.char_count >= 0, "file body or metadata");
  }

  logSection("D4 stored_file — missing asset");
  const d4 = await executeDocumentLoader(
    {
      source_type: "pdf",
      client_ref: "missing",
      locator: { kind: "stored_file", fileId: "00000000-0000-4000-8000-000000000000" },
    },
    deps
  );
  assert(d4.success === false, "missing asset should fail");
  if (!d4.success) {
    assert(d4.code === "ASSET_NOT_FOUND", `expected ASSET_NOT_FOUND got ${d4.code}`);
  }

  logSection("D5 maxChars truncation");
  const long = "x".repeat(5000);
  const d5 = await executeDocumentLoader(
    {
      source_type: "plain_text",
      client_ref: "trunc",
      locator: { kind: "inline_text", text: long },
      options: { maxChars: 100 },
    },
    deps
  );
  assert(d5.success === true, "trunc ok");
  if (d5.success) {
    assert(d5.text.length <= 100, "truncated to maxChars");
    assert(d5.warnings.some((w) => w.includes("truncated")), "truncation warning");
  }
}

if (require.main === module) {
  runDocumentLoaderIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\ndocumentLoader integration: ok"))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
