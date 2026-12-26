import app from './app';
import { config } from './shared/config';
import { syncSchemaOnBoot } from './shared/database/syncSchemaOnBoot';
import { initializeLangSmith } from './shared/observability/langsmith';
import { startApprovalReminders } from './modules/approval/approvalReminders';
import { contentRepurposeService } from './modules/contentRepurpose/contentRepurpose.service';
import { startEmbeddedRepurposeAnalyzeWorker } from './modules/contentRepurpose/contentRepurpose.workerHost';
import { encryptStoredTokens } from './modules/connectedAccounts/encryptStoredTokens';
import prisma from './shared/database/prisma';
import { assertProductionSecrets } from './shared/security/secrets';

assertProductionSecrets(process.env);

syncSchemaOnBoot();
initializeLangSmith();
startEmbeddedRepurposeAnalyzeWorker();
startApprovalReminders();

void encryptStoredTokens(prisma, config.auth.tokenEncryptionKey)
  .then((count) => {
    if (count > 0) console.log(`[connectedAccounts] Encrypted the stored tokens of ${count} connection(s).`);
  })
  .catch((err) => {
    console.error(
      '[connectedAccounts] Stored tokens could not be encrypted:',
      err instanceof Error ? err.message : err
    );
  });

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
