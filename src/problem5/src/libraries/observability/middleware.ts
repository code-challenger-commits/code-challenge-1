import { Request, Response, NextFunction } from 'express';
import {
  httpRequestsTotal,
  httpRequestDuration,
  httpRequestSize,
  httpResponseSize,
} from './metrics';

/**
 * Middleware to collect HTTP metrics
 */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const path = getPathLabel(req.path);

  // Track request size
  const requestSize = parseInt(req.get('content-length') || '0', 10);
  if (requestSize > 0) {
    httpRequestSize.observe({ method: req.method, path }, requestSize);
  }

  // Capture response
  const originalSend = res.send;
  res.send = function (body): Response {
    // Track response size (204 No Content and res.send() with no body pass undefined)
    const responseSize = getResponseByteLength(body);
    httpResponseSize.observe({ method: req.method, path }, responseSize);

    return originalSend.call(this, body);
  };

  // When response finishes
  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000; // Convert to seconds
    const statusCode = res.statusCode.toString();

    // Record metrics
    httpRequestsTotal.inc({ method: req.method, path, status_code: statusCode });
    httpRequestDuration.observe({ method: req.method, path, status_code: statusCode }, duration);
  });

  next();
}

function getResponseByteLength(body: unknown): number {
  if (body === undefined || body === null) {
    return 0;
  }
  if (typeof body === 'string') {
    return Buffer.byteLength(body);
  }
  if (Buffer.isBuffer(body)) {
    return body.length;
  }
  return Buffer.byteLength(JSON.stringify(body));
}

/**
 * Normalize path for metrics (remove IDs, preserve structure)
 */
function getPathLabel(path: string): string {
  // Replace UUIDs with :id
  let normalized = path.replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
    ':id',
  );

  // Replace numeric IDs with :id
  normalized = normalized.replace(/\/\d+/g, '/:id');

  return normalized;
}
