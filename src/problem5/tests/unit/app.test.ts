import { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app';
import { loadConfig, resetConfigCache } from '../../src/libraries/config';
import { createLogger } from '../../src/libraries/logger';
import * as database from '../../src/libraries/database';

jest.mock('../../src/libraries/database', () => {
  const actual = jest.requireActual('../../src/libraries/database');
  return {
    ...actual,
    isDatabaseHealthy: jest.fn(),
  };
});

const mockedIsDatabaseHealthy = database.isDatabaseHealthy as jest.MockedFunction<
  typeof database.isDatabaseHealthy
>;

describe('createApp', () => {
  let app: Express;

  beforeAll(() => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://localhost:5432/test';
    process.env.LOG_LEVEL = 'error';
    resetConfigCache();
    createLogger('error');
    app = createApp(loadConfig());
  });

  describe('GET /health/ready', () => {
    it('when database is healthy should return 200', async () => {
      mockedIsDatabaseHealthy.mockResolvedValueOnce(true);

      const response = await request(app).get('/health/ready');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ready');
    });

    it('when database is unhealthy should return 503', async () => {
      mockedIsDatabaseHealthy.mockResolvedValueOnce(false);

      const response = await request(app).get('/health/ready');

      expect(response.status).toBe(503);
      expect(response.body.status).toBe('not_ready');
    });
  });

  describe('GET /health', () => {
    it('should return 200', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
    });
  });

  describe('GET /health/telemetry', () => {
    it('should return telemetry status', async () => {
      const response = await request(app).get('/health/telemetry');

      expect(response.status).toBe(200);
      expect(response.body.metrics.enabled).toBe(true);
      expect(response.body.tracing).toBeDefined();
    });
  });

  describe('GET /metrics', () => {
    it('should expose prometheus metrics', async () => {
      const response = await request(app).get('/metrics');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/plain');
    });
  });
});
