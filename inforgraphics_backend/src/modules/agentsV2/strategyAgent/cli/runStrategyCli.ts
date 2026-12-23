#!/usr/bin/env ts-node
/**
 * Terminal strategy agent — no HTTP server required.
 *
 * Interactive (default) — one prompt, then the agent decides next steps:
 *   npm run strategy:cli
 *   npm run strategy:cli -- "I want an infographic about how AI agents shape software development"
 *
 * Batch (multiple -m turns in one run):
 *   npm run strategy:cli -- -m "prompt" -m "more context" -m "finalize"
 *
 * Flags:
 *   --no-auto-finalize   Do not lock with fallback when agent has not finalized
 *   --out <path>         Write final blueprint + spec JSON to file
 *   -h, --help
 */
import fs from "fs";
import path from "path";
import readline from "readline";
import { hasLlm } from "../../../../lib/llm";
import { eventTimestamp } from "../../shared/events/pipeline.events";
import {
  finalizeStrategySession,
  getStrategySessionOrThrow,
  isDeterministicFallbackBlueprint,
  runStrategyFullFlowStream,
  runStrategyInterviewTurn,
  startStrategySession,
} from "../session/strategyInterview.service";
import { createStrategyCliPrinter } from "./strategyCliPrinter";
import type { StrategyFullFlowInput } from "../session/strategySession.types";

function printHelp(): void {
  console.log(`
Strategy Agent CLI (direct LangChain, no API)

  npm run strategy:cli
      One prompt to start; agent asks questions or proposes structure

  npm run strategy:cli -- "Your full prompt here"
      Same, with initial prompt on the command line

  npm run strategy:cli -- -m "turn 1" -m "turn 2" -m "finalize"
      Batch mode: all -m flags are user turns in order

  npm run strategy:cli -- --no-auto-finalize
      Interactive; will not force fallback lock at the end

  npm run strategy:cli -- --out ./strategy-result.json
      Save final blueprint + spec to a file

  npm run strategy:cli -- --wireframe-out ./wireframe.html
      Save latest wireframe HTML preview when emit_strategy_wireframe runs

Commands (interactive):
  /finalize  Lock blueprint (uses agent draft, or deterministic fallback if none)
  /status    Show session status
  /quit      Exit without saving
`);
}

function parseArgs(argv: string[]): {
  topic?: string;
  initialPrompt?: string;
  messages: string[];
  autoFinalize: boolean;
  outPath?: string;
  wireframeOutPath?: string;
  interactive: boolean;
  canvasPreset?: string;
} {
  const messages: string[] = [];
  const positional: string[] = [];
  let topic: string | undefined;
  let autoFinalize = true;
  let outPath: string | undefined;
  let wireframeOutPath: string | undefined;
  let interactive = true;
  let canvasPreset: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "-h" || a === "--help") {
      printHelp();
      process.exit(0);
    }
    if (a === "--no-auto-finalize") {
      autoFinalize = false;
      continue;
    }
    if (a === "--batch") {
      interactive = false;
      continue;
    }
    if ((a === "--topic" || a === "-t") && argv[i + 1]) {
      topic = argv[++i];
      continue;
    }
    if ((a === "--message" || a === "-m") && argv[i + 1]) {
      messages.push(argv[++i]!);
      interactive = false;
      continue;
    }
    if (a === "--out" && argv[i + 1]) {
      outPath = argv[++i];
      continue;
    }
    if (a === "--wireframe-out" && argv[i + 1]) {
      wireframeOutPath = argv[++i];
      continue;
    }
    if (a === "--canvas" && argv[i + 1]) {
      canvasPreset = argv[++i];
      continue;
    }
    if (!a.startsWith("-")) {
      positional.push(a);
    }
  }

  if (messages.length > 0) {
    interactive = false;
  }

  const initialPrompt =
    positional.join(" ").trim() || topic?.trim() || undefined;

  return {
    topic,
    initialPrompt,
    messages,
    autoFinalize,
    outPath,
    wireframeOutPath,
    interactive,
    canvasPreset,
  };
}

function writeOutput(
  outPath: string,
  payload: Record<string, unknown>
): void {
  const abs = path.resolve(outPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(payload, null, 2), "utf8");
  console.log(`\nWrote ${abs}`);
}

async function runBatch(
  input: StrategyFullFlowInput,
  outPath?: string,
  wireframeOutPath?: string
): Promise<void> {
  const { send, flushAssistant } = createStrategyCliPrinter({ wireframeOutPath });
  let finalPayload: Record<string, unknown> | null = null;

  const wrappingSend = (ev: Parameters<typeof send>[0]) => {
    if (ev.type === "strategy.interview.complete") {
      finalPayload = {
        sessionId: ev.sessionId,
        locked: ev.locked,
        usedFallback: ev.usedFallback,
        blueprint: ev.blueprint,
        spec: ev.spec,
        brief: ev.brief,
      };
    }
    send(ev);
  };

  await runStrategyFullFlowStream({
    input,
    send: wrappingSend,
    compile: false,
  });

  flushAssistant();

  if (outPath && finalPayload) {
    writeOutput(outPath, finalPayload);
  }
}

