import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

// Create a Registry to hold all metrics
export const register = new Registry();

// Collect default Node.js metrics
collectDefaultMetrics({ register, prefix: 'nodejs_' });

// HTTP Metrics
export const httpRequestsTotal = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'path', 'status_code'],
  registers: [register],
});

export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'path', 'status_code'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [register],
});

export const httpRequestSize = new Histogram({
  name: 'http_request_size_bytes',
  help: 'HTTP request size in bytes',
  labelNames: ['method', 'path'],
  buckets: [100, 1000, 5000, 10000, 50000, 100000],
  registers: [register],
});

export const httpResponseSize = new Histogram({
  name: 'http_response_size_bytes',
  help: 'HTTP response size in bytes',
  labelNames: ['method', 'path'],
  buckets: [100, 1000, 5000, 10000, 50000, 100000, 500000],
  registers: [register],
});

// Business Metrics - Products
export const productsCreatedTotal = new Counter({
  name: 'products_created_total',
  help: 'Total number of products created',
  registers: [register],
});

export const productsUpdatedTotal = new Counter({
  name: 'products_updated_total',
  help: 'Total number of products updated',
  registers: [register],
});

export const productsDeletedTotal = new Counter({
  name: 'products_deleted_total',
  help: 'Total number of products deleted (soft delete)',
  registers: [register],
});

export const productListQueriesTotal = new Counter({
  name: 'product_list_queries_total',
  help: 'Total number of product list queries',
  labelNames: ['has_filter'],
  registers: [register],
});

// Database Metrics
export const dbVersionConflictsTotal = new Counter({
  name: 'db_version_conflicts_total',
  help: 'Total number of optimistic locking version conflicts',
  registers: [register],
});

// Cache Metrics
export const cacheHitsTotal = new Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['cache_key_type'],
  registers: [register],
});

export const cacheMissesTotal = new Counter({
  name: 'cache_misses_total',
  help: 'Total number of cache misses',
  labelNames: ['cache_key_type'],
  registers: [register],
});

export const cacheErrorsTotal = new Counter({
  name: 'cache_errors_total',
  help: 'Total number of cache errors',
  labelNames: ['operation'],
  registers: [register],
});

// Circuit Breaker Metrics
export const circuitBreakerState = new Gauge({
  name: 'circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=open, 2=half-open)',
  labelNames: ['circuit'],
  registers: [register],
});

export const circuitBreakerFailures = new Counter({
  name: 'circuit_breaker_failures_total',
  help: 'Total circuit breaker failures',
  labelNames: ['circuit'],
  registers: [register],
});
