import { ContentRepurposeSessionStatus, type ContentRepurposeFile } from "@prisma/client";
import type { Response } from "express";
import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import { publicUrlForWorkspaceAssetFile } from "../../shared/uploads/workspaceAssetUpload";
import { workspaceUploadsService } from "../workspaceUploads/workspaceUploads.service";
import { workspacesService } from "../workspaces/workspaces.service";
import { postGenerationService } from "../postGeneration/postGeneration.service";
import { createRepurposeChatAgent } from "./agents/repurposeChat.agent";
import {
  buildRepurposeChatMessages,
  streamRepurposeChatTurn,
} from "./agents/repurposeChat.streamRunner";
import type { ContentRepurposeChatStreamEvent } from "./contentRepurposeChat.events";
import { subscribeAnalyzeEvents } from "./contentRepurpose.events";
import {
  clearInProcessAnalyzeActive,
  enqueueRepurposeAnalyzeJob,
  isRepurposeAnalyzeActive,
  isRepurposeAnalyzeQueueEnabled,
  markInProcessAnalyzeActive,
} from "./contentRepurpose.queue";
import { recoverStaleRepurposeAnalyzingSessions } from "./contentRepurpose.staleRecovery";
import {
  publishRepurposeWorkspaceEvent,
  subscribeRepurposeWorkspaceEvents,
  type RepurposeWorkspaceSessionEvent,
} from "./contentRepurpose.workspaceEvents";
import {
  extractChunkIdsFromText,
  parseCitationsJson,
  resolveCitationSources,
  sanitizeAssistantContent,
  toPublicSources,
} from "./contentRepurpose.citations";
import { mapRepurposeIntentToPostGoal } from "./contentRepurpose.generate";
import { runContentRepurposeAnalysis } from "./contentRepurpose.ingestion";
import { storagePathFromAssetUrl } from "./contentRepurpose.paths";
import type {
  AnalysisStepId,
  DocumentUnderstanding,
  GenerateRequestBody,
  PostBrief,
} from "./contentRepurpose.types";
import { createDefaultRepurposeDeps } from "./repurposeDeps.factory";
import { executeRepurposeKnowledgeRetriever } from "./tools/knowledgeRetriever.tool";
import type { FileUnderstanding } from "./contentRepurpose.types";
import { normalizeUnderstandingPoints } from "./intelligence/understandingPoints";

const ANALYZE_STREAM_WAIT_MS = 30_000;
const ANALYZE_STREAM_DB_POLL_MS = 3_000;
const ANALYZE_STREAM_POLL_MS = 200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildRepurposeSessionLabel(
  sourceType: string,
  files: { filename: string }[]
): string {
  if (sourceType === "web") {
    return `${files.length} page${files.length === 1 ? "" : "s"}`;
  }
  if (sourceType === "notes") {
    return `${files.length} note${files.length === 1 ? "" : "s"}`;
  }
  return files[0]?.filename ?? `${files.length} document${files.length === 1 ? "" : "s"}`;
}

function resolveContentRepurposeSourceType(
  value: string | undefined
): ContentRepurposeSourceType {
  if (value === "web") return "web";
  if (value === "notes") return "notes";
  return "documents";
}

export type RepurposeSessionOverviewItem = {
  id: string;
  sourceType: ContentRepurposeSourceType;
  status: ContentRepurposeSessionStatus;
  analysisStep: string | null;
  fileCount: number;
  label: string;
  previewUrl: string | null;
  previewLabel: string | null;
  updatedAt: string;
  queueActive: boolean;
};

function isAnalysisStepId(value: string | null | undefined): value is AnalysisStepId {
  return (
    value === "processing" ||
    value === "chunking" ||
    value === "themes" ||
    value === "insights" ||
    value === "knowledge"
  );
}

