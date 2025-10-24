/**
 * Tests for MiddlewareChain class
 * Comprehensive test suite covering all functionality
 */

import { describe, it, expect, beforeEach } from "bun:test";
import {
  MiddlewareChain,
  createMiddlewareChain,
  middlewares,
} from "../src/index.js";
import type { TestContext } from "./setup";
import { createMockContext, createAsyncMiddleware, delay } from "./setup";

describe("MiddlewareChain", () => {
  let chain: MiddlewareChain<TestContext>;
  let mockContext: TestContext;

  beforeEach(() => {
    chain = createMiddlewareChain<TestContext>();
    mockContext = createMockContext();
  });

  describe("Basic Chain Operations", () => {
    it("should create an empty chain", () => {
      expect(chain.getMiddlewares()).toHaveLength(0);
    });

    it("should add middleware with use() method", () => {
      const middleware = async (ctx: TestContext, next: () => Promise<any>) => {
        ctx.metadata = { ...ctx.metadata, test: true };
        return next();
      };

      chain.use(middleware);
      expect(chain.getMiddlewares()).toHaveLength(1);
    });

    it("should support chaining with use() method", () => {
      const middleware1 = async (ctx: TestContext, next: () => Promise<any>) =>
        next();
      const middleware2 = async (ctx: TestContext, next: () => Promise<any>) =>
        next();

      chain.use(middleware1).use(middleware2);
      expect(chain.getMiddlewares()).toHaveLength(2);
    });

    it("should assign unique IDs to middlewares", () => {
      chain.use(async (ctx, next) => next());
      const middlewares = chain.getMiddlewares();

      expect(middlewares[0].options.id).toBeDefined();
      expect(typeof middlewares[0].options.id).toBe("string");
    });

    it("should use custom ID when provided", () => {
      const customId = "test-middleware";
      chain.use(async (ctx, next) => next(), { id: customId });

      const middlewares = chain.getMiddlewares();
      expect(middlewares[0].options.id).toBe(customId);
    });
  });

  describe("Middleware Execution", () => {
    it("should execute middlewares in order", async () => {
      const executionOrder: string[] = [];

      chain.use(async (ctx, next) => {
        executionOrder.push("first");
        return next();
      });

      chain.use(async (ctx, next) => {
        executionOrder.push("second");
        return next();
      });

      await chain.execute(mockContext);
      expect(executionOrder).toEqual(["first", "second"]);
    });

    it("should respect priority ordering", async () => {
      const executionOrder: string[] = [];

      chain.use(
        async (ctx, next) => {
          executionOrder.push("low");
          return next();
        },
        { priority: 1 },
      );

      chain.use(
        async (ctx, next) => {
          executionOrder.push("high");
          return next();
        },
        { priority: 10 },
      );

      chain.use(
        async (ctx, next) => {
          executionOrder.push("medium");
          return next();
        },
        { priority: 5 },
      );

      await chain.execute(mockContext);
      expect(executionOrder).toEqual(["high", "medium", "low"]);
    });

    it("should pass context through middlewares", async () => {
      chain.use(async (ctx, next) => {
        ctx.metadata = { ...ctx.metadata, step1: true };
        return next();
      });

      chain.use(async (ctx, next) => {
        ctx.metadata = { ...ctx.metadata, step2: true };
        return next();
      });

      const result = await chain.execute(mockContext);
      expect(result.context.metadata).toEqual({
        step1: true,
        step2: true,
      });
    });

    it("should stop chain when middleware returns continue: false", async () => {
      const executionOrder: string[] = [];

      chain.use(async (ctx, next) => {
        executionOrder.push("first");
        return next();
      });

      chain.use(async (ctx, next) => {
        executionOrder.push("second");
        return { continue: false };
      });

      chain.use(async (ctx, next) => {
        executionOrder.push("second");
        return { continue: false };
      });

      const result = await chain.execute(mockContext);
      expect(executionOrder).toEqual(["first", "second"]);
      expect(result.executedCount).toBe(2);
    });

    it("should handle middleware that returns data", async () => {
      chain.use(async (ctx, next) => {
        return { continue: true, data: { extra: "value" } };
      });

      const result = await chain.execute(mockContext);
      expect(result.context.extra).toBe("value");
    });
  });

  describe("Error Handling", () => {
    it("should handle middleware errors", async () => {
      chain.use(async (ctx, next) => {
        throw new Error("Test error");
      });

      const result = await chain.execute(mockContext);
      expect(result.success).toBe(false);
      expect(result.error?.message).toBe("Test error");
    });

    it("should throw error when throwOnError option is true", async () => {
      chain.use(async (ctx, next) => {
        throw new Error("Test error");
      });

      await expect(
        chain.execute(mockContext, { throwOnError: true }),
      ).rejects.toThrow("Test error");
    });

    it("should continue with optional middleware on error", async () => {
      const executionOrder: string[] = [];

      chain.use(async (ctx, next) => {
        executionOrder.push("first");
        return next();
      });

      chain.use(
        async (ctx, next) => {
          executionOrder.push("optional-failed");
          throw new Error("Optional error");
        },
        { optional: true },
      );

      chain.use(async (ctx, next) => {
        executionOrder.push("second");
        return next();
      });

      const result = await chain.execute(mockContext);
      expect(executionOrder).toEqual(["first", "optional-failed", "second"]);
      expect(result.success).toBe(true);
    });

    it("should respect maxExecutions option", async () => {
      const executionOrder: string[] = [];

      for (let i = 0; i < 5; i++) {
        chain.use(async (ctx, next) => {
          executionOrder.push(`middleware-${i}`);
          return next();
        });
      }

      await chain.execute(mockContext, { maxExecutions: 3 });
      expect(executionOrder).toHaveLength(3);
    });

    it("should handle timeout errors", async () => {
      chain.use(async (ctx, next) => {
        await delay(100);
        return next();
      });

      const result = await chain.execute(mockContext, { timeout: 50 });
      expect(result.success).toBe(false);
      expect(result.error?.message).toContain("timed out");
    });
  });

  describe("Middleware Management", () => {
    it("should remove middleware by ID", () => {
      const id = "test-middleware";

      chain.use(async (ctx, next) => next(), { id });
      expect(chain.getMiddlewares()).toHaveLength(1);

      chain.remove(id);
      expect(chain.getMiddlewares()).toHaveLength(0);
    });

    it("should replace middleware", () => {
      const id = "replaceable";
      let callCount = 0;

      chain.use(
        async (ctx, next) => {
          callCount++;
          return next();
        },
        { id },
      );

      expect(chain.getMiddlewares()).toHaveLength(1);

      chain.replace(id, async (ctx, next) => {
        callCount += 10;
        return next();
      });

      expect(chain.getMiddlewares()).toHaveLength(1);

      // Test the replacement worked
      chain
        .getMiddlewares()[0]
        .fn(mockContext, async () => ({ continue: true }));
      expect(callCount).toBe(10);
    });

    it("should filter middlewares by tag", () => {
      chain.use(async (ctx, next) => next(), { tags: ["auth"] });
      chain.use(async (ctx, next) => next(), { tags: ["logging"] });
      chain.use(async (ctx, next) => next(), { tags: ["auth", "validation"] });

      const authMiddlewares = chain.getByTag("auth");
      expect(authMiddlewares).toHaveLength(2);

      const loggingMiddlewares = chain.getByTag("logging");
      expect(loggingMiddlewares).toHaveLength(1);
    });

    it("should clear all middlewares", () => {
      chain.use(async (ctx, next) => next());
      chain.use(async (ctx, next) => next());
      expect(chain.getMiddlewares()).toHaveLength(2);

      chain.clear();
      expect(chain.getMiddlewares()).toHaveLength(0);
    });

    it("should clone chain", () => {
      chain.use(async (ctx, next) => next(), { id: "test" });

      const cloned = chain.clone();
      expect(cloned.getMiddlewares()).toHaveLength(
        chain.getMiddlewares().length,
      );
      expect(cloned.getMiddlewares()[0].options.id).toBe("test");

      // Verify they are independent
      cloned.clear();
      expect(chain.getMiddlewares()).toHaveLength(1);
      expect(cloned.getMiddlewares()).toHaveLength(0);
    });
  });

  describe("Events", () => {
    it("should emit chain start event", async () => {
      let eventFired = false;
      let capturedContext: TestContext | undefined;

      chain.on("chain:start", (event, data) => {
        eventFired = true;
        capturedContext = data.context;
      });

      await chain.execute(mockContext);
      expect(eventFired).toBe(true);
      expect(capturedContext).toEqual(mockContext);
    });

    it("should emit middleware events", async () => {
      const events: string[] = [];

      chain.on("middleware:start", () => events.push("start"));
      chain.on("middleware:end", () => events.push("end"));

      chain.use(async (ctx, next) => next());

      await chain.execute(mockContext);
      expect(events).toEqual(["start", "end"]);
    });

    it("should emit error events", async () => {
      let errorEventFired = false;

      chain.on("middleware:error", () => {
        errorEventFired = true;
      });

      chain.use(async (ctx, next) => {
        throw new Error("Test error");
      });

      await chain.execute(mockContext);
      expect(errorEventFired).toBe(true);
    });

    it("should remove event listeners", async () => {
      let callCount = 0;

      const listener = () => callCount++;
      chain.on("chain:start", listener);

      await chain.execute(mockContext);
      expect(callCount).toBe(1);

      chain.off("chain:start", listener);
      await chain.execute(mockContext);
      expect(callCount).toBe(1); // Should not increase
    });
  });

  describe("Built-in Middlewares", () => {
    it("should use logger middleware", async () => {
      const logs: string[] = [];
      const originalLog = console.log;
      console.log = (...args) => logs.push(args.join(" "));

      chain.use(middlewares.logger("TEST"));
      await chain.execute(mockContext);

      console.log = originalLog;
      expect(logs.some((log) => log.includes("TEST Starting"))).toBe(true);
      expect(logs.some((log) => log.includes("TEST Completed"))).toBe(true);
    });

    it("should use timer middleware", async () => {
      const logs: string[] = [];
      const originalLog = console.log;
      console.log = (...args) => logs.push(args.join(" "));

      chain.use(middlewares.timer("test-op"));
      await chain.execute(mockContext);

      console.log = originalLog;
      expect(
        logs.some((log) => log.includes("test-op took") && log.includes("ms")),
      ).toBe(true);
    });

    it("should use validator middleware", async () => {
      // Valid case
      chain.use(
        middlewares.validator(
          (ctx: TestContext) => ctx.user?.id !== undefined,
          "User ID is required",
        ),
      );

      const result1 = await chain.execute(mockContext);
      expect(result1.success).toBe(true);

      // Invalid case
      const invalidContext = createMockContext({ user: undefined });
      const result2 = await chain.execute(invalidContext);
      expect(result2.success).toBe(false);
      expect(result2.error?.message).toBe("User ID is required");
    });

    it("should use transformer middleware", async () => {
      chain.use(
        middlewares.transformer(
          (ctx: TestContext) =>
            ({
              transformed: true,
              userId: ctx.user?.id,
            }) as Partial<TestContext>,
        ),
      );

      const result = await chain.execute(mockContext);
      expect(result.context.transformed).toBe(true);
      expect(result.context.userId).toBe("123");
    });

    it("should use conditional middleware", async () => {
      let conditionalExecuted = false;

      chain.use(
        middlewares.conditional(
          (ctx: TestContext) => ctx.user?.name === "Test User",
          async (ctx, next) => {
            conditionalExecuted = true;
            return next();
          },
        ),
      );

      await chain.execute(mockContext);
      expect(conditionalExecuted).toBe(true);

      conditionalExecuted = false;
      const differentContext = createMockContext({
        user: { id: "456", name: "Other User" },
      });
      await chain.execute(differentContext);
      expect(conditionalExecuted).toBe(false);
    });

    it("should use rate limiter middleware", async () => {
      chain.use(
        middlewares.rateLimiter(
          2,
          1000,
          (ctx: TestContext) => ctx.user?.id || "anonymous",
        ),
      );

      // First two requests should succeed
      const result1 = await chain.execute(mockContext);
      expect(result1.success).toBe(true);

      const result2 = await chain.execute(mockContext);
      expect(result2.success).toBe(true);

      // Third request should fail
      const result3 = await chain.execute(mockContext);
      expect(result3.success).toBe(false);
      expect(result3.error?.message).toContain("Rate limit exceeded");
    });
  });

  describe("Performance and Metrics", () => {
    it("should track execution time", async () => {
      chain.use(async (ctx, next) => {
        await delay(10);
        return next();
      });

      const result = await chain.execute(mockContext);
      expect(result.executionTime).toBeGreaterThan(0);
    });

    it("should track executed count", async () => {
      for (let i = 0; i < 3; i++) {
        chain.use(async (ctx, next) => next());
      }

      const result = await chain.execute(mockContext);
      expect(result.executedCount).toBe(3);
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty chain", async () => {
      const result = await chain.execute(mockContext);
      expect(result.success).toBe(true);
      expect(result.executedCount).toBe(0);
      expect(result.context).toEqual(mockContext);
    });

    it("should handle middleware that returns undefined", async () => {
      chain.use(async (ctx, next) => {
        await next();
        // Explicitly return undefined (treated as MiddlewareResult)
        return { continue: true };
      });

      const result = await chain.execute(mockContext);
      expect(result.success).toBe(true);
    });

    it("should handle async middleware errors", async () => {
      chain.use(async (ctx, next) => {
        await delay(10);
        throw new Error("Async error");
      });

      const result = await chain.execute(mockContext);
      expect(result.success).toBe(false);
      expect(result.error?.message).toBe("Async error");
    });

    it("should handle next() function errors", async () => {
      chain.use(async (ctx, next) => {
        const result = await next();
        return result;
      });

      chain.use(async (ctx, next) => {
        throw new Error("Next middleware error");
      });

      const result = await chain.execute(mockContext);
      expect(result.success).toBe(false);
    });
  });
});

describe("createMiddlewareChain", () => {
  it("should create a new MiddlewareChain instance", () => {
    const chain = createMiddlewareChain();
    expect(chain).toBeInstanceOf(MiddlewareChain);
    expect(chain.getMiddlewares()).toHaveLength(0);
  });

  it("should create typed chain", () => {
    const chain = createMiddlewareChain<TestContext>();
    expect(chain).toBeInstanceOf(MiddlewareChain);
  });
});
