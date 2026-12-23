import type { LayoutPatch } from "../patchEngine/schemas/layoutPatch.schema";
import type { LayoutDocument } from "../../agents/layoutCompiler/types";
import type { ValidationResult } from "../validatorEngine";
import type { SemanticLayoutSpec } from "../shared/contracts/semanticLayoutSpec.schema";
import type { SpatialBlueprint } from "../layoutPlanner/schemas/spatialBlueprint.schema";
import { createLayoutScaffoldFromSpec } from "../patchEngine/createLayoutScaffold";
import { mergePatches } from "../patchEngine/applyPatch";
import { validateMergedLayout } from "../patchEngine/validateMergedLayout";
import {
  buildSectionCompilePayload,
  planSectionCompileJobs,
  type SectionCompileJob,
} from "./input/planSectionCompileJobs";
import { runSectionCompilerWorker } from "./agent/runSectionCompilerWorker";
import { attachDesignSystemFromSpec } from "./lib/attachDesignSystemFromSpec";
import type { LayoutNode } from "../../agents/layoutCompiler/types/layoutDocument.types";
import { autoRecoverSection } from "../validatorEngine";
import { normalizeSectionGridForValidation } from "./lib/sectionPlacement";
import { createArtifactRecorder } from "../shared/observability/artifactRecorder";

export type CompileStreamEmit = (event: {
  type: string;
  [key: string]: unknown;
}) => void;

export type CompileOrchestratorResult = {
  layout: LayoutDocument;
  patches: LayoutPatch[];
  completedParts: string[];
  sectionErrors: Record<string, string>;
  validation: ValidationResult | null;
  /** True when any section used the deterministic fallback compiler. */
  compileUsedFallback: boolean;
};

export type CompileOrchestratorOptions = {
  emit?: CompileStreamEmit;
  useLlm?: boolean;
  autoFix?: boolean;
  /** LangSmith thread id — same as pipeline requestId when available. */
  requestId?: string;
};

async function compileJobWithRetry(
  spec: SemanticLayoutSpec,
  job: SectionCompileJob,
  pendingNested: LayoutNode[],
  options: CompileOrchestratorOptions
) {
  const payload = buildSectionCompilePayload(spec, job);
  return runSectionCompilerWorker({
    payload,
    job,
    pendingNested,
    useLlm: options.useLlm,
    emit: options.emit,
    requestId: options.requestId,
  });
}

export async function runCompileOrchestrator(
  spec: SemanticLayoutSpec,
  blueprint: SpatialBlueprint,
  options: CompileOrchestratorOptions = {}
): Promise<CompileOrchestratorResult> {
  const artifacts = createArtifactRecorder();
  let layout = createLayoutScaffoldFromSpec(spec);
  options.emit?.({ type: "layout.scaffold.ready", layout });

  const jobs = planSectionCompileJobs(spec, blueprint);
  const patches: LayoutPatch[] = [];
  const completedParts: string[] = [];
  const sectionErrors: Record<string, string> = {};
  const pendingNestedByParent: Record<string, LayoutNode[]> = {};
  let compileUsedFallback = false;

  for (const job of jobs) {
    options.emit?.({
      type: "section.compile.started",
      partId: job.partId,
      sectionId: job.sectionId,
    });

    try {
      const pendingNested =
        job.kind === "root_section" ? pendingNestedByParent[job.sectionId] ?? [] : [];

      const result = await compileJobWithRetry(spec, job, pendingNested, options);
      if (result.usedFallback) compileUsedFallback = true;

      if (job.kind === "nested_section" && job.parentSectionId) {
        const list = pendingNestedByParent[job.parentSectionId] ?? [];
        list.push(result.sectionNode);
        pendingNestedByParent[job.parentSectionId] = list;
      }

      if (!result.skipPatch) {
        patches.push(result.patch);
        layout = mergePatches(layout, [result.patch]);
        options.emit?.({ type: "layout.patch", patch: result.patch });
      }

      if (result.recovered) {
        options.emit?.({
          type: "layout.section.fixed",
          sectionId: job.sectionId,
          partId: job.partId,
        });
      }

      completedParts.push(job.partId);
      options.emit?.({
        type: "section.compile.completed",
        partId: job.partId,
        sectionId: job.sectionId,
        usedFallback: result.usedFallback,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Compile failed";
      sectionErrors[job.sectionId] = message;
      options.emit?.({
        type: "section.compile.failed",
        partId: job.partId,
        sectionId: job.sectionId,
        message,
      });
    }
  }

  layout = attachDesignSystemFromSpec(layout, spec);
  options.emit?.({ type: "layout.validation.started" });

  let validation = validateMergedLayout(
    layout,
    spec.designIntent.iconTheme ?? "material-symbols"
  );

  if (!validation.valid && options.autoFix !== false) {
    const iconPrefix = spec.designIntent.iconTheme ?? "material-symbols";
    let fixedAny = false;
    for (const section of layout.root.children ?? []) {
      const subgrid = {
        columns: section.subgrid?.columns ?? 12,
        rows: section.subgrid?.rows ?? section.grid?.rowSpan ?? 24,
      };
      const sectionResult = validateMergedLayout(
        {
          ...layout,
          root: { ...layout.root, children: [section] },
        },
        iconPrefix
      );
      if (sectionResult.valid) continue;

      const canvasRowStart = section.grid?.rowStart ?? 1;
      const rowSpan = section.grid?.rowSpan ?? subgrid.rows;
      const localSection = normalizeSectionGridForValidation(section);
      const recovered = autoRecoverSection(localSection, {
        subgrid: { columns: subgrid.columns, rows: rowSpan },
        iconPrefix,
        sectionId: section.id,
      });
      if (recovered.appliedFixes.length > 0) {
        fixedAny = true;
        const idx = layout.root.children!.findIndex((c: LayoutNode) => c.id === section.id);
        if (idx >= 0) {
          layout.root.children![idx] = {
            ...recovered.node,
            grid: {
              colStart: recovered.node.grid?.colStart ?? 1,
              colSpan: recovered.node.grid?.colSpan ?? 12,
              rowStart: canvasRowStart,
              rowSpan,
            },
            subgrid: { columns: subgrid.columns, rows: rowSpan },
          };
        }
        options.emit?.({
          type: "layout.section.fixed",
          sectionId: section.id,
        });
      }
    }
    if (fixedAny) {
      validation = validateMergedLayout(layout, iconPrefix);
    }
  }

  if (validation.valid) {
    options.emit?.({ type: "layout.validation.passed" });
  } else {
    sectionErrors._document = validation.errors.map((e) => e.message).join("; ");
    options.emit?.({
      type: "layout.validation.failed",
      errors: validation.errors,
      fixes: validation.fixes,
    });
  }

  options.emit?.({
    type: "layout.update",
    layout,
    patchCount: patches.length,
  });
  options.emit?.({ type: "layout.document.ready", layout });

  if (options.requestId) {
    artifacts.writeJson(options.requestId, "layoutDocument", layout);
    artifacts.writeJson(options.requestId, "compileResult", {
      requestId: options.requestId,
      compileUsedFallback,
      patchCount: patches.length,
      completedParts,
      sectionErrors,
      validation,
    });
  }

  return {
    layout,
    patches,
    completedParts,
    sectionErrors,
    validation,
    compileUsedFallback,
  };
}
