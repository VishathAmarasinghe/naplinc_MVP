import dotenv from 'dotenv';
import path from 'path';
import { readEncryptionKey } from '../security/secrets';

dotenv.config({ path: path.join(__dirname, '../../../.env') });

const port = parseInt(process.env.PORT || '5500', 10);

/** Public origin for absolute URLs stored in the database (workspace images, etc.). */
const publicBaseUrl = (process.env.API_PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');

export const config = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  /** No trailing slash. Used when persisting uploaded file URLs to the database. */
  publicBaseUrl,
  database: {
    url: process.env.DATABASE_URL,
  },
  mail: {
    host: process.env.SMTP_HOST || 'localhost',
    port: parseInt(process.env.SMTP_PORT || '1025', 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    security: process.env.SMTP_SECURITY,
    from: process.env.MAIL_FROM || 'noreply@naplinc.com',
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET || 'fallback_secret',
    /** Encrypts LinkedIn tokens in the database. */
    get tokenEncryptionKey() {
      return readEncryptionKey(process.env);
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackUrl: process.env.GOOGLE_CALLBACK_URL,
    },
    linkedin: {
      clientId: process.env.LINKEDIN_CLIENT_ID,
      clientSecret: process.env.LINKEDIN_CLIENT_SECRET,
      callbackUrl: process.env.LINKEDIN_CALLBACK_URL,
      /** Redirect URI for workspace LinkedIn connections (3-legged OAuth), distinct from sign-in callback. */
      connectCallbackUrl:
        process.env.LINKEDIN_CONNECT_CALLBACK_URL ||
        `${publicBaseUrl}/api/workspaces/linkedin/oauth/callback`,
      /** Version header for `https://api.linkedin.com/rest/...` (e.g. identityMe). Must match your LinkedIn app product version. */
      restApiVersion: process.env.LINKEDIN_REST_API_VERSION || '202604',
      /**
       * Space-separated in env. LinkedIn does not accept `offline_access` on the v2 authorize URL (invalid_scope_error).
       * `r_profile_basicinfo` enables GET /rest/identityMe (headline, photo, name) on supported app products.
       */
      connectScopes: (() => {
        const raw = (
          process.env.LINKEDIN_CONNECT_SCOPES || 'openid profile email w_member_social r_profile_basicinfo'
        )
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .filter((s) => s.toLowerCase() !== 'offline_access');
        return raw.length > 0
          ? raw
          : ['openid', 'profile', 'email', 'w_member_social', 'r_profile_basicinfo'];
      })(),
    },
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-large',
  },
  llm: {
    provider: (process.env.LLM_PROVIDER || 'openai').toLowerCase(),
    smallModel: process.env.LLM_SMALL_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    largeModel: process.env.LLM_LARGE_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },
  langsmith: {
    enabled: process.env.LANGSMITH_TRACING === 'true' || process.env.LANGCHAIN_TRACING_V2 === 'true',
    apiKey: process.env.LANGSMITH_API_KEY || process.env.LANGCHAIN_API_KEY,
    project:
      process.env.LANGSMITH_PROJECT ||
      process.env.LANGCHAIN_PROJECT ||
      'naplinc-content-planning',
    endpoint: process.env.LANGSMITH_ENDPOINT || process.env.LANGCHAIN_ENDPOINT,
  },
  contentPlanning: {
    maxConcurrentRunsPerWorkspace: parseInt(
      process.env.CONTENT_PLAN_MAX_CONCURRENT_RUNS_PER_WORKSPACE || "5",
      10
    ),
    /**
     * Runs left in RUNNING (crash, SSE disconnect without terminal update, etc.) older than this
     * many minutes are marked FAILED inside assertWorkspaceRunCapacity before counting capacity.
     */
    staleRunningRunMinutes: parseInt(
      process.env.CONTENT_PLAN_STALE_RUNNING_MINUTES || "45",
      10
    ),
    maxNotesPerRun: parseInt(process.env.CONTENT_PLAN_MAX_NOTES || "100", 10),
    maxLinksPerRun: parseInt(process.env.CONTENT_PLAN_MAX_LINKS || "50", 10),
    maxAssetsPerRun: parseInt(process.env.CONTENT_PLAN_MAX_ASSETS || "100", 10),
    maxIngestedCharsPerRun: parseInt(
      process.env.CONTENT_PLAN_MAX_INGESTED_CHARS || "800000",
      10
    ),
    maxChunksPerRun: parseInt(process.env.CONTENT_PLAN_MAX_CHUNKS || "2000", 10),
    maxEmbeddingTokensPerRun: parseInt(
      process.env.CONTENT_PLAN_MAX_EMBEDDING_TOKENS || "300000",
      10
    ),
    retrievalTopK: parseInt(process.env.CONTENT_PLAN_RETRIEVAL_TOP_K || "30", 10),
    retrievalTopKDegraded: parseInt(
      process.env.CONTENT_PLAN_RETRIEVAL_TOP_K_DEGRADED || "15",
      10
    ),
    queuePressureDegradedThreshold: parseInt(
      process.env.CONTENT_PLAN_QUEUE_PRESSURE_DEGRADED_THRESHOLD || "40",
      10
    ),
    queuePressureRejectThreshold: parseInt(
      process.env.CONTENT_PLAN_QUEUE_PRESSURE_REJECT_THRESHOLD || "120",
      10
    ),
    embeddingVersion: process.env.CONTENT_PLAN_EMBEDDING_VERSION || "v2",
    reindexBatchSize: parseInt(
      process.env.CONTENT_PLAN_REINDEX_BATCH_SIZE || "200",
      10
    ),
  },
  docling: {
    serviceUrl: (process.env.DOCLING_SERVICE_URL || "http://localhost:8080").replace(/\/$/, ""),
    internalToken: process.env.DOCLING_INTERNAL_TOKEN || "",
    requestTimeoutMs: parseInt(process.env.DOCLING_REQUEST_TIMEOUT_MS || "900000", 10),
    uploadsRoot: process.env.DOCLING_UPLOADS_ROOT || path.join(process.cwd(), "uploads"),
    maxFilesPerSession: parseInt(process.env.CONTENT_REPURPOSE_MAX_FILES || "3", 10),
    maxUrlsPerSession: parseInt(process.env.CONTENT_REPURPOSE_MAX_URLS || "3", 10),
  },
  redis: {
    url: (process.env.REDIS_URL || "").trim(),
  },
  contentRepurpose: {
    /** docling — always Docling. lite — lite only for supported types (no fallback). auto — lite first, Docling fallback for failures or non-lite types. */
    parseMode: ((): "docling" | "lite" | "auto" => {
      const raw = (process.env.CONTENT_REPURPOSE_PARSE_MODE || "auto").trim().toLowerCase();
      if (raw === "docling" || raw === "lite" || raw === "auto") return raw;
      return "auto";
    })(),
    /** When REDIS_URL is set, enqueue analyze jobs to BullMQ (set false to force in-process). */
    queueEnabled: process.env.CONTENT_REPURPOSE_QUEUE_ENABLED !== "false",
    workerConcurrency: parseInt(process.env.CONTENT_REPURPOSE_WORKER_CONCURRENCY || "2", 10),
    staleAnalyzingMinutes: parseInt(
      process.env.CONTENT_REPURPOSE_STALE_ANALYZING_MINUTES || "90",
      10
    ),
    fileAnalystRecursionLimit: parseInt(
      process.env.CONTENT_REPURPOSE_FILE_ANALYST_RECURSION_LIMIT || "56",
      10
    ),
    fileAnalystToolRunLimit: parseInt(
      process.env.CONTENT_REPURPOSE_FILE_ANALYST_TOOL_RUN_LIMIT || "32",
      10
    ),
    chatRecursionLimit: parseInt(process.env.CONTENT_REPURPOSE_CHAT_RECURSION_LIMIT || "28", 10),
    chatToolRunLimit: parseInt(process.env.CONTENT_REPURPOSE_CHAT_TOOL_RUN_LIMIT || "20", 10),
  },
};
