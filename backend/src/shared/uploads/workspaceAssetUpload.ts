import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { NextFunction, Request, Response } from "express";
import multer, { type MulterError } from "multer";
import { config } from "../config";

/** Maximum workspace asset upload size (bytes). */
export const WORKSPACE_ASSET_MAX_BYTES = 25 * 1024 * 1024;

const uploadRoot = path.join(process.cwd(), "uploads", "workspaces");

function extensionForMime(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return ".jpg";
    case "image/png":
      return ".png";
    case "image/gif":
      return ".gif";
    case "image/webp":
      return ".webp";
    case "text/plain":
      return ".txt";
    case "application/pdf":
      return ".pdf";
    case "application/msword":
      return ".doc";
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return ".docx";
    case "application/vnd.ms-powerpoint":
      return ".ppt";
    case "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      return ".pptx";
    case "text/rtf":
    case "application/rtf":
      return ".rtf";
    case "text/markdown":
      return ".md";
    default:
      return "";
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadRoot, { recursive: true });
    cb(null, uploadRoot);
  },
  filename: (_req, file, cb) => {
    const ext =
      extensionForMime(file.mimetype) ||
      path.extname(file.originalname).slice(0, 10) ||
      ".bin";
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const uploader = multer({
  storage,
  limits: { fileSize: WORKSPACE_ASSET_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (
      /^image\/(jpeg|png|gif|webp)$/.test(file.mimetype) ||
      file.mimetype === "text/plain" ||
      file.mimetype === "text/markdown" ||
      file.mimetype === "application/pdf" ||
      file.mimetype === "application/msword" ||
      file.mimetype === "application/rtf" ||
      file.mimetype === "text/rtf" ||
      file.mimetype === "application/vnd.ms-powerpoint" ||
      file.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.mimetype ===
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ) {
      cb(null, true);
      return;
    }
    cb(
      new Error(
        "Only JPEG, PNG, GIF, WebP, TXT, MD, RTF, PDF, DOC, DOCX, PPT, and PPTX files are allowed."
      )
    );
  },
});

/**
 * Parses multipart field `file` (or legacy `image`) and saves under `uploads/workspaces/`.
 */
export function workspaceAssetUploadMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  uploader.fields([
    { name: "file", maxCount: 1 },
    { name: "image", maxCount: 1 },
  ])(req, res, (err: unknown) => {
    if (!err) {
      const files = (req as any).files as
        | Record<string, Express.Multer.File[]>
        | undefined;
      const file = files?.file?.[0] ?? files?.image?.[0];
      if (file) {
        (req as any).file = file;
      }
      next();
      return;
    }
    const multerErr = err as MulterError;
    if (multerErr?.code === "LIMIT_FILE_SIZE") {
      res
        .status(400)
        .json({ error: "Asset must be 25 MB or smaller." });
      return;
    }
    const message = err instanceof Error ? err.message : "Upload failed.";
    res.status(400).json({ error: message });
  });
}

export function publicUrlForWorkspaceAssetFile(filename: string): string {
  return `${config.publicBaseUrl}/uploads/workspaces/${filename}`;
}
