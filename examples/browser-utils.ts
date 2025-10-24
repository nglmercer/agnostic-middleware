/**
 * Example: Browser-specific utilities for the Agnostic Middleware Library
 *
 * This is an EXAMPLE of how to extend the universal middleware library
 * with browser-specific functionality. These utilities are NOT part of the core library.
 *
 * You can copy this code and adapt it to your needs, or implement your own browser utilities.
 */

import { createMiddlewareChain, middlewares } from "../src/index.js";
import type { MiddlewareContext } from "../src/types.js";

// Example: Browser-specific helper functions
export const browser = {
  /**
   * Example: Create a middleware chain optimized for browser environments
   */
  createChain: <T extends MiddlewareContext = any>() => {
    const chain = createMiddlewareChain<T>();

    // Example: Add browser-specific defaults if needed
    if (typeof window !== "undefined") {
      // Example: Add window performance monitoring if available
      if (window.performance && (window.performance as any).memory) {
        chain.use(
          async (ctx, next) => {
            const startMemory = (window.performance as any).memory
              .usedJSHeapSize;
            const result = await next();
            const endMemory = (window.performance as any).memory.usedJSHeapSize;

            (ctx as any).memoryUsage = {
              before: startMemory,
              after: endMemory,
              delta: endMemory - startMemory,
            };

            return result;
          },
          { id: "browser-memory-monitor", optional: true },
        );
      }
    }

    return chain;
  },

  /**
   * Example: Create a middleware chain for fetch/XHR requests
   */
  createRequestChain: () => {
    return createMiddlewareChain<{
      url: string;
      method: string;
      headers: Record<string, string>;
      body?: any;
      response?: Response;
      error?: Error;
    }>()
      .use(
        async (ctx, next) => {
          console.log(`[REQUEST] ${ctx.method} ${ctx.url}`);
          return next();
        },
        { id: "request-logger" },
      )
      .use(
        async (ctx, next) => {
          try {
            const response = await fetch(ctx.url, {
              method: ctx.method,
              headers: ctx.headers,
              body: ctx.body ? JSON.stringify(ctx.body) : null,
            });
            ctx.response = response;
            return next();
          } catch (error) {
            ctx.error =
              error instanceof Error ? error : new Error("Request failed");
            return { continue: true }; // Continue even if request fails
          }
        },
        { id: "fetch-handler" },
      )
      .use(
        async (ctx, next) => {
          if (ctx.response && !ctx.response.ok) {
            ctx.error = new Error(
              `HTTP ${ctx.response.status}: ${ctx.response.statusText}`,
            );
          }
          return next();
        },
        { id: "response-validator" },
      );
  },

  /**
   * Example: Create a middleware chain for route handling
   */
  createRouterChain: () => {
    return createMiddlewareChain<{
      path: string;
      params: Record<string, string>;
      query: Record<string, string>;
      hash: string;
      state: any;
      component?: any;
    }>()
      .use(
        async (ctx, next) => {
          // Example: Parse URL
          const url = new URL(ctx.path, window.location.origin);
          ctx.query = {};
          url.searchParams.forEach((value, key) => {
            ctx.query[key] = value;
          });
          ctx.hash = url.hash;
          return next();
        },
        { id: "url-parser" },
      )
      .use(
        async (ctx, next) => {
          // Example: Extract route parameters (simple implementation)
          const pathSegments = ctx.path.split("/").filter(Boolean);
          ctx.params = {};

          // This could be enhanced with a proper router implementation
          pathSegments.forEach((segment, index) => {
            if (segment.startsWith(":")) {
              ctx.params[segment.substring(1)] = pathSegments[index + 1] || "";
            }
          });

          return next();
        },
        { id: "param-extractor" },
      );
  },

  /**
   * Example: Create a middleware chain for form handling
   */
  createFormChain: () => {
    return createMiddlewareChain<{
      form: HTMLFormElement;
      data: Record<string, any>;
      errors: Record<string, string>;
      valid: boolean;
    }>()
      .use(
        async (ctx, next) => {
          // Example: Extract form data
          const formData = new FormData(ctx.form);
          ctx.data = {};
          ctx.errors = {};

          const entries = (formData as any).entries
            ? (formData as any).entries()
            : [];
          for (const [key, value] of entries) {
            ctx.data[key] = value;
          }

          ctx.valid = true;
          return next();
        },
        { id: "form-data-extractor" },
      )
      .use(
        async (ctx, next) => {
          // Example: Basic validation based on HTML5 validation attributes
          const elements = ctx.form.elements;

          for (let i = 0; i < elements.length; i++) {
            const element = elements[i] as HTMLInputElement;

            if (element.required && !element.value) {
              ctx.errors[element.name] = `${element.name} is required`;
              ctx.valid = false;
            }

            if (
              element.type === "email" &&
              element.value &&
              !element.validity.valid
            ) {
              ctx.errors[element.name] = "Please enter a valid email";
              ctx.valid = false;
            }
          }

          return next();
        },
        { id: "form-validator" },
      );
  },

  /**
   * Example: Create a middleware chain for local storage operations
   */
  createStorageChain: () => {
    return createMiddlewareChain<{
      key: string;
      value?: any;
      operation: "get" | "set" | "remove" | "clear";
      storage?: "localStorage" | "sessionStorage";
      result?: any;
    }>()
      .use(
        async (ctx, next) => {
          // Default to localStorage
          ctx.storage = ctx.storage || "localStorage";
          return next();
        },
        { id: "storage-defaults" },
      )
      .use(
        async (ctx, next) => {
          const storage =
            ctx.storage === "sessionStorage"
              ? window.sessionStorage
              : window.localStorage;

          try {
            switch (ctx.operation) {
              case "get":
                const item = storage.getItem(ctx.key);
                ctx.result = item ? JSON.parse(item) : null;
                break;
              case "set":
                if (ctx.value !== undefined) {
                  storage.setItem(ctx.key, JSON.stringify(ctx.value));
                  ctx.result = true;
                }
                break;
              case "remove":
                storage.removeItem(ctx.key);
                ctx.result = true;
                break;
              case "clear":
                storage.clear();
                ctx.result = true;
                break;
            }
          } catch (error) {
            ctx.result = null;
            return {
              continue: true,
              error:
                error instanceof Error
                  ? error
                  : new Error("Storage operation failed"),
            };
          }

          return next();
        },
        { id: "storage-operations" },
      );
  },
};

