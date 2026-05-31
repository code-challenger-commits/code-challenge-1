import Redis, { RedisOptions } from 'ioredis';
import { childLogger } from '../logger';
import { cacheErrorsTotal } from '../observability';
import { CircuitBreaker, CircuitState } from './circuit-breaker';

const logger = childLogger('RedisClient');

let redisClient: Redis | null = null;
let isConnected = false;
let circuitBreaker: CircuitBreaker | null = null;

export function createRedisClient(redisUrl?: string): Redis {
  const url = redisUrl || process.env.REDIS_URL || 'redis://localhost:6379';

  const options: RedisOptions = {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      logger.warn({ attempt: times, delay }, 'Redis connection retry');
      return delay;
    },
    reconnectOnError(err) {
      logger.error({ error: err }, 'Redis connection error');
      return true;
    },
  };

  const client = new Redis(url, options);

  // Initialize circuit breaker
  circuitBreaker = new CircuitBreaker('redis', {
    failureThreshold: 5,
    successThreshold: 2,
    timeout: 60000, // 60 seconds
    monitoringPeriod: 120000, // 2 minutes
  });

  client.on('connect', () => {
    isConnected = true;
    logger.info('Redis client connected');
  });

  client.on('ready', () => {
    logger.info('Redis client ready');
  });

  client.on('error', (err) => {
    isConnected = false;
    cacheErrorsTotal.inc({ operation: 'connection' });
    logger.error({ error: err }, 'Redis client error');
  });

  client.on('close', () => {
    isConnected = false;
    logger.warn('Redis client connection closed');
  });

  return client;
}

export async function initializeRedis(redisUrl?: string): Promise<Redis> {
  if (redisClient) {
    return redisClient;
  }

  redisClient = createRedisClient(redisUrl);

  try {
    await redisClient.ping();
    logger.info('Redis initialized successfully');
  } catch (error) {
    logger.error({ error }, 'Failed to initialize Redis - operating without cache');
  }

  return redisClient;
}

export function getRedisClient(): Redis | null {
  return redisClient;
}

export function isRedisConnected(): boolean {
  return isConnected && redisClient !== null;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    isConnected = false;
    logger.info('Redis client closed');
  }
}

export function getCircuitBreaker(): CircuitBreaker | null {
  return circuitBreaker;
}

export function isCircuitOpen(): boolean {
  return circuitBreaker?.getState() === CircuitState.OPEN;
}

export function resetRedisForTests(): void {
  redisClient = null;
  isConnected = false;
  circuitBreaker = null;
}
