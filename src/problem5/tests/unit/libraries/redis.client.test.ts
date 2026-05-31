import Redis from 'ioredis';
import {
  closeRedis,
  createRedisClient,
  getRedisClient,
  initializeRedis,
  isRedisConnected,
  resetRedisForTests,
} from '../../../src/libraries/cache/redis.client';

jest.mock('ioredis');

const MockRedis = Redis as unknown as jest.Mock;

function createMockRedisInstance(): {
  on: jest.Mock;
  ping: jest.Mock;
  quit: jest.Mock;
  emit: (event: string, ...args: unknown[]) => void;
} {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  return {
    on: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
    }),
    ping: jest.fn().mockResolvedValue('PONG'),
    quit: jest.fn().mockResolvedValue('OK'),
    emit: (event: string, ...args: unknown[]): void => {
      handlers.get(event)?.(...args);
    },
  };
}

describe('redis.client', () => {
  beforeEach(() => {
    resetRedisForTests();
    jest.clearAllMocks();
  });

  it('createRedisClient should configure event handlers', () => {
    const instance = createMockRedisInstance();
    MockRedis.mockImplementation(() => instance);

    const client = createRedisClient('redis://localhost:6379');

    expect(client).toBe(instance);
    expect(instance.on).toHaveBeenCalledWith('connect', expect.any(Function));
    expect(instance.on).toHaveBeenCalledWith('ready', expect.any(Function));
    expect(instance.on).toHaveBeenCalledWith('error', expect.any(Function));
    expect(instance.on).toHaveBeenCalledWith('close', expect.any(Function));

    instance.emit('connect');
    instance.emit('ready');
    instance.emit('error', new Error('connection failed'));
    instance.emit('close');

    expect(isRedisConnected()).toBe(false);
  });

  it('initializeRedis should reuse existing client', async () => {
    const instance = createMockRedisInstance();
    MockRedis.mockImplementation(() => instance);

    const first = await initializeRedis('redis://localhost:6379');
    const second = await initializeRedis('redis://localhost:6379');

    expect(first).toBe(second);
    expect(MockRedis).toHaveBeenCalledTimes(1);
  });

  it('initializeRedis should continue when ping fails', async () => {
    const instance = createMockRedisInstance();
    instance.ping.mockRejectedValue(new Error('ping failed'));
    MockRedis.mockImplementation(() => instance);

    const client = await initializeRedis('redis://localhost:6379');

    expect(client).toBe(instance);
    expect(getRedisClient()).toBe(instance);
  });

  it('closeRedis should quit and reset client state', async () => {
    const instance = createMockRedisInstance();
    MockRedis.mockImplementation(() => instance);
    await initializeRedis('redis://localhost:6379');
    instance.emit('connect');

    await closeRedis();

    expect(instance.quit).toHaveBeenCalled();
    expect(getRedisClient()).toBeNull();
    expect(isRedisConnected()).toBe(false);
  });
});
