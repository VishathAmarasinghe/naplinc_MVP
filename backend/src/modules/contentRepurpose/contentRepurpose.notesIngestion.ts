import { ContentRepurposeSessionStatus, Prisma } from "@prisma/client";
import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import { embedTextsWithRetry } from "../contentPlanning/contentPlanning.embedding";
import type { DoclingChunkItem } from "./clients/docling.client";
import {
  createRepurposeFileAnalystAgent,
  invokeRepurposeFileAnalystAgent,
} from "./agents/repurposeFileAnalyst.agent";
import { emitAnalyzeEvent, emitAnalyzeHeartbeat } from "./contentRepurpose.events";
import type { AnalysisStepId, ContentRepurposeAnalyzeEvent, FileUnderstanding } from "./contentRepurpose.types";
import { mergeSessionUnderstanding } from "./intelligence/mergeSessionUnderstanding";
import { createDefaultRepurposeDeps } from "./repurposeDeps.factory";
import { sectionKeyFromMetadata } from "./lib/sectionKey";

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

/** Split note body into embed-sized chunks without Docling. */
function chunkNoteText(text: string, maxChars = 1400): DoclingChunkItem[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const paragraphs = trimmed.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const merged: string[] = [];
  let buf = "";

  for (const p of paragraphs) {
    if (!buf) {
      buf = p;
      continue;
    }
    if (buf.length + 2 + p.length <= maxChars) {
      buf = `${buf}\n\n${p}`;
    } else {
      merged.push(buf);
      buf = p;
    }
  }
  if (buf) merged.push(buf);

  if (!merged.length) merged.push(trimmed.slice(0, maxChars));

  return merged.map((block, i) => ({
    chunkIndex: i,
    text: block,
    contextualizedText: block,
    tokenCount: Math.ceil(block.length / 4),
    metadata: { section: "note", heading: null },
  }));
}

export async function runNotesContentRepurposeAnalysis(sessionId: string): Promise<void> {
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
        analysisError: "Add at least one note first",
      },
    });
    emitAnalyzeEvent(sessionId, { type: "error", message: "Add at least one note first" });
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

    for (const file of session.files) {
      const body = (file.markdown || "").trim();
      if (!body) {
        await prisma.contentRepurposeFile.update({
          where: { id: file.id },
          data: { parseStatus: "failed", parseError: "Note is empty" },
        });
        continue;
      }
      await prisma.contentRepurposeFile.update({
        where: { id: file.id },
        data: {
          parseStatus: "parsed",
          parseError: null,
          markdown: body,
          pageCount: 1,
        },
      });
    }

    const parsedFiles = await prisma.contentRepurposeFile.findMany({
      where: { sessionId, parseStatus: "parsed" },
      orderBy: { sortOrder: "asc" },
    });

    if (!parsedFiles.length) {
      throw new Error("No notes could be processed");
    }

    emitStep(sessionId, "processing", "completed", { parsedCount: parsedFiles.length });
    emitStep(sessionId, "chunking", "started");
    await setAnalysisStep(sessionId, "chunking");

    await prisma.contentRepurposeChunk.deleteMany({ where: { sessionId } });

    for (const file of parsedFiles) {
      const chunks = chunkNoteText(file.markdown || "");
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
            fileId: file.id,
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
    }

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
            const msg = e instanceof Error ? e.message : "Note analysis failed";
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
          contentValue: model.contentValue,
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
    const message = e instanceof Error ? e.message : "Analysis failed";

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
