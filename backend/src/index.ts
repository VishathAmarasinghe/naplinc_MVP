import app from './app';
import { config } from './shared/config';
import { syncSchemaOnBoot } from './shared/database/syncSchemaOnBoot';

syncSchemaOnBoot();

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
