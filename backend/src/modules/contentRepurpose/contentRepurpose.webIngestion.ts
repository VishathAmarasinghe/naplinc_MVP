import { ContentRepurposeSessionStatus, Prisma } from "@prisma/client";
import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import { embedTextsWithRetry } from "../contentPlanning/contentPlanning.embedding";
import {
  doclingWebProcess,
  DoclingClientError,
  type DoclingChunkItem,
  type DoclingLiteFileResult,
} from "./clients/docling.client";
import {
  createRepurposeFileAnalystAgent,
  invokeRepurposeFileAnalystAgent,
} from "./agents/repurposeFileAnalyst.agent";
import { emitAnalyzeEvent, emitAnalyzeHeartbeat } from "./contentRepurpose.events";
import type { AnalysisStepId, ContentRepurposeAnalyzeEvent, FileUnderstanding } from "./contentRepurpose.types";
import { mergeSessionUnderstanding } from "./intelligence/mergeSessionUnderstanding";
import { sectionKeyFromMetadata } from "./lib/sectionKey";
import { createDefaultRepurposeDeps } from "./repurposeDeps.factory";

function emitStep(
  sessionId: string,
  step: AnalysisStepId,
  status: "started" | "completed" | "failed",
  detail?: Record<string, unknown>
): void {
  const evt: ContentRepurposeAnalyzeEvent = { type: "step", step, status, detail };
  emitAnalyzeEvent(sessionId, evt);
}

async function setAnalysisStep(sessionId: string, step: AnalysisStepId | null): Promise<void> {
  await prisma.contentRepurposeSession.update({
    where: { id: sessionId },
    data: { analysisStep: step },
  });
}

function fallbackFileUnderstanding(fileId: string, filename: string, note: string): FileUnderstanding {
  return {
    fileId,
    filename,
    summary: note.slice(0, 500),
    themes: [],
    insights: [],
    angles: [],
    sectionsReviewed: [],
    evidenceChunkIds: [],
    contentValue: "low",
  };
}

