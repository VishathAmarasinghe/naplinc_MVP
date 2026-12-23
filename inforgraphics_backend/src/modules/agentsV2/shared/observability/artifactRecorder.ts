import fs from "fs";
import path from "path";
import { env } from "../../../../config/env";

export type AgentsV2ArtifactName =
  | "brief"
  | "intentRoute"
  | "contentPlan"
  | "designBlueprint"
  | "semanticSpec"
  | "layoutPlan"
  | "layoutDocument"
  | "compileResult"
  | "validation"
  | "runSummary"
  | "error";

export type ArtifactRecorder = {
  enabled: boolean;
  baseDir: string;
  writeJson: (requestId: string, name: AgentsV2ArtifactName, payload: unknown) => void;
};

function tryMkdirp(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function safeJson(value: unknown): string {
  return JSON.stringify(
    value,
    (_k, v) => {
      if (typeof v === "bigint") return v.toString();
      return v;
    },
    2
  );
}

function normalizeBaseDir(baseDir: string): string {
  if (path.isAbsolute(baseDir)) return baseDir;
  return path.join(process.cwd(), baseDir);
}

function artifactPath(baseDir: string, requestId: string, name: AgentsV2ArtifactName) {
  const runDir = path.join(baseDir, requestId);
  return {
    runDir,
    file: path.join(runDir, `${name}.json`),
  };
}

function writeAtomic(filePath: string, contents: string) {
  const tmp = `${filePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, contents, "utf8");
  fs.renameSync(tmp, filePath);
}

export function createArtifactRecorder(): ArtifactRecorder {
  const enabled = env.AGENTS_V2_ARTIFACTS_ENABLED === true;
  const baseDir = normalizeBaseDir(env.AGENTS_V2_ARTIFACTS_DIR);

  return {
    enabled,
    baseDir,
    writeJson: (requestId, name, payload) => {
      if (!enabled) return;
      try {
        const p = artifactPath(baseDir, requestId, name);
        tryMkdirp(p.runDir);
        writeAtomic(p.file, safeJson(payload));
      } catch {
        // Intentionally swallow artifact I/O errors.
      }
    },
  };
}

