import path from "path";
import { config } from "../../shared/config";

/** Relative path under UPLOADS_ROOT for Docling (e.g. workspaces/uuid.pdf). */
export function storagePathFromAssetUrl(url: string): string {
  const base = `${config.publicBaseUrl}/uploads/`;
  if (!url.startsWith(base)) {
    throw new Error("Asset URL is not under uploads");
  }
  return url.slice(base.length);
}

export function absolutePathFromStoragePath(storagePath: string): string {
  const root = path.resolve(config.docling.uploadsRoot);
  const resolved = path.resolve(root, storagePath);
  if (!resolved.startsWith(root)) {
    throw new Error("Invalid storage path");
  }
  return resolved;
}
