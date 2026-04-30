import app from './app';
import { config } from './shared/config';
import { syncSchemaOnBoot } from './shared/database/syncSchemaOnBoot';
import { initializeLangSmith } from './shared/observability/langsmith';

syncSchemaOnBoot();
initializeLangSmith();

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
