import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError, VersionConflictError } from './app-error';
import { ErrorCode } from './error-codes';
import { getLogger } from '../logger/logger.factory';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const logger = getLogger();
  const correlationId = req.headers['x-correlation-id'] as string | undefined;

  if (err instanceof ZodError) {
    const validationError = new ValidationError(
      err.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
    );
    res.status(validationError.statusCode).json({
      error: {
        code: validationError.code,
        message: validationError.message,
        correlationId,
        timestamp: new Date().toISOString(),
      },
    });
    return;
  }

  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error({ err, correlationId }, 'Non-operational error');
    }

    const errorResponse: {
      error: {
        code: string;
        message: string;
        correlationId: string | undefined;
        timestamp: string;
        details?: unknown;
      };
    } = {
      error: {
        code: err.code,
        message: err.message,
        correlationId,
        timestamp: new Date().toISOString(),
      },
    };

    // Add details for specific error types
    if (err instanceof VersionConflictError) {
      errorResponse.error.details = {
        expectedVersion: err.expectedVersion,
        providedVersion: err.providedVersion,
      };
    }

    res.status(err.statusCode).json(errorResponse);
    return;
  }

  logger.error({ err, correlationId }, 'Unexpected error');
  res.status(500).json({
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
      correlationId,
      timestamp: new Date().toISOString(),
    },
  });
}
