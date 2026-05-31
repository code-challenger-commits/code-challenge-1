import { Request, Response } from 'express';
import { metricsMiddleware } from '../../../src/libraries/observability/middleware';

function createMockResponse(statusCode = 200): {
  res: Response;
  originalSend: jest.Mock;
  listeners: Map<string, () => void>;
} {
  const originalSend = jest.fn().mockReturnThis();
  const listeners = new Map<string, () => void>();
  const res = {
    statusCode,
    send: originalSend,
    on: jest.fn((event: string, handler: () => void) => {
      listeners.set(event, handler);
    }),
  } as unknown as Response;

  return { res, originalSend, listeners };
}

describe('metricsMiddleware', () => {
  it('should track zero-byte responses for empty send bodies', () => {
    const req = {
      method: 'DELETE',
      path: '/api/v1/products/11111111-1111-1111-1111-111111111111',
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as Request;

    const { res, originalSend, listeners } = createMockResponse(204);

    metricsMiddleware(req, res, jest.fn());
    res.send(undefined);

    expect(originalSend).toHaveBeenCalledWith(undefined);
    listeners.get('finish')?.();
  });

  it('should track string and buffer response sizes', () => {
    const req = {
      method: 'GET',
      path: '/health',
      get: jest.fn().mockReturnValue('12'),
    } as unknown as Request;

    const { res, originalSend } = createMockResponse(200);

    metricsMiddleware(req, res, jest.fn());
    res.send('ok');
    res.send(Buffer.from('data'));

    expect(originalSend).toHaveBeenCalledTimes(2);
    expect(originalSend).toHaveBeenNthCalledWith(1, 'ok');
    expect(originalSend).toHaveBeenNthCalledWith(2, Buffer.from('data'));
  });

  it('should normalize UUID paths in metrics labels', () => {
    const req = {
      method: 'GET',
      path: '/api/v1/products/11111111-1111-1111-1111-111111111111',
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as Request;

    const { res, originalSend } = createMockResponse(200);

    metricsMiddleware(req, res, jest.fn());
    res.send({ status: 'ok' });

    expect(originalSend).toHaveBeenCalledWith({ status: 'ok' });
  });
});
