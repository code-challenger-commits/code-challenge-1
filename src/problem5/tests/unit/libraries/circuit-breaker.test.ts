import { CircuitBreaker, CircuitState } from '../../../src/libraries/cache/circuit-breaker';
import { circuitBreakerFailures, circuitBreakerState } from '../../../src/libraries/observability';

jest.mock('../../../src/libraries/observability', () => ({
  circuitBreakerState: {
    set: jest.fn(),
  },
  circuitBreakerFailures: {
    inc: jest.fn(),
  },
}));

describe('CircuitBreaker', () => {
  let circuitBreaker: CircuitBreaker;

  beforeEach(() => {
    jest.clearAllMocks();
    circuitBreaker = new CircuitBreaker('test-circuit', {
      failureThreshold: 3,
      successThreshold: 2,
      timeout: 1000,
      monitoringPeriod: 5000,
    });
  });

  describe('execute', () => {
    it('should execute operation successfully when circuit is closed', async () => {
      const operation = jest.fn().mockResolvedValue('success');
      const result = await circuitBreaker.execute(operation);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
      expect(circuitBreaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('should open circuit after failure threshold is reached', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Execute multiple failing operations
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.OPEN);
      expect(operation).toHaveBeenCalledTimes(3);
      expect(circuitBreakerFailures.inc).toHaveBeenCalledTimes(3);
      expect(circuitBreakerState.set).toHaveBeenCalledWith({ circuit: 'test-circuit' }, 1);
    });

    it('should reject requests when circuit is open', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Trigger circuit to open
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.OPEN);

      // Try to execute when open
      operation.mockResolvedValue('success');
      const result = await circuitBreaker.execute(operation);

      expect(result).toBeNull();
      expect(operation).toHaveBeenCalledTimes(3); // Should not call again
    });

    it('should transition to half-open after timeout', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Open the circuit
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.OPEN);

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Next call should transition to half-open
      operation.mockResolvedValue('success');
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.HALF_OPEN);
    });

    it('should close circuit after success threshold in half-open state', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Open the circuit
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Succeed twice to close circuit
      operation.mockResolvedValue('success');
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.CLOSED);
    });

    it('should reopen circuit on failure in half-open state', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Open the circuit
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));

      // Fail in half-open state
      await circuitBreaker.execute(operation);

      expect(circuitBreaker.getState()).toBe(CircuitState.OPEN);
    });

    it('should track failures within monitoring period', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      // Execute one failure
      await circuitBreaker.execute(operation);
      expect(circuitBreaker.getState()).toBe(CircuitState.CLOSED);

      // Wait beyond monitoring period
      await new Promise((resolve) => setTimeout(resolve, 5100));

      // Old failure should be discarded, circuit should stay closed
      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);
      expect(circuitBreaker.getState()).toBe(CircuitState.CLOSED);
    });
  });

  describe('getMetrics', () => {
    it('should return current circuit metrics', () => {
      const metrics = circuitBreaker.getMetrics();

      expect(metrics).toEqual({
        state: CircuitState.CLOSED,
        failureCount: 0,
        successCount: 0,
      });
    });

    it('should update metrics after failures', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      await circuitBreaker.execute(operation);
      await circuitBreaker.execute(operation);

      const metrics = circuitBreaker.getMetrics();

      expect(metrics.failureCount).toBe(2);
      expect(metrics.state).toBe(CircuitState.CLOSED);
      expect(circuitBreakerFailures.inc).toHaveBeenCalledTimes(2);
    });

    it('should invoke onFailure callback when operation fails', async () => {
      const onFailure = jest.fn();
      const operation = jest.fn().mockRejectedValue(new Error('failure'));

      await circuitBreaker.execute(operation, { onFailure });

      expect(onFailure).toHaveBeenCalledTimes(1);
    });
  });
});
