import type { Request, Response } from "express";
import { contentRepurposeService } from "./contentRepurpose.service";
import type { PostBrief } from "./contentRepurpose.types";

function parseOverviewSourceType(
  value: unknown
): "documents" | "web" | "notes" | undefined {
  if (value === "web") return "web";
  if (value === "notes") return "notes";
  if (value === "documents") return "documents";
  return undefined;
}

function statusForError(message: string): number {
  if (message === "Forbidden") return 403;
  if (message === "Not found") return 404;
  if (message === "OPENAI_NOT_CONFIGURED") return 503;
  return 400;
}

export class ContentRepurposeController {
  async createSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const saveToWorkspace = req.body?.saveToWorkspace !== false;
      const raw = req.body?.sourceType;
      const sourceType =
        raw === "web" ? ("web" as const) : raw === "notes" ? ("notes" as const) : ("documents" as const);
      const session = await contentRepurposeService.createSession(userId, workspaceId, {
        saveToWorkspace,
        sourceType,
      });
      res.status(201).json({ session });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to create session";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async addNotes(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const notes = req.body?.notes;
      if (!Array.isArray(notes) || !notes.length) {
        return res.status(400).json({ error: "notes array is required" });
      }
      const result = await contentRepurposeService.addNotes({
        userId,
        workspaceId,
        sessionId,
        notes: notes.map((n: unknown) => {
          const o = n && typeof n === "object" ? (n as Record<string, unknown>) : {};
          return {
            title: typeof o.title === "string" ? o.title : undefined,
            text: String(o.text ?? ""),
          };
        }),
      });
      res.status(201).json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to add notes";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async addWebUrls(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const urls = req.body?.urls;
      if (!Array.isArray(urls) || !urls.length) {
        return res.status(400).json({ error: "urls array is required" });
      }
      const result = await contentRepurposeService.addWebUrls({
        userId,
        workspaceId,
        sessionId,
        urls: urls.map((u: unknown) => String(u)),
      });
      res.status(201).json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to add URLs";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async uploadFile(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const file = req.file as Express.Multer.File | undefined;
      if (!file) {
        return res.status(400).json({ error: "File is required (multipart field: file)." });
      }
      const record = await contentRepurposeService.addUploadedFile({
        userId,
        workspaceId,
        sessionId,
        filename: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        multerFilename: file.filename,
      });
      res.status(201).json({ file: record });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Upload failed";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async startAnalyze(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const result = await contentRepurposeService.startAnalysis(userId, workspaceId, sessionId);
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to start analysis";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async streamAnalyze(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      await contentRepurposeService.streamAnalysis(res, userId, workspaceId, sessionId);
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : "Stream failed";
        res.status(500).json({ error: message });
      }
    }
  }

  async listSessionOverview(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const sourceType = parseOverviewSourceType(req.query.sourceType);
      const result = await contentRepurposeService.listSessionOverview(
        userId,
        workspaceId,
        sourceType
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to list sessions";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async streamSessionOverview(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const sourceType = parseOverviewSourceType(req.query.sourceType);
      await contentRepurposeService.streamWorkspaceOverview(
        res,
        userId,
        workspaceId,
        sourceType
      );
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : "Overview stream failed";
        res.status(500).json({ error: message });
      }
    }
  }

  async listActiveSessions(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId } = req.params;
      const sourceType = parseOverviewSourceType(req.query.sourceType);
      const result = await contentRepurposeService.listActiveAnalyzingSessions(
        userId,
        workspaceId,
        sourceType
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to list active sessions";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const session = await contentRepurposeService.getSession(userId, workspaceId, sessionId);
      res.json(session);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load session";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async updateBrief(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const brief = req.body?.brief as PostBrief;
      if (!brief || typeof brief !== "object") {
        return res.status(400).json({ error: "brief is required" });
      }
      const result = await contentRepurposeService.updateBrief(
        userId,
        workspaceId,
        sessionId,
        brief
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to update brief";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async getUnderstanding(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const understanding = await contentRepurposeService.getUnderstanding(
        userId,
        workspaceId,
        sessionId
      );
      res.json(understanding);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to load understanding";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async deleteSession(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const result = await contentRepurposeService.deleteSession(
        userId,
        workspaceId,
        sessionId
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Failed to delete session";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async chat(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const message = typeof req.body?.message === "string" ? req.body.message : "";
      const result = await contentRepurposeService.sendChat(
        userId,
        workspaceId,
        sessionId,
        message
      );
      res.json(result);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "Chat failed";
      res.status(statusForError(message)).json({ error: message });
    }
  }

  async streamChat(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      const message = typeof req.body?.message === "string" ? req.body.message : "";
      await contentRepurposeService.streamChatResponse(
        res,
        userId,
        workspaceId,
        sessionId,
        message
      );
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : "Chat stream failed";
        res.status(500).json({ error: message });
      }
    }
  }

  async streamGenerate(req: Request, res: Response) {
    try {
      const userId = (req as any).user.id as string;
      const { workspaceId, sessionId } = req.params;
      await contentRepurposeService.streamGenerate(
        res,
        userId,
        workspaceId,
        sessionId,
        req.body
      );
    } catch (e: unknown) {
      if (!res.headersSent) {
        const message = e instanceof Error ? e.message : "Generation failed";
        res.status(statusForError(message)).json({ error: message });
      }
    }
  }
}

export const contentRepurposeController = new ContentRepurposeController();
