import { HumanMessage } from "@langchain/core/messages";
import { env } from "../../../config/env";
import { hasLlm } from "../../../lib/llm";
import { composePostDocument } from "../../templates/composePostDocument";
import { createBodyComposerAgent } from "./agent";
import { buildFallbackPostDesign } from "./lib/fallbackPostDesign";
import type { BodyComposerRunInput } from "./schemas/postDesignSpec.schema";
import { bodyComposerRunInputSchema, postDesignSpecSchema } from "./schemas/postDesignSpec.schema";
import type { PostDesignSpec } from "./schemas/postDesignSpec.schema";

export type RunBodyComposerResult = {
  postDesign: PostDesignSpec;
  document: { html: string; css: string };
  usedFallback: boolean;
  warning?: string;
};

export async function runBodyComposer(
  input: BodyComposerRunInput
): Promise<RunBodyComposerResult> {
  const { contentPlan } = bodyComposerRunInputSchema.parse(input);

  if (!hasLlm()) {
    const postDesign = buildFallbackPostDesign(contentPlan);
    const document = composePostDocument({
      preset: postDesign.preset,
      header: {
        templateId: postDesign.header.templateId,
        slots: postDesign.header.slots,
      },
      footer: {
        templateId: postDesign.footer.templateId,
        slots: postDesign.footer.slots,
      },
      bodyHtml: postDesign.body.html,
      bodyCss: postDesign.body.css,
    });
    return {
      postDesign,
      document,
      usedFallback: true,
      warning: "OPENAI_API_KEY not configured; used deterministic fallback.",
    };
  }

  const bundle = createBodyComposerAgent(contentPlan);
  const result = await bundle.agent.invoke(
    { messages: [new HumanMessage(bundle.userMessage)] },
    { recursionLimit: env.BODY_COMPOSER_RECURSION_LIMIT }
  );

  let postDesign =
    bundle.deps.runContext.finalizedSpec ??
    buildFallbackPostDesign(contentPlan);

  let usedFallback = !bundle.deps.runContext.finalizedSpec;
  let warning: string | undefined;

  if (!bundle.deps.runContext.finalizedSpec) {
    warning = "Agent did not finalize; used deterministic fallback PostDesignSpec.";
  } else {
    postDesign = postDesignSpecSchema.parse(
      bundle.deps.runContext.finalizedSpec
    );
  }

  const document =
    bundle.deps.runContext.composedDocument ??
    composePostDocument({
      preset: postDesign.preset,
      header: {
        templateId: postDesign.header.templateId,
        slots: postDesign.header.slots,
      },
      footer: {
        templateId: postDesign.footer.templateId,
        slots: postDesign.footer.slots,
      },
      bodyHtml: postDesign.body.html,
      bodyCss: postDesign.body.css,
    });

  void result;

  return { postDesign, document, usedFallback, warning };
}
