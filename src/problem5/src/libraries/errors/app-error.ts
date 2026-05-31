import { ErrorCode } from './error-codes';

export class AppError extends Error {
  public readonly isOperational: boolean;

  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    isOperational = true,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} with ID ${id} not found`, 404, ErrorCode.NOT_FOUND, true);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, code: ErrorCode = ErrorCode.VALIDATION_ERROR) {
    super(message, 400, code, true);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code: ErrorCode = ErrorCode.DUPLICATE_SKU) {
    super(message, 409, code, true);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string) {
    super(message, 500, ErrorCode.DATABASE_ERROR, false);
  }
}

export class VersionConflictError extends AppError {
  constructor(
    public readonly expectedVersion: number,
    public readonly providedVersion: number,
  ) {
    super(
      'Product was modified by another request. Please refresh and try again.',
      409,
      ErrorCode.VERSION_CONFLICT,
      true,
    );
  }
}

export class InvalidCursorError extends AppError {
  constructor() {
    super('Invalid pagination cursor', 400, ErrorCode.INVALID_CURSOR, true);
  }
}
