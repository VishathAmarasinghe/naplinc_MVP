import { Queue, Worker, type Job } from "bullmq";
import { config } from "../../shared/config";
import { getRedisPublisher, isRedisConfigured } from "../../shared/redis/redis";

export const CONTENT_REPURPOSE_ANALYZE_QUEUE = "content-repurpose-analyze";

export type RepurposeAnalyzeJobData = {
  sessionId: string;
  workspaceId: string;
  sourceType: "documents" | "web" | "notes";
};

const inProcessActive = new Set<string>();

let analyzeQueue: Queue<RepurposeAnalyzeJobData> | null = null;

function queueConnection() {
  return { url: config.redis.url };
}

export function isRepurposeAnalyzeQueueEnabled(): boolean {
  return config.contentRepurpose.queueEnabled && isRedisConfigured();
}

function getAnalyzeQueue(): Queue<RepurposeAnalyzeJobData> {
  if (!analyzeQueue) {
    analyzeQueue = new Queue<RepurposeAnalyzeJobData>(CONTENT_REPURPOSE_ANALYZE_QUEUE, {
      connection: queueConnection(),
      defaultJobOptions: {
        removeOnComplete: { age: 86400, count: 500 },
        removeOnFail: { age: 172800, count: 200 },
        attempts: 2,
        backoff: { type: "exponential", delay: 5000 },
      },
    });
  }
  return analyzeQueue;
}

export function markInProcessAnalyzeActive(sessionId: string): void {
  inProcessActive.add(sessionId);
}

export function clearInProcessAnalyzeActive(sessionId: string): void {
  inProcessActive.delete(sessionId);
}

export async function isRepurposeAnalyzeActive(sessionId: string): Promise<boolean> {
  if (isRepurposeAnalyzeQueueEnabled()) {
    const queue = getAnalyzeQueue();
    const job = await queue.getJob(sessionId);
    if (!job) return false;
    const state = await job.getState();
    return state === "active" || state === "waiting" || state === "delayed";
  }
  return inProcessActive.has(sessionId);
}

export async function enqueueRepurposeAnalyzeJob(
  data: RepurposeAnalyzeJobData
): Promise<{ accepted: boolean; alreadyRunning: boolean; queued: boolean }> {
  if (!isRepurposeAnalyzeQueueEnabled()) {
    return { accepted: false, alreadyRunning: false, queued: false };
  }

  const queue = getAnalyzeQueue();
  const existing = await queue.getJob(data.sessionId);
  if (existing) {
    const state = await existing.getState();
    if (state === "active" || state === "waiting" || state === "delayed") {
      return { accepted: true, alreadyRunning: true, queued: true };
    }
    await existing.remove();
  }

  await queue.add("analyze", data, {
    jobId: data.sessionId,
  });

  return { accepted: true, alreadyRunning: false, queued: true };
}

export async function getRepurposeAnalyzeQueuePressure(): Promise<{
  waiting: number;
  active: number;
  delayed: number;
}> {
  if (!isRepurposeAnalyzeQueueEnabled()) {
    return { waiting: 0, active: 0, delayed: 0 };
  }
  const queue = getAnalyzeQueue();
  const [waiting, active, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getActiveCount(),
    queue.getDelayedCount(),
  ]);
  return { waiting, active, delayed };
}

export function createRepurposeAnalyzeWorker(
  processor: (job: Job<RepurposeAnalyzeJobData>) => Promise<void>
): Worker<RepurposeAnalyzeJobData> {
  return new Worker<RepurposeAnalyzeJobData>(CONTENT_REPURPOSE_ANALYZE_QUEUE, processor, {
    connection: queueConnection(),
    concurrency: config.contentRepurpose.workerConcurrency,
  });
}

export function analyzeProgressChannel(sessionId: string): string {
  return `content-repurpose:progress:${sessionId}`;
}

export async function publishAnalyzeProgress(
  sessionId: string,
  payload: object
): Promise<void> {
  const redis = getRedisPublisher();
  if (!redis) return;
  await redis.publish(analyzeProgressChannel(sessionId), JSON.stringify(payload));
}
