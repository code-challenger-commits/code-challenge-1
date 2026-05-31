/**
 * Enum for standardized error codes across the application.
 * Provides type-safe error codes with autocomplete in IDEs.
 */
export enum ErrorCode {
  // Client errors (4xx)
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  NOT_FOUND = 'NOT_FOUND',
  DUPLICATE_SKU = 'DUPLICATE_SKU',
  VERSION_CONFLICT = 'VERSION_CONFLICT',
  INVALID_CURSOR = 'INVALID_CURSOR',

  // Server errors (5xx)
  DATABASE_ERROR = 'DATABASE_ERROR',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  CACHE_ERROR = 'CACHE_ERROR',
}
