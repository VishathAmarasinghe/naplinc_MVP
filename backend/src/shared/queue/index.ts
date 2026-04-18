import { Queue, Worker, ConnectionOptions } from 'bullmq';
import { config } from '../config';

const connection: ConnectionOptions = {
  host: config.redis.host,
  port: config.redis.port,
};

export const createQueue = (name: string) => {
  return new Queue(name, { connection });
};

export const createWorker = (name: string, processor: any) => {
  return new Worker(name, processor, { connection });
};
