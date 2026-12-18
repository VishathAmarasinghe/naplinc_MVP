/**
 * Load backend/.env before Prisma / OpenAI config. Import this file first in every integration spec.
 */
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(__dirname, "../../../../.env") });
