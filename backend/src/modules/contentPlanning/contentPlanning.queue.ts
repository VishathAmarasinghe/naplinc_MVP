import { createQueue } from "../../shared/queue";

const CONTENT_PLAN_RUN_QUEUE_NAME = "content-plan-runs";
const CONTENT_PLAN_RUN_JOB_NAME = "execute-content-plan-run";

const queue = createQueue(CONTENT_PLAN_RUN_QUEUE_NAME);

type EnqueueRunParams = {
  runId: string;
  workspaceId: string;
  planId: string;
  userId: string;
};

export async function enqueueContentPlanRun(params: EnqueueRunParams): Promise<string> {
  const job = await queue.add(
    CONTENT_PLAN_RUN_JOB_NAME,
    {
      runId: params.runId,
      workspaceId: params.workspaceId,
      planId: params.planId,
      userId: params.userId,
    },
    {
      jobId: params.runId,
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: 200,
      removeOnFail: 500,
    }
  );
  return job.id ?? params.runId;
}

export async function getContentPlanQueuePressure(): Promise<{
  waiting: number;
  active: number;
  delayed: number;
  pressureScore: number;
}> {
  const [waiting, active, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getActiveCount(),
    queue.getDelayedCount(),
  ]);
  const pressureScore = waiting + active * 2 + delayed;
  return { waiting, active, delayed, pressureScore };
}
