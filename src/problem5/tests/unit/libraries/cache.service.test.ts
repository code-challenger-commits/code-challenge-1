import { CacheService } from '../../../src/libraries/cache/cache.service';
import {
  getRedisClient,
  isRedisConnected,
  getCircuitBreaker,
} from '../../../src/libraries/cache/redis.client';
import { cacheErrorsTotal } from '../../../src/libraries/observability';

// Mock Redis client
jest.mock('../../../src/libraries/cache/redis.client');
jest.mock('../../../src/libraries/observability', () => ({
  cacheErrorsTotal: {
    inc: jest.fn(),
  },
}));

const mockRedisClient = {
  get: jest.fn(),
  set: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  scan: jest.fn(),
  flushdb: jest.fn(),
};

describe('CacheService', () => {
  let cacheService: CacheService;

  beforeEach(() => {
    jest.clearAllMocks();
    (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
    (isRedisConnected as jest.Mock).mockReturnValue(true);
    (getCircuitBreaker as jest.Mock).mockReturnValue(null);
    cacheService = new CacheService();
  });

  describe('get', () => {
    it('should return parsed value when key exists', async () => {
      const testData = { id: '123', name: 'Test' };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));

      const result = await cacheService.get<typeof testData>('test:key');

      expect(result).toEqual(testData);
      expect(mockRedisClient.get).toHaveBeenCalledWith('test:key');
    });

    it('should return null when key does not exist', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await cacheService.get('test:key');

      expect(result).toBeNull();
    });

    it('should return null on error', async () => {
      mockRedisClient.get.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.get('test:key');

      expect(result).toBeNull();
      expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'get' });
    });
  });

  describe('set', () => {
    it('should set value without TTL', async () => {
      const testData = { id: '123', name: 'Test' };
      mockRedisClient.set.mockResolvedValue('OK');

      const result = await cacheService.set('test:key', testData);

      expect(result).toBe(true);
      expect(mockRedisClient.set).toHaveBeenCalledWith('test:key', JSON.stringify(testData));
    });

    it('should set value with TTL', async () => {
      const testData = { id: '123', name: 'Test' };
      mockRedisClient.setex.mockResolvedValue('OK');

      const result = await cacheService.set('test:key', testData, { ttl: 300 });

      expect(result).toBe(true);
      expect(mockRedisClient.setex).toHaveBeenCalledWith('test:key', 300, JSON.stringify(testData));
    });

    it('should return false on error', async () => {
      mockRedisClient.set.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.set('test:key', { data: 'test' });

      expect(result).toBe(false);
      expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'set' });
    });
  });

  describe('delete', () => {
    it('should delete key successfully', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.delete('test:key');

      expect(result).toBe(true);
      expect(mockRedisClient.del).toHaveBeenCalledWith('test:key');
    });

    it('should return false on error', async () => {
      mockRedisClient.del.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.delete('test:key');

      expect(result).toBe(false);
    });
  });

  describe('deletePattern', () => {
    it('should delete multiple keys by pattern using SCAN', async () => {
      mockRedisClient.scan
        .mockResolvedValueOnce(['10', ['key1', 'key2', 'key3']])
        .mockResolvedValueOnce(['0', ['key4', 'key5']]);
      mockRedisClient.del.mockResolvedValue(5);

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(5);
      expect(mockRedisClient.scan).toHaveBeenCalledWith('0', 'MATCH', 'test:*', 'COUNT', 100);
      expect(mockRedisClient.del).toHaveBeenCalledWith('key1', 'key2', 'key3', 'key4', 'key5');
    });

    it('should handle batching when many keys are found', async () => {
      const keys = Array.from({ length: 150 }, (_, i) => `key${i}`);
      mockRedisClient.scan
        .mockResolvedValueOnce(['10', keys.slice(0, 100)])
        .mockResolvedValueOnce(['0', keys.slice(100)]);
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(150);
      expect(mockRedisClient.del).toHaveBeenCalledTimes(2);
      // First batch of 100, second batch of 50
      expect(mockRedisClient.del).toHaveBeenNthCalledWith(1, ...keys.slice(0, 100));
      expect(mockRedisClient.del).toHaveBeenNthCalledWith(2, ...keys.slice(100));
    });

    it('should return 0 when no keys match', async () => {
      mockRedisClient.scan.mockResolvedValue(['0', []]);

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(0);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });

    it('should return 0 on error', async () => {
      mockRedisClient.scan.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(0);
    });
  });

  describe('hashKey', () => {
    it('should generate consistent hash for same object', () => {
      const obj = { b: 2, a: 1, c: 3 };

      const hash1 = cacheService.hashKey(obj);
      const hash2 = cacheService.hashKey(obj);

      expect(hash1).toBe(hash2);
    });

    it('should generate different hashes for different objects', () => {
      const obj1 = { a: 1, b: 2 };
      const obj2 = { a: 1, b: 3 };

      const hash1 = cacheService.hashKey(obj1);
      const hash2 = cacheService.hashKey(obj2);

      expect(hash1).not.toBe(hash2);
    });

    it('should sort keys before hashing', () => {
      const obj1 = { z: 1, a: 2 };
      const obj2 = { a: 2, z: 1 };

      const hash1 = cacheService.hashKey(obj1);
      const hash2 = cacheService.hashKey(obj2);

      expect(hash1).toBe(hash2);
    });
  });

  describe('with circuit breaker', () => {
    const mockCircuitBreaker = {
      execute: jest.fn(),
    };

    beforeEach(() => {
      jest.clearAllMocks();
      (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
      (isRedisConnected as jest.Mock).mockReturnValue(true);
      (getCircuitBreaker as jest.Mock).mockReturnValue(mockCircuitBreaker);
      cacheService = new CacheService();
    });

    describe('get with circuit breaker', () => {
      it('should get value through circuit breaker', async () => {
        const testData = { id: '123', name: 'Test' };
        mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.get<typeof testData>('test:key');

        expect(result).toEqual(testData);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should handle circuit breaker returning null', async () => {
        mockCircuitBreaker.execute.mockResolvedValue(null);

        const result = await cacheService.get('test:key');

        expect(result).toBeNull();
      });

      it('should call onFailure when circuit breaker fails', async () => {
        mockCircuitBreaker.execute.mockImplementation(async (fn, options) => {
          try {
            await fn();
          } catch {
            options?.onFailure?.();
            return null;
          }
        });
        mockRedisClient.get.mockRejectedValue(new Error('Redis error'));

        const result = await cacheService.get('test:key');

        expect(result).toBeNull();
        expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'get' });
      });
    });

    describe('set with circuit breaker', () => {
      it('should set value without TTL through circuit breaker', async () => {
        const testData = { id: '123', name: 'Test' };
        mockRedisClient.set.mockResolvedValue('OK');
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.set('test:key', testData);

        expect(result).toBe(true);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should set value with TTL through circuit breaker', async () => {
        const testData = { id: '123', name: 'Test' };
        mockRedisClient.setex.mockResolvedValue('OK');
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.set('test:key', testData, { ttl: 300 });

        expect(result).toBe(true);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should return false when circuit breaker returns null', async () => {
        mockCircuitBreaker.execute.mockResolvedValue(null);

        const result = await cacheService.set('test:key', { data: 'test' });

        expect(result).toBe(false);
      });

      it('should call onFailure when circuit breaker fails', async () => {
        mockCircuitBreaker.execute.mockImplementation(async (fn, options) => {
          try {
            await fn();
          } catch {
            options?.onFailure?.();
            return null;
          }
        });
        mockRedisClient.set.mockRejectedValue(new Error('Redis error'));

        const result = await cacheService.set('test:key', { data: 'test' });

        expect(result).toBe(false);
        expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'set' });
      });
    });

    describe('delete with circuit breaker', () => {
      it('should delete key through circuit breaker', async () => {
        mockRedisClient.del.mockResolvedValue(1);
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.delete('test:key');

        expect(result).toBe(true);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should return false when circuit breaker returns null', async () => {
        mockCircuitBreaker.execute.mockResolvedValue(null);

        const result = await cacheService.delete('test:key');

        expect(result).toBe(false);
      });

      it('should call onFailure when circuit breaker fails', async () => {
        mockCircuitBreaker.execute.mockImplementation(async (fn, options) => {
          try {
            await fn();
          } catch {
            options?.onFailure?.();
            return null;
          }
        });
        mockRedisClient.del.mockRejectedValue(new Error('Redis error'));

        const result = await cacheService.delete('test:key');

        expect(result).toBe(false);
        expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'delete' });
      });
    });

    describe('deletePattern with circuit breaker', () => {
      it('should delete pattern through circuit breaker', async () => {
        mockRedisClient.scan.mockResolvedValueOnce(['0', ['key1', 'key2']]);
        mockRedisClient.del.mockResolvedValue(2);
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.deletePattern('test:*');

        expect(result).toBe(2);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should handle batching with circuit breaker', async () => {
        const keys = Array.from({ length: 150 }, (_, i) => `key${i}`);
        mockRedisClient.scan
          .mockResolvedValueOnce(['10', keys.slice(0, 100)])
          .mockResolvedValueOnce(['0', keys.slice(100)]);
        mockRedisClient.del.mockResolvedValue(1);
        mockCircuitBreaker.execute.mockImplementation(async (fn) => fn());

        const result = await cacheService.deletePattern('test:*');

        expect(result).toBe(150);
        expect(mockCircuitBreaker.execute).toHaveBeenCalled();
      });

      it('should return 0 when circuit breaker returns null', async () => {
        mockCircuitBreaker.execute.mockResolvedValue(null);

        const result = await cacheService.deletePattern('test:*');

        expect(result).toBe(0);
      });

      it('should call onFailure when circuit breaker fails', async () => {
        mockCircuitBreaker.execute.mockImplementation(async (fn, options) => {
          try {
            await fn();
          } catch {
            options?.onFailure?.();
            return null;
          }
        });
        mockRedisClient.scan.mockRejectedValue(new Error('Redis error'));

        const result = await cacheService.deletePattern('test:*');

        expect(result).toBe(0);
        expect(cacheErrorsTotal.inc).toHaveBeenCalledWith({ operation: 'delete_pattern' });
      });
    });
  });

  describe('when redis is not available', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      (getCircuitBreaker as jest.Mock).mockReturnValue(null);
    });

    it('should return null on get when redis client is null', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(null);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.get('test:key');

      expect(result).toBeNull();
    });

    it('should return null on get when redis is not connected', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.get('test:key');

      expect(result).toBeNull();
    });

    it('should return false on set when redis client is null', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(null);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.set('test:key', { data: 'test' });

      expect(result).toBe(false);
    });

    it('should return false on set when redis is not connected', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.set('test:key', { data: 'test' });

      expect(result).toBe(false);
    });

    it('should return false on delete when redis client is null', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(null);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.delete('test:key');

      expect(result).toBe(false);
    });

    it('should return false on delete when redis is not connected', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.delete('test:key');

      expect(result).toBe(false);
    });

    it('should return 0 on deletePattern when redis client is null', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(null);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(0);
    });

    it('should return 0 on deletePattern when redis is not connected', async () => {
      (getRedisClient as jest.Mock).mockReturnValue(mockRedisClient);
      (isRedisConnected as jest.Mock).mockReturnValue(false);
      cacheService = new CacheService();

      const result = await cacheService.deletePattern('test:*');

      expect(result).toBe(0);
    });
  });
});