export async function runWebContentRepurposeAnalysis(sessionId: string): Promise<void> {
  const session = await prisma.contentRepurposeSession.findUnique({
    where: { id: sessionId },
    include: { files: { orderBy: { sortOrder: "asc" } } },
  });

  if (!session) {
    emitAnalyzeEvent(sessionId, { type: "error", message: "Session not found" });
    return;
  }

  if (!session.files.length) {
    await prisma.contentRepurposeSession.update({
      where: { id: sessionId },
      data: {
        status: ContentRepurposeSessionStatus.FAILED,
        analysisError: "No URLs added",
      },
    });
    emitAnalyzeEvent(sessionId, { type: "error", message: "No URLs added" });
    return;
  }

  await prisma.contentRepurposeSession.update({
    where: { id: sessionId },
    data: { status: ContentRepurposeSessionStatus.ANALYZING, analysisError: null },
  });

  const deps = createDefaultRepurposeDeps();

  try {
    emitStep(sessionId, "processing", "started");
    await setAnalysisStep(sessionId, "processing");

    const processingHeartbeat = setInterval(() => {
      emitAnalyzeHeartbeat(sessionId, "processing");
    }, 15_000);

    let webRes;
    try {
      webRes = await doclingWebProcess({
        jobId: sessionId,
        urls: session.files.map((f) => ({
          fileId: f.id,
          url: f.storagePath,
          filename: f.filename,
        })),
        options: {},
      });
    } finally {
      clearInterval(processingHeartbeat);
    }

    const resultByFileId = new Map<string, DoclingLiteFileResult>();
    const chunksByFileId = new Map<string, DoclingChunkItem[]>();
    for (const r of webRes.results) {
      resultByFileId.set(r.fileId, r);
      if (r.success && r.chunks.length) chunksByFileId.set(r.fileId, r.chunks);
    }

    for (const f of session.files) {
      const wr = resultByFileId.get(f.id);
      if (wr?.success) {
        await prisma.contentRepurposeFile.update({
          where: { id: f.id },
          data: {
            parseStatus: "parsed",
            parseError: null,
            markdown: wr.markdown ?? null,
            doclingDocumentJson: Prisma.DbNull,
            metadataJson: (wr.metadata ?? undefined) as object | undefined,
            outlineJson: undefined,
            documentModelJson: undefined,
          },
        });
        continue;
      }
      await prisma.contentRepurposeFile.update({
        where: { id: f.id },
        data: {
          parseStatus: "failed",
          parseError: (wr?.error ?? "Fetch failed").slice(0, 4000),
        },
      });
    }

    const parsedFiles = await prisma.contentRepurposeFile.findMany({
      where: { sessionId, parseStatus: "parsed" },
      orderBy: { sortOrder: "asc" },
    });

    if (!parsedFiles.length) {
      throw new DoclingClientError("No web pages could be fetched");
    }

    emitStep(sessionId, "processing", "completed", { parsedCount: parsedFiles.length });
    emitStep(sessionId, "chunking", "started");
    await setAnalysisStep(sessionId, "chunking");

    await prisma.contentRepurposeChunk.deleteMany({ where: { sessionId } });

    const persistEmbeddedChunks = async (fileId: string, chunks: DoclingChunkItem[]) => {
      const textsForEmbed = chunks.map((c) => c.contextualizedText || c.text);
      const embeddings = textsForEmbed.length ? await embedTextsWithRetry(textsForEmbed, 2) : [];

      for (let i = 0; i < chunks.length; i += 1) {
        const c = chunks[i]!;
        const vector = embeddings[i];
        const sectionKey = sectionKeyFromMetadata(c.metadata, c.chunkIndex);
        await prisma.contentRepurposeChunk.create({
          data: {
            sessionId,
            workspaceId: session.workspaceId,
            fileId,
            chunkIndex: c.chunkIndex,
            text: c.text,
            contextualizedText: c.contextualizedText,
            tokenCount: c.tokenCount ?? Math.ceil(c.text.length / 4),
            embedding: vector ?? undefined,
            embeddingModel: config.openai.embeddingModel,
            embeddingDim: vector?.length ?? undefined,
            metadataJson: c.metadata ?? undefined,
            sectionKey,
          },
        });
      }
    };

    await Promise.all(
      parsedFiles.map(async (file) => {
        const preChunks = chunksByFileId.get(file.id);
        if (preChunks?.length) {
          await persistEmbeddedChunks(file.id, preChunks);
        }
      })
    );

    const chunkCount = await prisma.contentRepurposeChunk.count({ where: { sessionId } });
    emitStep(sessionId, "chunking", "completed", { chunkCount });

    const sortedForAnalysis = [...parsedFiles].sort((a, b) => a.sortOrder - b.sortOrder);
    const fileCount = sortedForAnalysis.length;

    emitStep(sessionId, "themes", "started");
    await setAnalysisStep(sessionId, "themes");

    const themesHeartbeat = setInterval(() => {
      emitAnalyzeHeartbeat(sessionId, "themes");
    }, 2500);

    let fileModels: FileUnderstanding[] = [];
    try {
      const analysisResults = await Promise.all(
        sortedForAnalysis.map(async (file) => {
          let model: FileUnderstanding;
          try {
            const agent = createRepurposeFileAnalystAgent({
              deps,
              workspaceId: session.workspaceId,
              sessionId,
              fileId: file.id,
              filename: file.filename,
            });
            const { understanding } = await invokeRepurposeFileAnalystAgent(
              agent,
              file.id,
              file.filename
            );
            model =
              understanding ??
              fallbackFileUnderstanding(
                file.id,
                file.filename,
                "Analysis completed with limited structured output."
              );
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Page analysis failed";
            model = fallbackFileUnderstanding(file.id, file.filename, msg);
          }

          await prisma.contentRepurposeFile.update({
            where: { id: file.id },
            data: { documentModelJson: model as object },
          });

          return { file, model };
        })
      );

      const current = await prisma.contentRepurposeSession.findUnique({
        where: { id: sessionId },
        select: { status: true },
      });
      if (current?.status !== ContentRepurposeSessionStatus.ANALYZING) {
        return;
      }

      fileModels = analysisResults.map((r) => r.model);

      for (let i = 0; i < analysisResults.length; i += 1) {
        const { file, model } = analysisResults[i]!;
        emitStep(sessionId, "themes", "completed", {
          fileIndex: i + 1,
          fileCount,
          filename: file.filename,
        });
      }
    } finally {
      clearInterval(themesHeartbeat);
    }

    emitStep(sessionId, "themes", "completed", { fileCount });

    emitStep(sessionId, "insights", "started");
    await setAnalysisStep(sessionId, "insights");

    const understanding = await mergeSessionUnderstanding(fileModels);

    emitStep(sessionId, "insights", "completed");

    emitStep(sessionId, "knowledge", "started");
    await setAnalysisStep(sessionId, "knowledge");
    emitStep(sessionId, "knowledge", "completed", { chunkCount });

    await prisma.contentRepurposeSession.update({
      where: { id: sessionId },
      data: {
        status: ContentRepurposeSessionStatus.READY,
        understandingJson: understanding as object,
        analysisStep: null,
        analysisError: null,
      },
    });

    emitAnalyzeEvent(sessionId, { type: "done", sessionId, understanding });
  } catch (e: unknown) {
    const message =
      e instanceof DoclingClientError
        ? e.message
        : e instanceof Error
          ? e.message
          : "Analysis failed";

    await prisma.contentRepurposeSession.update({
      where: { id: sessionId },
      data: {
        status: ContentRepurposeSessionStatus.FAILED,
        analysisError: message.slice(0, 4000),
        analysisStep: null,
      },
    });

    emitAnalyzeEvent(sessionId, { type: "error", message });
  }
}