// Example: Browser-specific middlewares
export const browserMiddlewares = {
  ...middlewares,

  /**
   * Example: Middleware for browser navigation events
   */
  navigation:
    (handler: (ctx: { path: string; state: any }) => void) =>
    async (_ctx: any, next: () => Promise<any>) => {
      if (typeof window !== "undefined") {
        window.addEventListener("popstate", (event) => {
          handler({
            path: window.location.pathname,
            state: event.state,
          });
        });
      }
      return next();
    },

  /**
   * Example: Middleware for DOM ready state
   */
  domReady: () => async (_ctx: any, next: () => Promise<any>) => {
    if (typeof window !== "undefined") {
      if (document.readyState === "loading") {
        await new Promise((resolve) => {
          document.addEventListener("DOMContentLoaded", resolve);
        });
      }
    }
    return next();
  },

  /**
   * Example: Middleware for viewport detection
   */
  viewport: () => async (ctx: any, next: () => Promise<any>) => {
    if (typeof window !== "undefined") {
      ctx.viewport = {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1,
      };
    }
    return next();
  },

  /**
   * Example: Middleware for online/offline detection
   */
  connectivity: () => async (ctx: any, next: () => Promise<any>) => {
    if (typeof window !== "undefined" && "navigator" in window) {
      ctx.online = navigator.onLine;
    }
    return next();
  },
};

// Example: Convenience functions
export const createBrowserChain = browser.createChain;
export const createRequestChain = browser.createRequestChain;
export const createRouterChain = browser.createRouterChain;
export const createFormChain = browser.createFormChain;
export const createStorageChain = browser.createStorageChain;

// Example usage documentation:
/*
  // How to use these utilities in your project:

  import { createMiddlewareChain } from 'agnostic-middleware';

  // For browser-specific functionality, copy the utilities you need
  // from this example file into your project.

  // Example: Custom browser chain
  const chain = createMiddlewareChain()
    .use(async (ctx, next) => {
      // Your custom middleware logic
      console.log('Browser middleware running');
      return next();
    });

  // Example: Using the request utilities
  // Copy createRequestChain to your project and use it:
  const requestChain = createRequestChain();
  requestChain.execute({
    url: '/api/data',
    method: 'GET',
    headers: { 'Content-Type': 'application/json' }
  });
*/
