import prisma from "../../shared/database/prisma";

type EnqueueRunParams = {
  runId: string;
  workspaceId: string;
  planId: string;
  userId: string;
};

/**
 * Registers a content-plan run without an external job queue.
 * Returns the run id (stored on the run row as queueJobId).
 * Use streaming run endpoints for in-process execution.
 */
export async function enqueueContentPlanRun(params: EnqueueRunParams): Promise<string> {
  return params.runId;
}

/** Load signal from run rows in Postgres (no Redis). */
export async function getContentPlanQueuePressure(): Promise<{
  waiting: number;
  active: number;
  delayed: number;
  pressureScore: number;
}> {
  const runs = (prisma as { contentPlanRun?: { count: (args: object) => Promise<number> } })
    .contentPlanRun;
  if (!runs?.count) {
    return { waiting: 0, active: 0, delayed: 0, pressureScore: 0 };
  }

  const [waiting, active] = await Promise.all([
    runs.count({ where: { status: "PENDING" } }),
    runs.count({ where: { status: "RUNNING" } }),
  ]);
  const pressureScore = waiting + active * 2;
  return { waiting, active, delayed: 0, pressureScore };
}
