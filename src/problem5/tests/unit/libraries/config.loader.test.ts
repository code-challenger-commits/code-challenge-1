import { loadConfig, resetConfigCache } from '../../../src/libraries/config';

describe('loadConfig', () => {
  const validEnv = {
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://localhost:5432/test',
    LOG_LEVEL: 'error',
  };

  beforeEach(() => {
    resetConfigCache();
  });

  it('when config is valid should parse and return config', () => {
    const config = loadConfig(validEnv);

    expect(config.NODE_ENV).toBe('test');
    expect(config.DATABASE_URL).toBe('postgresql://localhost:5432/test');
    expect(config.LOG_LEVEL).toBe('error');
    expect(config.PORT).toBe(3000);
    expect(config.CACHE_TTL_PRODUCT_BY_ID).toBe(300);
    expect(config.CACHE_TTL_PRODUCT_LIST).toBe(60);
  });

  it('when cache TTL env vars are set should parse them', () => {
    const config = loadConfig({
      ...validEnv,
      CACHE_TTL_PRODUCT_BY_ID: '600',
      CACHE_TTL_PRODUCT_LIST: '120',
    });

    expect(config.CACHE_TTL_PRODUCT_BY_ID).toBe(600);
    expect(config.CACHE_TTL_PRODUCT_LIST).toBe(120);
  });

  it('when called twice should return cached config', () => {
    const first = loadConfig(validEnv);
    const second = loadConfig({ ...validEnv, PORT: '9999' });

    expect(second).toBe(first);
    expect(second.PORT).toBe(3000);
  });

  it('when config is invalid should throw with descriptive message', () => {
    expect(() => loadConfig({ NODE_ENV: 'test' })).toThrow('Invalid configuration');
  });
});
