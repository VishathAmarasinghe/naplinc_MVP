import { ContentRepurposeSessionStatus } from "@prisma/client";
import prisma from "../../shared/database/prisma";
import { config } from "../../shared/config";
import {
  isRepurposeAnalyzeActive,
  isRepurposeAnalyzeQueueEnabled,
} from "./contentRepurpose.queue";

/**
 * Marks long-stuck ANALYZING sessions as FAILED when no worker job is active.
 * Safe to run on API boot and repurpose worker startup.
 */
export async function recoverStaleRepurposeAnalyzingSessions(): Promise<number> {
  const minutes = config.contentRepurpose.staleAnalyzingMinutes;
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;

  const cutoff = new Date(Date.now() - minutes * 60 * 1000);
  const stale = await prisma.contentRepurposeSession.findMany({
    where: {
      status: ContentRepurposeSessionStatus.ANALYZING,
      updatedAt: { lt: cutoff },
    },
    select: { id: true },
    take: 50,
  });

  let recovered = 0;
  for (const row of stale) {
    if (isRepurposeAnalyzeQueueEnabled() && (await isRepurposeAnalyzeActive(row.id))) {
      continue;
    }
    await prisma.contentRepurposeSession.update({
      where: { id: row.id },
      data: {
        status: ContentRepurposeSessionStatus.FAILED,
        analysisError:
          "Analysis timed out. Start analysis again or open this session from your workspace.",
        analysisStep: null,
      },
    });
    recovered += 1;
  }

  if (recovered > 0) {
    console.info(`[contentRepurpose] recovered ${recovered} stale ANALYZING session(s)`);
  }
  return recovered;
}
