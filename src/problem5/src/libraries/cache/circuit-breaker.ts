import { childLogger } from '../logger';
import { circuitBreakerState, circuitBreakerFailures } from '../observability';

const logger = childLogger('CircuitBreaker');

export enum CircuitState {
  CLOSED = 'CLOSED', // Normal operation
  OPEN = 'OPEN', // Blocking requests
  HALF_OPEN = 'HALF_OPEN', // Testing if service recovered
}

export interface CircuitBreakerConfig {
  failureThreshold: number; // Number of failures before opening
  successThreshold: number; // Number of successes to close from half-open
  timeout: number; // Time in ms before attempting recovery
  monitoringPeriod: number; // Rolling window for failures in ms
}

export interface CircuitBreakerExecuteOptions {
  onFailure?: () => void;
}

export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private successCount = 0;
  private nextAttempt = Date.now();
  private recentFailures: number[] = [];

  constructor(
    private readonly name: string,
    private readonly config: CircuitBreakerConfig,
  ) {
    this.syncPromState();
  }

  async execute<T>(
    operation: () => Promise<T>,
    options?: CircuitBreakerExecuteOptions,
  ): Promise<T | null> {
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttempt) {
        logger.debug({ circuit: this.name }, 'Circuit breaker open - rejecting request');
        return null;
      }
      this.transitionToHalfOpen();
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      options?.onFailure?.();
      logger.error({ error, circuit: this.name }, 'Circuit breaker recorded failure');
      return null;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= this.config.successThreshold) {
        this.transitionToClosed();
      }
    }
  }

  private onFailure(): void {
    const now = Date.now();
    this.recentFailures.push(now);
    circuitBreakerFailures.inc({ circuit: this.name });

    // Remove old failures outside monitoring period
    this.recentFailures = this.recentFailures.filter(
      (time) => now - time < this.config.monitoringPeriod,
    );

    this.failureCount = this.recentFailures.length;

    if (this.failureCount >= this.config.failureThreshold) {
      this.transitionToOpen();
    }
  }

  private transitionToOpen(): void {
    this.state = CircuitState.OPEN;
    this.nextAttempt = Date.now() + this.config.timeout;
    this.syncPromState();
    logger.warn(
      {
        circuit: this.name,
        failureCount: this.failureCount,
        nextAttempt: new Date(this.nextAttempt),
      },
      'Circuit breaker opened',
    );
  }

  private transitionToHalfOpen(): void {
    this.state = CircuitState.HALF_OPEN;
    this.successCount = 0;
    this.syncPromState();
    logger.info({ circuit: this.name }, 'Circuit breaker half-open - testing recovery');
  }

  private transitionToClosed(): void {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.recentFailures = [];
    this.syncPromState();
    logger.info({ circuit: this.name }, 'Circuit breaker closed - service recovered');
  }

  private syncPromState(): void {
    const value = this.state === CircuitState.CLOSED ? 0 : this.state === CircuitState.OPEN ? 1 : 2;
    circuitBreakerState.set({ circuit: this.name }, value);
  }

  getState(): CircuitState {
    return this.state;
  }

  getMetrics(): { state: CircuitState; failureCount: number; successCount: number } {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
    };
  }
}
