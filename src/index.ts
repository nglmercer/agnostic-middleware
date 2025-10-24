/**
 * Agnostic Middleware Library
 * Framework-agnostic middleware system for Node.js and browser
 */

// Universal compatibility layer
// Performance API polyfill for environments that don't have it
if (typeof performance === "undefined") {
  (globalThis as any).performance = {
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
  };
}

// Console API polyfill for environments without console
if (typeof console === "undefined") {
  (globalThis as any).console = {
    log: (..._args: any[]) => {},
    warn: (..._args: any[]) => {},
    error: (..._args: any[]) => {},
    info: (..._args: any[]) => {},
    debug: (..._args: any[]) => {},
  };
}

// Process object polyfill for browser environments
if (typeof process === "undefined") {
  (globalThis as any).process = {
    env: {},
    nextTick: (callback: Function) => setTimeout(callback, 0),
    on: () => {},
    off: () => {},
  };
}

// Environment detection
export const isNode = typeof process !== "undefined" && process.versions?.node;
export const isBrowser = typeof window !== "undefined";
export const isWebWorker =
  typeof self !== "undefined" && typeof window === "undefined";
export const isDeno = typeof (globalThis as any).Deno !== "undefined";
export const isBun = typeof (globalThis as any).Bun !== "undefined";

export const runtime = {
  isNode,
  isBrowser,
  isWebWorker,
  isDeno,
  isBun,
  name: isNode
    ? "node"
    : isBrowser
      ? "browser"
      : isDeno
        ? "deno"
        : isBun
          ? "bun"
          : "unknown",
  version: isNode
    ? process.versions.node
    : isBun
      ? (globalThis as any).Bun?.version || "unknown"
      : "unknown",
};

export type {
  MiddlewareContext,
  MiddlewareResult,
  MiddlewareFunction,
  MiddlewareOptions,
  Middleware,
  ChainOptions,
  ChainResult,
  ChainEvent,
  EventListener,
} from "./types.js";

export { MiddlewareChain, createMiddlewareChain } from "./middleware-chain.js";

// Re-export commonly used utilities
export { createMiddlewareChain as createChain } from "./middleware-chain.js";

// Import types for internal use
import type {
  MiddlewareContext as TMiddlewareContext,
  MiddlewareResult as TMiddlewareResult,
  MiddlewareFunction as TMiddlewareFunction,
} from "./types.js";

/**
 * Default middleware factory for common patterns
 */
export const middlewares = {
  /**
   * Creates a logging middleware
   */
  logger:
    <T extends TMiddlewareContext>(_prefix = "[Middleware]") =>
    async (context: T, next: () => Promise<TMiddlewareResult>) => {
      console.log(`${_prefix} Starting:`, context);
      const result = await next();
      console.log(`${_prefix} Completed:`, result);
      return result;
    },

  /**
   * Creates a timing middleware
   */
  timer:
    <T extends TMiddlewareContext>(_name = "operation") =>
    async (_context: T, next: () => Promise<TMiddlewareResult>) => {
      const start = performance.now();
      const result = await next();
      const duration = performance.now() - start;
      console.log(`${_name} took ${duration.toFixed(2)}ms`);
      return result;
    },

  /**
   * Creates a validation middleware
   */
  validator:
    <T extends TMiddlewareContext>(
      validator: (context: T) => boolean,
      errorMessage = "Validation failed",
    ) =>
    async (context: T, next: () => Promise<TMiddlewareResult>) => {
      if (!validator(context)) {
        return { continue: false, error: new Error(errorMessage) };
      }
      return next();
    },

  /**
   * Creates a transformation middleware
   */
  transformer:
    <T extends TMiddlewareContext, R extends Partial<T>>(
      transformer: (context: T) => R,
    ) =>
    async (context: T, next: () => Promise<TMiddlewareResult>) => {
      const transformed = transformer(context);
      const result = await next();
      return { ...result, data: transformed };
    },

  /**
   * Creates a conditional middleware
   */
  conditional:
    <T extends TMiddlewareContext>(
      condition: (context: T) => boolean,
      middleware: TMiddlewareFunction<T>,
    ) =>
    async (context: T, next: () => Promise<TMiddlewareResult>) => {
      if (condition(context)) {
        return middleware(context, next);
      }
      return next();
    },

  /**
   * Creates a rate limiting middleware
   */
  rateLimiter: <T extends TMiddlewareContext>(
    maxRequests: number,
    windowMs: number,
    keyExtractor: (context: T) => string = () => "default",
  ) => {
    const requests = new Map<string, { count: number; resetTime: number }>();

    return async (context: T, next: () => Promise<TMiddlewareResult>) => {
      const key = keyExtractor(context);
      const now = Date.now();
      const current = requests.get(key);

      if (!current || now > current.resetTime) {
        requests.set(key, { count: 1, resetTime: now + windowMs });
        return next();
      }

      if (current.count >= maxRequests) {
        return {
          continue: false,
          error: new Error(`Rate limit exceeded for ${key}`),
        };
      }

      current.count++;
      return next();
    };
  },
};
