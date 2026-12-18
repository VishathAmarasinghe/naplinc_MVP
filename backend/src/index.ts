import app from './app';
import { config } from './shared/config';
import { syncSchemaOnBoot } from './shared/database/syncSchemaOnBoot';
import { initializeLangSmith } from './shared/observability/langsmith';
import { contentRepurposeService } from './modules/contentRepurpose/contentRepurpose.service';
import { startEmbeddedRepurposeAnalyzeWorker } from './modules/contentRepurpose/contentRepurpose.workerHost';

syncSchemaOnBoot();
initializeLangSmith();
startEmbeddedRepurposeAnalyzeWorker();

void contentRepurposeService.recoverStaleAnalyzingSessions().catch((err) => {
  console.warn(
    "[contentRepurpose] stale session recovery skipped (run `npx prisma generate` if Prisma engine is missing):",
    err instanceof Error ? err.message : err
  );
});

const startServer = () => {
  app.listen(config.port, () => {
    console.log(`
      🚀 Server ready at: http://localhost:${config.port}
      🏥 Health check: http://localhost:${config.port}/health
      📡 Environment: ${config.nodeEnv}
    `);
  });
};

startServer();
