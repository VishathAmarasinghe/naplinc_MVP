import "./loadEnv";
import { prisma } from "./planFixtures";
import { runSourceNormalizeIntegrationSpecs } from "./sourceNormalize.tool.integration.spec";
import { runDocumentLoaderIntegrationSpecs } from "./documentLoader.tool.integration.spec";
import { runStructureExtractorIntegrationSpecs } from "./structureExtractor.tool.integration.spec";
import { runSemanticChunkerIntegrationSpecs } from "./semanticChunker.tool.integration.spec";
import { runChunkScorerIntegrationSpecs } from "./chunkScorer.tool.integration.spec";
import { runChunkEmbeddingWriterIntegrationSpecs } from "./chunkEmbeddingWriter.tool.integration.spec";
import { runChunkSummarizerIntegrationSpecs } from "./chunkSummarizer.tool.integration.spec";
import { runSectionAggregatorIntegrationSpecs } from "./sectionAggregator.tool.integration.spec";
import { runGlobalSynthesizerIntegrationSpecs } from "./globalSynthesizer.tool.integration.spec";
import { runKnowledgeRetrieverIntegrationSpecs } from "./knowledgeRetriever.tool.integration.spec";
import { runDocumentOverviewIntegrationSpecs } from "./documentOverview.tool.integration.spec";
import { runDeepReaderIntegrationSpecs } from "./deepReader.tool.integration.spec";
import { runFormatDecisionIntegrationSpecs } from "./formatDecision.tool.integration.spec";

/**
 * Runs every Agent2 integration spec in sequence (may take several minutes — many LLM calls).
 *
 * Runnable: npx ts-node --transpile-only src/modules/contentPlanning/agent2/tool-integration/runAll.tool.integration.spec.ts
 */
export async function runAllAgent2ToolIntegrationSpecs(): Promise<void> {
  const steps: { name: string; fn: () => Promise<void> }[] = [
    { name: "sourceNormalize", fn: runSourceNormalizeIntegrationSpecs },
    { name: "documentLoader", fn: runDocumentLoaderIntegrationSpecs },
    { name: "structureExtractor", fn: runStructureExtractorIntegrationSpecs },
    { name: "semanticChunker", fn: runSemanticChunkerIntegrationSpecs },
    { name: "chunkScorer", fn: runChunkScorerIntegrationSpecs },
    { name: "documentOverview", fn: runDocumentOverviewIntegrationSpecs },
    { name: "chunkEmbeddingWriter", fn: runChunkEmbeddingWriterIntegrationSpecs },
    { name: "knowledgeRetriever", fn: runKnowledgeRetrieverIntegrationSpecs },
    { name: "deepReader", fn: runDeepReaderIntegrationSpecs },
    { name: "chunkSummarizer", fn: runChunkSummarizerIntegrationSpecs },
    { name: "sectionAggregator", fn: runSectionAggregatorIntegrationSpecs },
    { name: "globalSynthesizer", fn: runGlobalSynthesizerIntegrationSpecs },
    { name: "formatDecision", fn: runFormatDecisionIntegrationSpecs },
  ];

  for (const { name, fn } of steps) {
    console.log(`\n========== ${name} ==========`);
    await fn();
  }
}

if (require.main === module) {
  runAllAgent2ToolIntegrationSpecs()
    .finally(() => prisma.$disconnect())
    .then(() => console.log("\n=== runAll integration: finished ==="))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
