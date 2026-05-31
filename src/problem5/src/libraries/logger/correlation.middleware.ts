import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { correlationStorage } from './logger.factory';

export function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Generate unique request ID for every request
  const requestId = randomUUID();

  // Correlation ID can be passed from client or generated
  const correlationId = (req.headers['x-correlation-id'] as string) || randomUUID();

  // Set both IDs in headers
  req.headers['x-correlation-id'] = correlationId;
  req.headers['x-request-id'] = requestId;

  // Return both in response headers
  res.setHeader('x-correlation-id', correlationId);
  res.setHeader('x-request-id', requestId);

  correlationStorage.run({ correlationId, requestId }, () => {
    next();
  });
}
