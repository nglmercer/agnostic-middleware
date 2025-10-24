/**
 * Test setup for Bun testing
 * Configures global test utilities and mocks
 */

// Global test utilities
export interface TestContext {
  user?: { id: string; name: string };
  request?: { method: string; path: string };
  metadata?: Record<string, any>;
  [key: string]: any; // Allow dynamic properties for transformers
}

// Mock performance API for Node.js environment
if (typeof global.performance === "undefined") {
  global.performance = {
    now: () => Date.now(),
    mark: () => {},
    measure: () => {},
    getEntriesByName: () => [],
    getEntriesByType: () => [],
    clearMarks: () => {},
    clearMeasures: () => {},
    timeOrigin: Date.now(),
    timing: {
      navigationStart: 0,
      loadEventEnd: 0,
      domContentLoadedEventEnd: 0,
    },
    navigation: {
      type: 0,
      redirectCount: 0,
    },
  } as any;
}

// Global test helpers
export const createMockContext = (
  overrides: Partial<TestContext> = {},
): TestContext => ({
  user: { id: "123", name: "Test User" },
  request: { method: "GET", path: "/test" },
  metadata: {},
  ...overrides,
});

export const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const createAsyncMiddleware = (
  name: string,
  delayMs = 0,
  shouldFail = false,
) => {
  return async (context: TestContext, next: () => Promise<any>) => {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    if (shouldFail) {
      throw new Error(`Middleware ${name} failed`);
    }

    context.metadata = context.metadata || {};
    context.metadata[`${name}_executed`] = true;

    return next();
  };
};

// Console override for cleaner test output
const originalConsole = { ...console };
console.log = (...args: any[]) => {
  if (process.env.NODE_ENV !== "test") {
    originalConsole.log(...args);
  }
};

console.warn = (...args: any[]) => {
  if (process.env.NODE_ENV !== "test") {
    originalConsole.warn(...args);
  }
};

// Error handling for unhandled promise rejections in tests
if (typeof process !== "undefined") {
  process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason);
  });
}
