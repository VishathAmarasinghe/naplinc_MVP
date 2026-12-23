import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import contentStrategistRoutes from "./modules/agents/contentStrategist/contentStrategist.routes";
import agentCatalogRoutes from "./modules/agents/shared/catalog.routes";
import bodyComposerRoutes from "./modules/agents/bodyComposer/bodyComposer.routes";
import { legacyGridRetiredRouter } from "./middleware/legacyGridRetired";
import agentsV2Routes from "./modules/agentsV2/routes/agentsV2.routes";
import healthRoutes from "./modules/health/health.routes";
import projectsRoutes from "./modules/projects/projects.routes";

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(",").map((o) => o.trim()),
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json({ limit: "2mb" }));

app.use("/health", healthRoutes);
app.use("/api/content-strategist", contentStrategistRoutes);
app.use("/api/agent-catalog", agentCatalogRoutes);
app.use("/api/body-composer", bodyComposerRoutes);
app.use("/api/layout-compiler", legacyGridRetiredRouter);
app.use("/api/agents-v2", agentsV2Routes);
app.use("/api/projects", projectsRoutes);

app.use(errorHandler);

export default app;
