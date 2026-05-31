import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  AppError,
  DatabaseError,
  NotFoundError,
  ValidationError,
  errorHandler,
} from '../../../src/libraries/errors';
import { ErrorCode } from '../../../src/libraries/errors/error-codes';

function createMockResponse(): Response {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as unknown as Response;
}

function createMockRequest(correlationId?: string): Request {
  return {
    headers: correlationId ? { 'x-correlation-id': correlationId } : {},
  } as Request;
}

describe('errorHandler', () => {
  const next = jest.fn() as NextFunction;

  it('when error is ZodError should return 400 validation response', () => {
    const res = createMockResponse();
    const req = createMockRequest('corr-123');
    const schema = z.object({ name: z.string().min(1) });
    const parseResult = schema.safeParse({ name: '' });
    const zodError = parseResult.success ? new z.ZodError([]) : parseResult.error;

    errorHandler(zodError, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: expect.stringContaining('name'),
        correlationId: 'corr-123',
        timestamp: expect.any(String),
      },
    });
  });

  it('when error is operational AppError should return its status and code', () => {
    const res = createMockResponse();
    const req = createMockRequest();
    const error = new NotFoundError('Product', 'missing-id');

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'NOT_FOUND',
        message: 'Product with ID missing-id not found',
        correlationId: undefined,
        timestamp: expect.any(String),
      },
    });
  });

  it('when error is non-operational AppError should log and return its status', () => {
    const res = createMockResponse();
    const req = createMockRequest('corr-456');
    const error = new DatabaseError('Database unavailable');

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'DATABASE_ERROR',
        message: 'Database unavailable',
        correlationId: 'corr-456',
        timestamp: expect.any(String),
      },
    });
  });

  it('when error is unexpected should return 500 internal error', () => {
    const res = createMockResponse();
    const req = createMockRequest('corr-789');

    errorHandler(new Error('boom'), req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        correlationId: 'corr-789',
        timestamp: expect.any(String),
      },
    });
  });

  it('when custom AppError is non-operational should treat as non-operational', () => {
    const res = createMockResponse();
    const req = createMockRequest();
    const error = new AppError('Critical failure', 503, ErrorCode.INTERNAL_ERROR, false);

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Critical failure',
        correlationId: undefined,
        timestamp: expect.any(String),
      },
    });
  });

  it('when ValidationError is thrown should return 400', () => {
    const res = createMockResponse();
    const req = createMockRequest();
    const error = new ValidationError('Invalid input');

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input',
        correlationId: undefined,
        timestamp: expect.any(String),
      },
    });
  });
});
