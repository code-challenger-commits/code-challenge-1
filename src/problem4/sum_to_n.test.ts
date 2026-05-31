import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sum_to_n_a, sum_to_n_b, sum_to_n_c } from "./sum_to_n.ts";

type SumFn = (n: number) => number;

const implementations: Array<{ name: string; fn: SumFn; supportsNegative: boolean }> = [
  { name: "sum_to_n_a", fn: sum_to_n_a, supportsNegative: false },
  { name: "sum_to_n_b", fn: sum_to_n_b, supportsNegative: true },
  { name: "sum_to_n_c", fn: sum_to_n_c, supportsNegative: true },
];

function expectThrows(fn: () => unknown, messageIncludes: string): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.match(error.message, new RegExp(messageIncludes, "i"));
    return true;
  });
}

describe("sum_to_n implementations", () => {
  describe("happy path", () => {
    for (const { name, fn, supportsNegative } of implementations) {
      describe(name, () => {
        it("returns 0 for n = 0", () => {
          assert.equal(fn(0), 0);
        });

        it("returns 1 for n = 1", () => {
          assert.equal(fn(1), 1);
        });

        it("returns 15 for n = 5", () => {
          assert.equal(fn(5), 15);
        });

        it("handles a larger positive integer", () => {
          assert.equal(fn(100), 5050);
        });

        if (supportsNegative) {
          it("returns -6 for n = -3", () => {
            assert.equal(fn(-3), -6);
          });

          it("returns -1 for n = -1", () => {
            assert.equal(fn(-1), -1);
          });
        } else {
          it("throws for negative input", () => {
            expectThrows(() => fn(-3), "non-negative");
          });
        }
      });
    }
  });

  describe("validation errors", () => {
    for (const { name, fn } of implementations) {
      describe(name, () => {
        it("rejects non-number types", () => {
          expectThrows(() => fn("5" as unknown as number), "number");
          expectThrows(() => fn(undefined as unknown as number), "number");
          expectThrows(() => fn(null as unknown as number), "number");
          expectThrows(() => fn({} as unknown as number), "number");
        });

        it("rejects NaN", () => {
          expectThrows(() => fn(NaN), "NaN");
        });

        it("rejects Infinity", () => {
          expectThrows(() => fn(Infinity), "finite");
          expectThrows(() => fn(-Infinity), "finite");
        });

        it("rejects non-integers", () => {
          expectThrows(() => fn(5.5), "integer");
          expectThrows(() => fn(3.14), "integer");
        });

        it("rejects unsafe integers", () => {
          expectThrows(
            () => fn(Number.MAX_SAFE_INTEGER + 1),
            "safe integer",
          );
        });

        if (name !== "sum_to_n_c") {
          it("rejects results that exceed safe integer bounds", () => {
            expectThrows(() => fn(3037000499), "safe integer");
          });
        }
      });
    }
  });

  describe("consistency", () => {
    it("returns the same result for valid positive integers", () => {
      for (const n of [0, 1, 2, 5, 10, 100, 1000]) {
        assert.equal(sum_to_n_a(n), sum_to_n_b(n));
        assert.equal(sum_to_n_b(n), sum_to_n_c(n));
      }
    });

    it("returns the same result for negative integers in B and C", () => {
      for (const n of [-1, -2, -3, -10, -100]) {
        assert.equal(sum_to_n_b(n), sum_to_n_c(n));
      }
    });
  });

  describe("sum_to_n_c recursion", () => {
    it("does not stack overflow for reasonable inputs", () => {
      assert.equal(sum_to_n_c(1000), 500500);
      assert.equal(sum_to_n_c(-1000), -500500);
    });
  });
});