function parseBrief(json: unknown): PostBrief {
  if (!json || typeof json !== "object") {
    return { direction: null, items: [] };
  }
  const b = json as Record<string, unknown>;
  const direction = typeof b.direction === "string" ? b.direction : null;
  const items = Array.isArray(b.items)
    ? b.items
        .filter((x) => x && typeof x === "object")
        .map((x) => {
          const item = x as Record<string, unknown>;
          return {
            id: String(item.id || ""),
            kind: String(item.kind || "note") as PostBrief["items"][0]["kind"],
            text: String(item.text || ""),
            sourceLabel: String(item.sourceLabel || ""),
          };
        })
        .filter((i) => i.id && i.text)
    : [];
  return { direction, items };
}

function parseUnderstanding(json: unknown): DocumentUnderstanding | null {
  if (!json || typeof json !== "object") return null;
  const u = json as Record<string, unknown>;
  return {
    summary: String(u.summary || ""),
    themes: normalizeUnderstandingPoints(u.themes),
    insights: normalizeUnderstandingPoints(u.insights),
    angles: normalizeUnderstandingPoints(u.angles),
  };
}

function writeSse(res: Response, payload: object): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export type ContentRepurposeSourceType = "documents" | "web" | "notes";

const MAX_NOTES_PER_SESSION = 12;
const MIN_NOTE_CHARS = 12;
const MAX_NOTE_CHARS = 24_000;

export class ContentRepurposeService {
  async createSession(
    userId: string,
    workspaceId: string,
    params: { saveToWorkspace: boolean; sourceType?: ContentRepurposeSourceType }
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const sourceType = resolveContentRepurposeSourceType(params.sourceType);
    const saveToWorkspace =
      sourceType === "web" || sourceType === "notes" ? false : params.saveToWorkspace;
    return prisma.contentRepurposeSession.create({
      data: {
        workspaceId,
        userId,
        sourceType,
        saveToWorkspace,
        status: ContentRepurposeSessionStatus.UPLOADING,
        briefJson: { direction: null, items: [] },
      },
    });
  }

