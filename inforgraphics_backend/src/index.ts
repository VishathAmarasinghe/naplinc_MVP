import app from "./app";
import { env } from "./config/env";

app.listen(env.PORT, () => {
  console.log(`
  Infographics API ready
  URL: http://localhost:${env.PORT}
  Health: http://localhost:${env.PORT}/health
  Environment: ${env.NODE_ENV}
  LLM: ${env.OPENAI_API_KEY ? "enabled" : "fallback mode (no OPENAI_API_KEY)"}
  `);
});
