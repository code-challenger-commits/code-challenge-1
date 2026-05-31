function validateInput(n: unknown): asserts n is number {
  if (typeof n !== "number") {
    throw new Error("Input must be a number");
  }
  if (Number.isNaN(n)) {
    throw new Error("Input must not be NaN");
  }
  if (!Number.isFinite(n)) {
    throw new Error("Input must be finite");
  }
  if (!Number.isInteger(n)) {
    throw new Error("Input must be an integer");
  }
  if (!Number.isSafeInteger(n)) {
    throw new Error("Input must be a safe integer");
  }
}

function validateOutput(result: number): number {
  if (!Number.isSafeInteger(result)) {
    throw new Error("Result exceeds safe integer bounds");
  }
  return result;
}

/**
 * Approach A: Gauss's formula n * (n + 1) / 2
 * Time: O(1), Space: O(1)
 * Only valid for non-negative integers.
 */
export function sum_to_n_a(n: number): number {
  validateInput(n);
  if (n < 0) {
    throw new Error("Formula approach only supports non-negative integers");
  }
  if (n === 0) {
    return 0;
  }
  return validateOutput((n * (n + 1)) / 2);
}

/**
 * Approach B: Iterative accumulation from 1 to n, or n to -1 when negative
 * Time: O(|n|), Space: O(1)
 */
export function sum_to_n_b(n: number): number {
  validateInput(n);
  if (n === 0) {
    return 0;
  }

  let sum = 0;
  if (n > 0) {
    for (let i = 1; i <= n; i++) {
      sum += i;
    }
  } else {
    for (let i = n; i <= -1; i++) {
      sum += i;
    }
  }

  return validateOutput(sum);
}

/**
 * Approach C: Recursive summation with direction based on sign
 * Time: O(|n|), Space: O(|n|) due to call stack
 */
export function sum_to_n_c(n: number): number {
  validateInput(n);

  function sumRecursive(value: number): number {
    if (value === 0) {
      return 0;
    }
    if (value > 0) {
      return value + sumRecursive(value - 1);
    }
    return value + sumRecursive(value + 1);
  }

  return validateOutput(sumRecursive(n));
}
