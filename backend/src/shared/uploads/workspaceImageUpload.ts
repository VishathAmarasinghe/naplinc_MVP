import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import multer, { type MulterError } from 'multer';
import { config } from '../config';

/** Maximum workspace image upload size (bytes). */
export const WORKSPACE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const uploadRoot = path.join(process.cwd(), 'uploads', 'workspaces');

function extensionForMime(mime: string): string {
  switch (mime) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/gif':
      return '.gif';
    case 'image/webp':
      return '.webp';
    default:
      return '';
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(uploadRoot, { recursive: true });
    cb(null, uploadRoot);
  },
  filename: (_req, file, cb) => {
    const ext = extensionForMime(file.mimetype) || path.extname(file.originalname).slice(0, 6) || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const uploader = multer({
  storage,
  limits: { fileSize: WORKSPACE_IMAGE_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) {
      cb(null, true);
      return;
    }
    cb(new Error('Only JPEG, PNG, GIF, and WebP images are allowed.'));
  },
});

/**
 * Parses multipart field `image`, saves under `uploads/workspaces/` on disk, enforces 5 MB max.
 */
export function workspaceImageUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  uploader.single('image')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    const multerErr = err as MulterError;
    if (multerErr?.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'Image must be 5 MB or smaller.' });
      return;
    }
    const message = err instanceof Error ? err.message : 'Upload failed.';
    res.status(400).json({ error: message });
  });
}

export function publicUrlForWorkspaceImageFile(filename: string): string {
  return `${config.publicBaseUrl}/uploads/workspaces/${filename}`;
}
