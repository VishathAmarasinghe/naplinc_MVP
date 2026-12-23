import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4100),
  DATABASE_URL: z.string().min(1),
  CORS_ORIGIN: z.string().default("http://localhost:3001"),
  OPENAI_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default("gpt-4o-mini"),
  /** Default temperature for generic createChatModel() calls. */
  LLM_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.4),
  STRATEGY_INTERVIEW_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.45),
  STRATEGY_AGENT_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.35),
  CONTENT_STRATEGIST_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.35),
  DESIGN_AGENT_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.35),
  BODY_COMPOSER_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.25),
  LAYOUT_COMPILER_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.2),
  LAYOUT_PLANNER_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.2),
  SECTION_COMPILER_TEMPERATURE: z.coerce.number().min(0).max(2).default(0.1),
  /** Reasoning models (gpt-5, o-series). Set effort to `none` to disable. */
  LLM_REASONING_EFFORT: z
    .enum(["none", "low", "medium", "high"])
    .default("low"),
  LLM_REASONING_SUMMARY: z.enum(["none", "auto", "detailed"]).default("auto"),
  ICON_SERVER_BASE_URL: z.string().default("http://localhost:4000"),
  CONTENT_STRATEGIST_RECURSION_LIMIT: z.coerce.number().int().min(12).max(80).default(36),
  BODY_COMPOSER_RECURSION_LIMIT: z.coerce.number().int().min(12).max(80).default(40),
  LAYOUT_COMPILER_RECURSION_LIMIT: z.coerce.number().int().min(12).max(80).default(40),
  LAYOUT_PLANNER_MODEL: z.string().default("gpt-4o-mini"),
  LAYOUT_PLANNER_RECURSION_LIMIT: z.coerce.number().int().min(8).max(40).default(12),
  SECTION_COMPILER_MODEL: z.string().default("gpt-4o-mini"),
  SECTION_COMPILER_RECURSION_LIMIT: z.coerce.number().int().min(8).max(40).default(12),
  AGENTS_V2_ARTIFACTS_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /** Relative or absolute path for saved artifacts. */
  AGENTS_V2_ARTIFACTS_DIR: z.string().default(".agents-v2-artifacts"),
  SECTION_COMPILER_PARALLEL: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  MAX_SECTION_COMPILE_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  LANGSMITH_TRACING: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  LANGCHAIN_TRACING_V2: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  LANGSMITH_API_KEY: z.string().optional(),
  LANGCHAIN_API_KEY: z.string().optional(),
  LANGSMITH_PROJECT: z.string().optional(),
  LANGCHAIN_PROJECT: z.string().optional(),
  LANGSMITH_ENDPOINT: z.string().optional(),
  LANGCHAIN_ENDPOINT: z.string().optional(),
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  langsmith: {
    enabled:
      parsed.LANGSMITH_TRACING ||
      parsed.LANGCHAIN_TRACING_V2 === true,
    apiKey: parsed.LANGSMITH_API_KEY || parsed.LANGCHAIN_API_KEY,
    project:
      parsed.LANGSMITH_PROJECT ||
      parsed.LANGCHAIN_PROJECT ||
      "naplinc-infographics",
    endpoint: parsed.LANGSMITH_ENDPOINT || parsed.LANGCHAIN_ENDPOINT,
  },
};
