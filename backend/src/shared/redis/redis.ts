import Redis from "ioredis";
import { config } from "../config";

let publisher: Redis | null = null;
let subscriberFactory: (() => Redis) | null = null;

export function isRedisConfigured(): boolean {
  return Boolean(config.redis.url?.trim());
}

export function getRedisPublisher(): Redis | null {
  if (!isRedisConfigured()) return null;
  if (!publisher) {
    publisher = new Redis(config.redis.url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
  }
  return publisher;
}

/** Each SSE connection needs its own subscriber connection. */
export function createRedisSubscriber(): Redis | null {
  if (!isRedisConfigured()) return null;
  return new Redis(config.redis.url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
}

export async function closeRedisConnections(): Promise<void> {
  if (publisher) {
    await publisher.quit();
    publisher = null;
  }
}
