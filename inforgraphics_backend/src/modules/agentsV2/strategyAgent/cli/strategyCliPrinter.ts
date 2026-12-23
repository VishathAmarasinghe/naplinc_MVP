import fs from "fs";
import path from "path";
import type { AgentsV2StreamEvent } from "../../shared/events/pipeline.events";
import type { StrategyAgreementSection } from "../../shared/contracts/strategyAgreement.schema";
import { isDeterministicFallbackBlueprint } from "../session/strategyInterview.service";
import type { DesignBlueprint } from "../../shared/contracts/designBlueprint.schema";

export type StrategyCliPrinterState = {
  assistantBuffer: string;
  agreementSections: StrategyAgreementSection[];
  wireframeDocument: { html: string; css: string; title?: string } | null;
};

export type StrategyCliPrinterOptions = {
  wireframeOutPath?: string;
};

export function createStrategyCliPrinter(options?: StrategyCliPrinterOptions): {
  state: StrategyCliPrinterState;
  send: (ev: AgentsV2StreamEvent) => void;
  flushAssistant: () => void;
} {
  const state: StrategyCliPrinterState = {
    assistantBuffer: "",
    agreementSections: [],
    wireframeDocument: null,
  };

  const flushAssistant = () => {
    if (state.assistantBuffer.trim()) {
      process.stdout.write("\n");
      printQuickPickHint(state.assistantBuffer);
    }
    state.assistantBuffer = "";
  };

  const send = (ev: AgentsV2StreamEvent) => {
    switch (ev.type) {
      case "assistant_delta":
        state.assistantBuffer += ev.text;
        process.stdout.write(ev.text);
        break;

      case "reasoning_delta":
        process.stderr.write(ev.text);
        break;

      case "strategy.flow.started":
        console.log("\n=== Strategy flow ===");
        console.log(`Session: ${ev.sessionId}`);
        console.log(`Topic: ${ev.topic}`);
        console.log(`Turns: ${ev.turnCount}`);
        break;

      case "strategy.turn.started":
        flushAssistant();
        console.log(`\n--- Turn ${ev.turnIndex + 1} (you) ---`);
        console.log(ev.userMessage);
        console.log(`\n--- Turn ${ev.turnIndex + 1} (assistant) ---`);
        break;

      case "intent.routed":
        console.log(
          `\n[route] ${ev.route.archetypeId} — ${ev.route.archetypeLabel ?? ""}`
        );
        break;

      case "tool_call_started":
        flushAssistant();
        console.log(`\n[tool] ${ev.toolName} …`);
        break;

      case "tool_call_completed":
        console.log(`[tool] ${ev.toolName} done`);
        break;

      case "strategy.wireframe.ready":
        flushAssistant();
        state.agreementSections = ev.sections;
        state.wireframeDocument = {
          html: ev.html,
          css: ev.css,
          title: ev.title,
        };
        printAgreementSections(ev.sections, ev.title);
        if (options?.wireframeOutPath) {
          writeWireframeFile(options.wireframeOutPath, ev.html, ev.css);
        }
        break;

      case "blueprint.section.draft":
        console.log(`[blueprint draft] section "${ev.sectionId}" (internal)`);
        break;

      case "blueprint.updated":
        printBlueprintSummary(ev.blueprint, "draft updated");
        break;

      case "blueprint.locked":
        flushAssistant();
        printBlueprintSummary(ev.blueprint, "LOCKED");
        break;

      case "strategy.interview.complete": {
        flushAssistant();
        const fb = isDeterministicFallbackBlueprint(ev.blueprint);
        console.log("\n=== Interview complete ===");
        console.log(`Locked: ${ev.locked}`);
        console.log(
          `Blueprint source: ${fb ? "DETERMINISTIC FALLBACK" : "LLM / agent tools"}`
        );
        if (fb) {
          console.log(
            "  Tip: Add more chat turns before finalize, or answer the agent's questions so it can call emit_strategy_wireframe."
          );
        }
        if (state.agreementSections.length > 0) {
          console.log("\n--- Agreement (chat view) ---");
          printAgreementSections(state.agreementSections, state.wireframeDocument?.title);
        }
        printBlueprintSummary(ev.blueprint, "final");
        break;
      }

      case "strategy.flow.complete":
        console.log(`\n[flow complete] phase=${ev.phase} locked=${ev.locked}`);
        break;

      case "error":
        flushAssistant();
        console.error(`\n[error] ${ev.message}`);
        break;

      default:
        break;
    }
  };

  return { state, send, flushAssistant };
}

function printAgreementSections(
  sections: StrategyAgreementSection[],
  title?: string
): void {
  console.log("\n--- Structure (chat agreement) ---");
  if (title) {
    console.log(`Title: ${title}`);
  }
  for (const section of sections) {
    console.log(`\n  ${section.title}`);
    if (section.columns && section.columns.length > 0) {
      for (const col of section.columns) {
        if (col.label) {
          console.log(`    [${col.label}]`);
        }
        for (const bullet of col.bullets ?? []) {
          console.log(`      • ${bullet}`);
        }
      }
    } else {
      for (const bullet of section.bullets) {
        console.log(`    • ${bullet}`);
      }
    }
  }
  console.log("\n  (Wireframe preview sent to canvas / --wireframe-out if configured)\n");
}

function writeWireframeFile(outPath: string, html: string, css: string): void {
  const abs = path.resolve(outPath);
  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>${css}</style>
</head>
<body style="margin:0;width:1080px;height:1080px;">
<div id="rnd-canvas" style="width:1080px;height:1080px;">${html}</div>
</body>
</html>`;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, doc, "utf8");
  console.log(`[wireframe] Wrote ${abs}`);
}

/** Detect "A) … B) …" quick picks from assistant text for terminal UX. */
function printQuickPickHint(assistantText: string): void {
  const picks: string[] = [];
  const re = /^\s*([A-D])\)\s*(.+)$/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(assistantText)) !== null) {
    picks.push(`${m[1]}) ${m[2]!.trim().slice(0, 72)}`);
  }
  if (picks.length === 0) return;
  console.log("\n--- Quick picks (optional) ---");
  for (const p of picks) {
    console.log(`  ${p}`);
  }
  console.log("  Or type your own answer, or: Recommend for me\n");
}

function printBlueprintSummary(blueprint: DesignBlueprint, label: string): void {
  const fb = isDeterministicFallbackBlueprint(blueprint);
  console.log(`\n[blueprint ${label}]${fb ? " (fallback)" : ""}`);
  console.log(`  title: ${blueprint.title}`);
  console.log(`  archetype: ${blueprint.archetypeId}`);
  console.log(`  approval: ${blueprint.approval?.status}`);
  console.log(`  sections (internal):`);
  for (const s of blueprint.sections ?? []) {
    console.log(`    - ${s.id} | ${s.role} | ${s.purpose?.slice(0, 60) ?? ""}`);
  }
}