async function runInteractive(options: {
  initialPrompt?: string;
  autoFinalize: boolean;
  outPath?: string;
  wireframeOutPath?: string;
  canvasPreset?: string;
}): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const question = (q: string) =>
    new Promise<string>((resolve) => rl.question(q, resolve));

  console.log("Strategy Agent — interactive CLI");
  console.log(
    hasLlm()
      ? `LLM: enabled (${process.env.LLM_MODEL ?? "default model"})`
      : "LLM: DISABLED — turns will use deterministic fallback only"
  );
  console.log("Commands: /finalize /status /quit\n");

  const userPrompt =
    options.initialPrompt?.trim() ||
    (await question("Your prompt: ")).trim();
  if (!userPrompt) {
    console.error("No prompt provided.");
    rl.close();
    process.exit(1);
  }

  const { session } = startStrategySession({
    message: userPrompt,
    canvasPreset: options.canvasPreset as StrategyFullFlowInput["canvasPreset"],
  });
  const sessionId = session.sessionId;
  const { send, flushAssistant } = createStrategyCliPrinter({
    wireframeOutPath: options.wireframeOutPath,
  });
  let turnIndex = 0;

  console.log(`\nSession: ${sessionId}`);
  console.log(`Brief topic: ${session.userBrief.topic}\n`);

  const runTurn = async (userMessage: string) => {
    console.log(`\n--- You ---\n${userMessage}\n`);
    await runStrategyInterviewTurn({
      sessionId,
      message: userMessage,
      send,
      emitRunStarted: turnIndex === 0,
    });
    flushAssistant();
    turnIndex += 1;
    const s = getStrategySessionOrThrow(sessionId);
    if (s.status === "locked") {
      console.log("\nBlueprint locked by agent.");
      return true;
    }
    return false;
  };

  try {
    const doneFirst = await runTurn(userPrompt);
    if (doneFirst) {
      rl.close();
      await printFinal(sessionId, options.outPath);
      return;
    }

    while (true) {
      const line = (await question("\nYou (or /finalize /status /quit): ")).trim();
      if (!line) continue;
      if (line === "/quit" || line === "/exit") {
        console.log("Exited without finalize.");
        break;
      }
      if (line === "/status") {
        const s = getStrategySessionOrThrow(sessionId);
        console.log({
          status: s.status,
          hasDraft: Boolean(s.draftBlueprint),
          hasLocked: Boolean(s.lockedBlueprint),
          agreementSections: s.agreementSections.length,
          hasWireframe: Boolean(s.wireframeDocument),
        });
        continue;
      }
      if (line === "/finalize") {
        const result = finalizeStrategySession(sessionId);
        flushAssistant();
        printFinalizeResult(result);
        if (options.outPath) {
          writeOutput(options.outPath, {
            sessionId,
            ...result,
            usedFallback: isDeterministicFallbackBlueprint(result.blueprint!),
          });
        }
        break;
      }

      const done = await runTurn(line);
      if (done) break;
    }

    if (options.autoFinalize) {
      const s = getStrategySessionOrThrow(sessionId);
      if (s.status !== "locked") {
        console.log(
          "\n[auto-finalize] Session still draft — locking now (may use fallback if no agent blueprint)."
        );
        const result = finalizeStrategySession(sessionId);
        printFinalizeResult(result);
        if (options.outPath) {
          writeOutput(options.outPath, {
            sessionId,
            ...result,
            usedFallback: isDeterministicFallbackBlueprint(result.blueprint!),
          });
        }
      }
    } else {
      const s = getStrategySessionOrThrow(sessionId);
      if (s.status !== "locked") {
        console.log(
          "\nSession left open (draft). Run /finalize or call finalizeStrategySession in another tool."
        );
      }
    }
  } finally {
    rl.close();
  }
}

async function printFinal(sessionId: string, outPath?: string): Promise<void> {
  const result = finalizeStrategySession(sessionId);
  printFinalizeResult(result);
  if (outPath) {
    writeOutput(outPath, {
      sessionId,
      ...result,
      usedFallback: isDeterministicFallbackBlueprint(result.blueprint!),
    });
  }
}

function printFinalizeResult(result: ReturnType<typeof finalizeStrategySession>): void {
  const fb = isDeterministicFallbackBlueprint(result.blueprint!);
  console.log("\n=== Final strategy output ===");
  console.log(`Source: ${fb ? "DETERMINISTIC FALLBACK" : "agent blueprint"}`);
  console.log(`Sections: ${result.blueprint?.sections.length ?? 0}`);
  for (const s of result.blueprint?.sections ?? []) {
    console.log(`  - ${s.id}: ${s.visualPattern} (${s.role})`);
  }
  if (result.blueprint?.chatSummary) {
    console.log(`Summary: ${result.blueprint.chatSummary}`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (!args.interactive) {
    if (args.messages.length === 0) {
      printHelp();
      process.exit(1);
    }
    await runBatch(
      {
        topic: args.topic,
        messages: args.messages,
        autoFinalize: args.autoFinalize,
        canvasPreset: args.canvasPreset as StrategyFullFlowInput["canvasPreset"],
      },
      args.outPath,
      args.wireframeOutPath
    );
    return;
  }

  await runInteractive({
    initialPrompt: args.initialPrompt,
    autoFinalize: args.autoFinalize,
    outPath: args.outPath,
    wireframeOutPath: args.wireframeOutPath,
    canvasPreset: args.canvasPreset,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
