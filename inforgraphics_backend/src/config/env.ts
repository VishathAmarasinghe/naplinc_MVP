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
  ICON_SERVER_BASE_URL: z.string().default("http://localhost:4000"),
  CONTENT_STRATEGIST_RECURSION_LIMIT: z.coerce.number().int().min(12).max(80).default(36),
});

export const env = envSchema.parse(process.env);