  async addWebUrls(params: {
    userId: string;
    workspaceId: string;
    sessionId: string;
    urls: string[];
  }) {
    const { validateWebContentUrl, isDuplicateWebUrl } = await import("./webUrlValidation");

    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: params.sessionId, workspaceId: params.workspaceId },
      include: { files: true },
    });
    if (!session) throw new Error("Not found");
    if (session.sourceType !== "web") {
      throw new Error("This session is not a web content session");
    }

    const maxUrls = config.docling.maxUrlsPerSession;
    if (session.files.length + params.urls.length > maxUrls) {
      throw new Error(`Maximum ${maxUrls} URLs per session`);
    }

    const created: ContentRepurposeFile[] = [];
    const existingForDup: { storagePath: string }[] = [...session.files];
    for (const raw of params.urls) {
      const v = validateWebContentUrl(raw);
      if (!v.ok) throw new Error(v.message);
      if (isDuplicateWebUrl(existingForDup, v.normalizedUrl)) {
        throw new Error("Duplicate URL in session");
      }

      const file = await prisma.contentRepurposeFile.create({
        data: {
          sessionId: session.id,
          workspaceId: params.workspaceId,
          filename: v.displayName,
          mimeType: "text/html",
          sizeBytes: 0,
          storagePath: v.normalizedUrl,
          sortOrder: session.files.length + created.length,
        },
      });
      existingForDup.push({ storagePath: v.normalizedUrl });
      created.push(file);
    }

    return { files: created };
  }

  async addNotes(params: {
    userId: string;
    workspaceId: string;
    sessionId: string;
    notes: { title?: string; text: string }[];
  }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: params.sessionId, workspaceId: params.workspaceId },
      include: { files: true },
    });
    if (!session) throw new Error("Not found");
    if (session.sourceType !== "notes") {
      throw new Error("This session is not a notes session");
    }

    if (session.files.length + params.notes.length > MAX_NOTES_PER_SESSION) {
      throw new Error(`Maximum ${MAX_NOTES_PER_SESSION} notes per session`);
    }

    const created: ContentRepurposeFile[] = [];
    for (let i = 0; i < params.notes.length; i += 1) {
      const raw = params.notes[i]!;
      const text = String(raw.text || "").trim();
      if (text.length < MIN_NOTE_CHARS) {
        throw new Error(`Each note needs at least ${MIN_NOTE_CHARS} characters`);
      }
      if (text.length > MAX_NOTE_CHARS) {
        throw new Error(`Each note must be under ${MAX_NOTE_CHARS} characters`);
      }
      const title = String(raw.title || "").trim();
      const filename =
        title || `Note ${session.files.length + created.length + 1}`;

      const file = await prisma.contentRepurposeFile.create({
        data: {
          sessionId: session.id,
          workspaceId: params.workspaceId,
          filename: filename.slice(0, 200),
          mimeType: "text/plain",
          sizeBytes: Buffer.byteLength(text, "utf8"),
          storagePath: "notes:inline",
          sortOrder: session.files.length + created.length,
          markdown: text,
          parseStatus: "pending",
        },
      });
      created.push(file);
    }

    return { files: created };
  }

  async addUploadedFile(params: {
    userId: string;
    workspaceId: string;
    sessionId: string;
    filename: string;
    mimeType: string;
    sizeBytes: number;
    multerFilename: string;
  }) {
    await workspacesService.assertWorkspaceAccess(params.userId, params.workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: params.sessionId, workspaceId: params.workspaceId },
      include: { files: true },
    });
    if (!session) throw new Error("Not found");
    if (session.sourceType === "web") {
      throw new Error("Use the URLs endpoint for web content sessions");
    }
    if (session.sourceType === "notes") {
      throw new Error("Use the notes endpoint for notes sessions");
    }
    if (session.files.length >= config.docling.maxFilesPerSession) {
      throw new Error(`Maximum ${config.docling.maxFilesPerSession} files per session`);
    }

    const url = publicUrlForWorkspaceAssetFile(params.multerFilename);
    let assetId: string | undefined;
    if (session.saveToWorkspace) {
      const asset = await workspaceUploadsService.create({
        userId: params.userId,
        workspaceId: params.workspaceId,
        url,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
      });
      assetId = asset.id;
    }

    const storagePath = storagePathFromAssetUrl(url);
    const file = await prisma.contentRepurposeFile.create({
      data: {
        sessionId: session.id,
        workspaceId: params.workspaceId,
        assetId,
        filename: params.filename,
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        storagePath,
        sortOrder: session.files.length,
      },
    });

    return file;
  }

  async startAnalysis(userId: string, workspaceId: string, sessionId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
      include: { files: true },
    });
    if (!session) throw new Error("Not found");
    if (!session.files.length) {
      throw new Error(
        session.sourceType === "web"
          ? "Add at least one URL first"
          : session.sourceType === "notes"
            ? "Add at least one note first"
            : "Upload at least one document first"
      );
    }

    if (await isRepurposeAnalyzeActive(sessionId)) {
      return {
        accepted: true,
        alreadyRunning: true,
        queued: isRepurposeAnalyzeQueueEnabled(),
      };
    }

    await prisma.contentRepurposeSession.update({
      where: { id: sessionId },
      data: {
        status: ContentRepurposeSessionStatus.ANALYZING,
        analysisError: null,
      },
    });

    const sourceType = resolveContentRepurposeSourceType(session.sourceType);
    const primaryFile = session.files[0];
    const previewUrl =
      session.sourceType === "web" && primaryFile?.storagePath
        ? primaryFile.storagePath
        : null;
    const previewLabel =
      session.sourceType === "web"
        ? previewUrl
        : primaryFile?.filename ?? buildRepurposeSessionLabel(session.sourceType, session.files);

    publishRepurposeWorkspaceEvent(workspaceId, {
      type: "session_analyzing",
      sessionId,
      sourceType,
      label: buildRepurposeSessionLabel(session.sourceType, session.files),
      previewUrl,
      previewLabel,
      analysisStep: null,
    });

    if (isRepurposeAnalyzeQueueEnabled()) {
      const queued = await enqueueRepurposeAnalyzeJob({
        sessionId,
        workspaceId,
        sourceType,
      });
      return {
        accepted: queued.accepted,
        alreadyRunning: queued.alreadyRunning,
        queued: true,
        message:
          "Analysis is queued. You can leave this page — reopen the same session from your workspace to see progress.",
      };
    }

    markInProcessAnalyzeActive(sessionId);
    void runContentRepurposeAnalysis(sessionId).finally(() => {
      clearInProcessAnalyzeActive(sessionId);
    });

    return { accepted: true, alreadyRunning: false, queued: false };
  }

  /** Run once on API startup when Redis queue is enabled. */
  async recoverStaleAnalyzingSessions(): Promise<void> {
    if (!isRepurposeAnalyzeQueueEnabled()) return;
    await recoverStaleRepurposeAnalyzingSessions();
  }

  private async enrichSessionOverviewRows(
    rows: Array<{
      id: string;
      sourceType: string;
      status: ContentRepurposeSessionStatus;
      analysisStep: string | null;
      updatedAt: Date;
      files: { filename: string; storagePath: string }[];
    }>
  ): Promise<RepurposeSessionOverviewItem[]> {
    return Promise.all(
      rows.map(async (s) => {
        const queueActive =
          s.status === ContentRepurposeSessionStatus.ANALYZING
            ? await isRepurposeAnalyzeActive(s.id)
            : false;
        const primaryFile = s.files[0];
        const previewUrl =
          s.sourceType === "web" && primaryFile?.storagePath
            ? primaryFile.storagePath
            : null;
        const previewLabel =
          s.sourceType === "web"
            ? previewUrl
            : primaryFile?.filename ?? buildRepurposeSessionLabel(s.sourceType, s.files);
        return {
          id: s.id,
          sourceType: resolveContentRepurposeSourceType(s.sourceType),
          status: s.status,
          analysisStep: s.analysisStep,
          fileCount: s.files.length,
          label: buildRepurposeSessionLabel(s.sourceType, s.files),
          previewUrl,
          previewLabel,
          updatedAt: s.updatedAt.toISOString(),
          queueActive,
        };
      })
    );
  }

  async listSessionOverview(
    userId: string,
    workspaceId: string,
    sourceType?: ContentRepurposeSourceType
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const typeFilter = sourceType ? { sourceType } : {};

    const [analyzingRows, completedRows] = await Promise.all([
      prisma.contentRepurposeSession.findMany({
        where: {
          workspaceId,
          status: ContentRepurposeSessionStatus.ANALYZING,
          ...typeFilter,
        },
        include: { files: { orderBy: { sortOrder: "asc" }, take: 3 } },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
      prisma.contentRepurposeSession.findMany({
        where: {
          workspaceId,
          status: ContentRepurposeSessionStatus.READY,
          ...typeFilter,
        },
        include: { files: { orderBy: { sortOrder: "asc" }, take: 3 } },
        orderBy: { updatedAt: "desc" },
        take: 20,
      }),
    ]);

    const [analyzing, recentlyCompleted] = await Promise.all([
      this.enrichSessionOverviewRows(analyzingRows),
      this.enrichSessionOverviewRows(completedRows),
    ]);

    const merged = [...analyzing, ...recentlyCompleted].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const latest = merged[0] ?? null;
    const latestId = latest?.id;
    const history = merged.filter((s, i) => i > 0 || s.id !== latestId).slice(0, 20);

    return { latest, history, analyzing, recentlyCompleted };
  }

  /** @deprecated Use listSessionOverview — kept for older clients */
  async listActiveAnalyzingSessions(
    userId: string,
    workspaceId: string,
    sourceType?: ContentRepurposeSourceType
  ) {
    const { analyzing } = await this.listSessionOverview(userId, workspaceId, sourceType);
    return { sessions: analyzing };
  }

  streamWorkspaceOverview(
    res: Response,
    userId: string,
    workspaceId: string,
    sourceType?: ContentRepurposeSourceType
  ): Promise<void> {
    return new Promise(async (resolve) => {
      await workspacesService.assertWorkspaceAccess(userId, workspaceId);

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const send = (payload: object) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      const unsubscribe = subscribeRepurposeWorkspaceEvents(
        workspaceId,
        (evt: RepurposeWorkspaceSessionEvent) => {
          if (sourceType && evt.type === "session_analyzing" && evt.sourceType !== sourceType) {
            return;
          }
          send(evt);
        }
      );

      res.on("close", () => {
        unsubscribe();
        res.end();
        resolve();
      });
    });
  }

  streamAnalysis(
    res: Response,
    userId: string,
    workspaceId: string,
    sessionId: string
  ): Promise<void> {
    return new Promise(async (resolve) => {
      await workspacesService.assertWorkspaceAccess(userId, workspaceId);
      const session = await prisma.contentRepurposeSession.findFirst({
        where: { id: sessionId, workspaceId },
      });
      if (!session) {
        res.status(404).json({ error: "Not found" });
        resolve();
        return;
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const understanding = parseUnderstanding(session.understandingJson);
      if (session.status === ContentRepurposeSessionStatus.READY && understanding) {
        writeSse(res, { type: "done", sessionId, understanding });
        res.end();
        resolve();
        return;
      }
      if (session.status === ContentRepurposeSessionStatus.FAILED) {
        writeSse(res, {
          type: "error",
          message: session.analysisError || "Analysis failed",
        });
        res.end();
        resolve();
        return;
      }

      let streamEnded = false;
      let dbPoll: ReturnType<typeof setInterval> | undefined;

      const endStream = () => {
        if (streamEnded) return;
        streamEnded = true;
        unsubscribe();
        if (dbPoll) clearInterval(dbPoll);
        res.end();
        resolve();
      };

      const unsubscribe = subscribeAnalyzeEvents(sessionId, (evt) => {
        writeSse(res, evt);
        if (evt.type === "done" || evt.type === "error") {
          endStream();
        }
      });

      let lastPolledStep: string | null = session.analysisStep;

      dbPoll = setInterval(async () => {
        if (streamEnded) return;
        try {
          const refreshed = await prisma.contentRepurposeSession.findFirst({
            where: { id: sessionId, workspaceId },
          });
          if (!refreshed) return;

          if (
            refreshed.analysisStep &&
            refreshed.analysisStep !== lastPolledStep &&
            isAnalysisStepId(refreshed.analysisStep)
          ) {
            lastPolledStep = refreshed.analysisStep;
            writeSse(res, {
              type: "step",
              step: refreshed.analysisStep,
              status: "started",
            });
          }

          const terminalUnderstanding = parseUnderstanding(refreshed.understandingJson);
          if (
            refreshed.status === ContentRepurposeSessionStatus.READY &&
            terminalUnderstanding
          ) {
            writeSse(res, {
              type: "done",
              sessionId,
              understanding: terminalUnderstanding,
            });
            endStream();
            return;
          }
          if (refreshed.status === ContentRepurposeSessionStatus.FAILED) {
            writeSse(res, {
              type: "error",
              message: refreshed.analysisError || "Analysis failed",
            });
            endStream();
          }
        } catch (e) {
          console.error("[contentRepurpose] analyze stream db poll error", e);
        }
      }, ANALYZE_STREAM_DB_POLL_MS);

      const deadline = Date.now() + ANALYZE_STREAM_WAIT_MS;
      let latest = session;
      while (
        !(await isRepurposeAnalyzeActive(sessionId)) &&
        latest.status === ContentRepurposeSessionStatus.UPLOADING &&
        Date.now() < deadline
      ) {
        await sleep(ANALYZE_STREAM_POLL_MS);
        const refreshed = await prisma.contentRepurposeSession.findFirst({
          where: { id: sessionId, workspaceId },
        });
        if (!refreshed) break;
        latest = refreshed;
      }

      const terminalUnderstanding = parseUnderstanding(latest.understandingJson);
      if (latest.status === ContentRepurposeSessionStatus.READY && terminalUnderstanding) {
        writeSse(res, { type: "done", sessionId, understanding: terminalUnderstanding });
        endStream();
        return;
      }
      if (latest.status === ContentRepurposeSessionStatus.FAILED) {
        writeSse(res, {
          type: "error",
          message: latest.analysisError || "Analysis failed",
        });
        endStream();
        return;
      }

      if (latest.status === ContentRepurposeSessionStatus.UPLOADING) {
        const jobActive = await isRepurposeAnalyzeActive(sessionId);
        if (!jobActive) {
          writeSse(res, { type: "error", message: "Analysis has not been started" });
          endStream();
          return;
        }
      }

      if (
        latest.status === ContentRepurposeSessionStatus.ANALYZING &&
        isAnalysisStepId(latest.analysisStep)
      ) {
        writeSse(res, {
          type: "step",
          step: latest.analysisStep,
          status: "started",
        });
      }

      res.on("close", () => {
        endStream();
      });
    });
  }

  async getSession(userId: string, workspaceId: string, sessionId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
      include: {
        files: { orderBy: { sortOrder: "asc" } },
        chatMessages: { orderBy: { createdAt: "asc" }, take: 100 },
      },
    });
    if (!session) throw new Error("Not found");

    return {
      id: session.id,
      status: session.status,
      sourceType: session.sourceType,
      saveToWorkspace: session.saveToWorkspace,
      analysisStep: session.analysisStep,
      analysisError: session.analysisError,
      understanding: parseUnderstanding(session.understandingJson),
      brief: parseBrief(session.briefJson),
      fileCount: session.files.length,
      files: session.files.map((f) => {
        const model = f.documentModelJson as FileUnderstanding | null;
        return {
          id: f.id,
          filename: f.filename,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          parseStatus: f.parseStatus,
          parseError: f.parseError,
          contentValue: model?.contentValue ?? null,
          fileSummary: model?.summary?.slice(0, 300) ?? null,
        };
      }),
      chatMessages: await Promise.all(
        session.chatMessages.map(async (m) => {
          const citations = parseCitationsJson(m.citationsJson);
          let sources = citations ? toPublicSources(citations.sources) : [];

          if (!sources.length && citations?.sources.some((s) => !s.fileId && s.chunkIds.length)) {
            const legacyIds = citations.sources.flatMap((s) => s.chunkIds);
            const resolved = await resolveCitationSources({
              prisma,
              sessionId: session.id,
              chunkIds: legacyIds,
            });
            sources = toPublicSources(resolved);
          }

          return {
            id: m.id,
            role: m.role,
            content: m.content,
            createdAt: m.createdAt.toISOString(),
            ...(sources.length > 0 ? { sources } : {}),
          };
        })
      ),
      lastPostRunId: session.lastPostRunId,
    };
  }

  async updateBrief(userId: string, workspaceId: string, sessionId: string, brief: PostBrief) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
    });
    if (!session) throw new Error("Not found");
    await prisma.contentRepurposeSession.update({
      where: { id: sessionId },
      data: { briefJson: brief as object },
    });
    return { ok: true };
  }

  async getUnderstanding(userId: string, workspaceId: string, sessionId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
      include: { files: true },
    });
    if (!session) throw new Error("Not found");
    const understanding = parseUnderstanding(session.understandingJson);
    return {
      summary: understanding?.summary ?? "",
      themes: understanding?.themes ?? [],
      insights: understanding?.insights ?? [],
      angles: understanding?.angles ?? [],
      fileCount: session.files.length,
      status: session.status,
    };
  }

  async deleteSession(userId: string, workspaceId: string, sessionId: string) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
    });
    if (!session) throw new Error("Not found");
    await prisma.contentRepurposeSession.delete({ where: { id: sessionId } });
    return { ok: true };
  }

  async sendChat(userId: string, workspaceId: string, sessionId: string, message: string) {
    const trimmed = message.trim();
    if (!trimmed) throw new Error("Message is required");

    let doneMessage: {
      id: string;
      role: "assistant";
      content: string;
      createdAt: string;
    } | null = null;

    await this.streamChat(userId, workspaceId, sessionId, trimmed, (evt) => {
      if (evt.type === "done") {
        doneMessage = evt.message;
      }
      if (evt.type === "error") {
        throw new Error(evt.message);
      }
    });

    if (!doneMessage) {
      throw new Error("Chat finished without a response");
    }

    return { message: doneMessage };
  }

  async streamChat(
    userId: string,
    workspaceId: string,
    sessionId: string,
    message: string,
    onEvent: (evt: ContentRepurposeChatStreamEvent) => void
  ): Promise<void> {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
    });
    if (!session) throw new Error("Not found");
    if (session.status !== ContentRepurposeSessionStatus.READY) {
      throw new Error("Session is not ready for chat");
    }

    const understanding = parseUnderstanding(session.understandingJson);
    if (!understanding) throw new Error("Understanding layer is missing");

    const trimmed = message.trim();
    if (!trimmed) throw new Error("Message is required");

    await prisma.contentRepurposeChatMessage.create({
      data: {
        sessionId,
        workspaceId,
        role: "user",
        content: trimmed,
      },
    });

    const history = await prisma.contentRepurposeChatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: "asc" },
      take: 20,
    });

    const agent = createRepurposeChatAgent({
      workspaceId,
      sessionId,
      understandingSummary: understanding.summary,
    });

    const { reply, citationChunkIds, citationHits } = await streamRepurposeChatTurn({
      agent,
      messages: buildRepurposeChatMessages(
        history.map((m) => ({ role: m.role, content: m.content }))
      ),
      send: onEvent,
    });

    const chunkIdsFromText = extractChunkIdsFromText(reply);
    const allChunkIds = [...new Set([...citationChunkIds, ...chunkIdsFromText])];
    let resolvedSources = await resolveCitationSources({
      prisma,
      sessionId,
      chunkIds: allChunkIds,
    });

    if (!resolvedSources.length && citationHits.length) {
      const byFile = new Map<string, (typeof resolvedSources)[number]>();
      for (const hit of citationHits) {
        if (!hit.file_id) continue;
        const existing = byFile.get(hit.file_id);
        if (existing) {
          if (!existing.chunkIds.includes(hit.chunk_id)) {
            existing.chunkIds.push(hit.chunk_id);
          }
        } else {
          byFile.set(hit.file_id, {
            fileId: hit.file_id,
            filename: hit.filename,
            chunkIds: [hit.chunk_id],
          });
        }
      }
      resolvedSources = [...byFile.values()];
    }

    const sanitizedReply = sanitizeAssistantContent(reply, resolvedSources);
    const publicSources = toPublicSources(resolvedSources);

    const assistant = await prisma.contentRepurposeChatMessage.create({
      data: {
        sessionId,
        workspaceId,
        role: "assistant",
        content: sanitizedReply,
        citationsJson:
          resolvedSources.length > 0
            ? ({ sources: resolvedSources } as object)
            : undefined,
      },
    });

    onEvent({
      type: "done",
      message: {
        id: assistant.id,
        role: "assistant",
        content: assistant.content,
        createdAt: assistant.createdAt.toISOString(),
        ...(publicSources.length > 0 ? { sources: publicSources } : {}),
      },
      citationChunkIds: allChunkIds,
      ...(publicSources.length > 0 ? { sources: publicSources } : {}),
    });
  }

  streamChatResponse(
    res: Response,
    userId: string,
    workspaceId: string,
    sessionId: string,
    message: string
  ): Promise<void> {
    return new Promise(async (resolve) => {
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders?.();

      const send = (evt: ContentRepurposeChatStreamEvent) => {
        if (res.writableEnded) return;
        writeSse(res, evt);
      };

      try {
        await this.streamChat(userId, workspaceId, sessionId, message, send);
        if (!res.writableEnded) res.end();
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Chat failed";
        if (!res.writableEnded) {
          send({ type: "error", message: msg });
          res.end();
        }
      } finally {
        resolve();
      }
    });
  }

  async streamGenerate(
    res: Response,
    userId: string,
    workspaceId: string,
    sessionId: string,
    body: GenerateRequestBody
  ) {
    await workspacesService.assertWorkspaceAccess(userId, workspaceId);
    const session = await prisma.contentRepurposeSession.findFirst({
      where: { id: sessionId, workspaceId },
    });
    if (!session) throw new Error("Not found");
    if (session.status !== ContentRepurposeSessionStatus.READY) {
      throw new Error("Analyze documents before generating a post");
    }

    const understanding = parseUnderstanding(session.understandingJson);
    const brief = body.brief ?? parseBrief(session.briefJson);
    const instruction = body.instruction.trim();
    if (!instruction) throw new Error("instruction is required");

    const deps = createDefaultRepurposeDeps();
    const retrievalQuery = [
      instruction,
      understanding?.summary ?? "",
      brief.direction ?? "",
      ...brief.items.map((i) => i.text),
    ]
      .filter(Boolean)
      .join("\n")
      .slice(0, 4000);

    const retrieval = await executeRepurposeKnowledgeRetriever(
      {
        workspace_id: workspaceId,
        session_id: sessionId,
        query: retrievalQuery || instruction,
        top_k: 8,
        options: { include_summary: true, min_similarity: 0.04 },
      },
      deps
    );

    const excerpt = retrieval.hits
      .map(
        (h, i) =>
          `[${i + 1}] (${h.filename}, chunk ${h.chunk_index}) ${h.chunk_summary ? `[summary] ${h.chunk_summary}\n` : ""}${h.text.slice(0, 900)}`
      )
      .join("\n\n");

    const briefLines: string[] = [];
    if (brief.direction) briefLines.push(`Direction: ${brief.direction}`);
    for (const item of brief.items) {
      briefLines.push(`- ${item.text}`);
    }

    const transformationIntent = body.intent?.trim() || "";
    const postGoal = mapRepurposeIntentToPostGoal(transformationIntent);

    // Post generation intake limits topic to 8k chars; keep the user ask here, not full RAG context.
    const POST_TOPIC_MAX = 8000;
    const coreTopicParts = [
      instruction,
      transformationIntent
        ? `Transformation intent (writing style): ${transformationIntent}`
        : "",
    ].filter(Boolean);
    let coreTopic = coreTopicParts.join("\n\n");
    if (coreTopic.length > POST_TOPIC_MAX) {
      coreTopic = coreTopic.slice(0, POST_TOPIC_MAX);
    }

    const sourceContext: string[] = [];
    if (briefLines.length) {
      sourceContext.push(`Post brief:\n${briefLines.join("\n")}`);
    }
    if (understanding?.summary) {
      sourceContext.push(`Document summary: ${understanding.summary}`);
    }
    if (excerpt) {
      sourceContext.push(`Source excerpts:\n${excerpt.slice(0, 12_000)}`);
    }

    const intake = {
      idea: coreTopic,
      topic: coreTopic,
      tone: body.settings.tone,
      length: body.settings.length,
      audience: body.settings.audienceTags,
      contentStyle: "hook_insight_cta",
      locale: "en-US",
      emojiPolicy: "minimal",
      hashtagPolicy: "few",
      source: "content_repurpose_documents",
      ...(postGoal ? { goal: postGoal } : {}),
      ...(sourceContext.length ? { sourceContext } : {}),
      templateFields: {
        contentRepurposeSessionId: sessionId,
        transformationIntent,
      },
    };

    await postGenerationService.streamCreateAndRun(res, userId, workspaceId, intake);
  }
}

export const contentRepurposeService = new ContentRepurposeService();
