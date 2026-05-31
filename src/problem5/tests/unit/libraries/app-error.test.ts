import {
  AppError,
  ConflictError,
  DatabaseError,
  NotFoundError,
  ValidationError,
} from '../../../src/libraries/errors';
import { ErrorCode } from '../../../src/libraries/errors/error-codes';

describe('AppError', () => {
  it('when isOperational is omitted should default to true', () => {
    const error = new AppError('Something failed', 400, ErrorCode.VALIDATION_ERROR);

    expect(error.message).toBe('Something failed');
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(error.isOperational).toBe(true);
    expect(error.name).toBe('AppError');
  });

  it('when isOperational is explicitly false should be non-operational', () => {
    const error = new AppError('Critical', 500, ErrorCode.INTERNAL_ERROR, false);

    expect(error.isOperational).toBe(false);
  });
});

describe('NotFoundError', () => {
  it('should format message and set 404 status', () => {
    const error = new NotFoundError('Product', 'abc-123');

    expect(error.message).toBe('Product with ID abc-123 not found');
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.isOperational).toBe(true);
    expect(error.name).toBe('NotFoundError');
  });
});

describe('ValidationError', () => {
  it('when code is omitted should default to VALIDATION_ERROR', () => {
    const error = new ValidationError('Invalid field');

    expect(error.message).toBe('Invalid field');
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(error.isOperational).toBe(true);
  });

  it('when custom code is provided should use it', () => {
    const error = new ValidationError('Bad input', ErrorCode.INVALID_CURSOR);

    expect(error.code).toBe(ErrorCode.INVALID_CURSOR);
  });
});

describe('ConflictError', () => {
  it('when code is omitted should default to DUPLICATE_SKU', () => {
    const error = new ConflictError('Resource already exists');

    expect(error.message).toBe('Resource already exists');
    expect(error.statusCode).toBe(409);
    expect(error.code).toBe(ErrorCode.DUPLICATE_SKU);
    expect(error.isOperational).toBe(true);
    expect(error.name).toBe('ConflictError');
  });

  it('when custom code is provided should use it', () => {
    const error = new ConflictError('Duplicate SKU', ErrorCode.DUPLICATE_SKU);

    expect(error.code).toBe(ErrorCode.DUPLICATE_SKU);
  });
});

describe('DatabaseError', () => {
  it('should be non-operational with DATABASE_ERROR code', () => {
    const error = new DatabaseError('Connection failed');

    expect(error.message).toBe('Connection failed');
    expect(error.statusCode).toBe(500);
    expect(error.code).toBe(ErrorCode.DATABASE_ERROR);
    expect(error.isOperational).toBe(false);
    expect(error.name).toBe('DatabaseError');
  });
});
