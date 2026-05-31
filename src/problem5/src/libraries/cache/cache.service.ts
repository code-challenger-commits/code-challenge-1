import { createHash } from 'crypto';
import { getRedisClient, isRedisConnected, getCircuitBreaker } from './redis.client';
import { childLogger } from '../logger';
import { cacheErrorsTotal } from '../observability';

const logger = childLogger('CacheService');

function recordCacheError(operation: string): void {
  cacheErrorsTotal.inc({ operation });
}

export interface CacheOptions {
  ttl?: number; // Time-to-live in seconds
}

export class CacheService {
  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    const redis = getRedisClient();
    const circuitBreaker = getCircuitBreaker();

    if (!redis || !isRedisConnected()) {
      return null;
    }

    if (circuitBreaker) {
      return circuitBreaker.execute(
        async () => {
          const value = await redis.get(key);
          if (!value) return null;
          return JSON.parse(value) as T;
        },
        { onFailure: () => recordCacheError('get') },
      );
    }

    // Fallback without circuit breaker
    try {
      const value = await redis.get(key);
      if (!value) {
        return null;
      }
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error({ error, key }, 'Cache get error');
      recordCacheError('get');
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set<T>(key: string, value: T, options?: CacheOptions): Promise<boolean> {
    const redis = getRedisClient();
    const circuitBreaker = getCircuitBreaker();

    if (!redis || !isRedisConnected()) {
      return false;
    }

    if (circuitBreaker) {
      const result = await circuitBreaker.execute(
        async () => {
          const serialized = JSON.stringify(value);
          if (options?.ttl) {
            await redis.setex(key, options.ttl, serialized);
          } else {
            await redis.set(key, serialized);
          }
          return true;
        },
        { onFailure: () => recordCacheError('set') },
      );
      return result ?? false;
    }

    // Fallback without circuit breaker
    try {
      const serialized = JSON.stringify(value);
      if (options?.ttl) {
        await redis.setex(key, options.ttl, serialized);
      } else {
        await redis.set(key, serialized);
      }
      return true;
    } catch (error) {
      logger.error({ error, key }, 'Cache set error');
      recordCacheError('set');
      return false;
    }
  }

  /**
   * Delete key from cache
   */
  async delete(key: string): Promise<boolean> {
    const redis = getRedisClient();
    const circuitBreaker = getCircuitBreaker();

    if (!redis || !isRedisConnected()) {
      return false;
    }

    if (circuitBreaker) {
      const result = await circuitBreaker.execute(
        async () => {
          await redis.del(key);
          return true;
        },
        { onFailure: () => recordCacheError('delete') },
      );
      return result ?? false;
    }

    // Fallback without circuit breaker
    try {
      await redis.del(key);
      return true;
    } catch {
      logger.error({ key }, 'Cache delete error');
      recordCacheError('delete');
      return false;
    }
  }

  /**
   * Delete multiple keys by pattern using SCAN (non-blocking)
   */
  async deletePattern(pattern: string): Promise<number> {
    const redis = getRedisClient();
    const circuitBreaker = getCircuitBreaker();

    if (!redis || !isRedisConnected()) {
      return 0;
    }

    if (circuitBreaker) {
      const result = await circuitBreaker.execute(
        async () => {
          let cursor = '0';
          let totalDeleted = 0;
          const keysToDelete: string[] = [];

          // Use SCAN instead of KEYS for non-blocking iteration
          do {
            const [nextCursor, keys] = await redis.scan(
              cursor,
              'MATCH',
              pattern,
              'COUNT',
              100, // Scan in batches of 100
            );
            cursor = nextCursor;
            keysToDelete.push(...keys);

            // Delete in batches to avoid too many keys in single command
            if (keysToDelete.length >= 100) {
              await redis.del(...keysToDelete);
              totalDeleted += keysToDelete.length;
              keysToDelete.length = 0;
            }
          } while (cursor !== '0');

          // Delete remaining keys
          if (keysToDelete.length > 0) {
            await redis.del(...keysToDelete);
            totalDeleted += keysToDelete.length;
          }

          return totalDeleted;
        },
        { onFailure: () => recordCacheError('delete_pattern') },
      );
      return result ?? 0;
    }

    // Fallback without circuit breaker
    try {
      let cursor = '0';
      let totalDeleted = 0;
      const keysToDelete: string[] = [];

      // Use SCAN instead of KEYS for non-blocking iteration
      do {
        const [nextCursor, keys] = await redis.scan(
          cursor,
          'MATCH',
          pattern,
          'COUNT',
          100, // Scan in batches of 100
        );
        cursor = nextCursor;
        keysToDelete.push(...keys);

        // Delete in batches to avoid too many keys in single command
        if (keysToDelete.length >= 100) {
          await redis.del(...keysToDelete);
          totalDeleted += keysToDelete.length;
          keysToDelete.length = 0;
        }
      } while (cursor !== '0');

      // Delete remaining keys
      if (keysToDelete.length > 0) {
        await redis.del(...keysToDelete);
        totalDeleted += keysToDelete.length;
      }

      return totalDeleted;
    } catch (error) {
      logger.error({ error, pattern }, 'Cache delete pattern error');
      recordCacheError('delete_pattern');
      return 0;
    }
  }

  /**
   * Clear all cache (use with caution)
   */
  async clear(): Promise<boolean> {
    const redis = getRedisClient();
    if (!redis || !isRedisConnected()) {
      return false;
    }

    try {
      await redis.flushdb();
      return true;
    } catch (error) {
      logger.error({ error }, 'Cache clear error');
      recordCacheError('clear');
      return false;
    }
  }

  /**
   * Generate cache key hash from object
   */
  hashKey(obj: Record<string, unknown>): string {
    const sorted = Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

    const str = JSON.stringify(sorted);
    return createHash('sha256').update(str).digest('hex').substring(0, 16);
  }
}
