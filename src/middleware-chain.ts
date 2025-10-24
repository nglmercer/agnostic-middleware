import {
  Middleware,
  MiddlewareContext,
  MiddlewareFunction,
  MiddlewareOptions,
  ChainOptions,
  ChainResult,
  ChainEvent,
  EventListener,
  MiddlewareResult,
} from "./types.js";

/**
 * Framework-agnostic middleware chain implementation
 * Works in both Node.js and browser environments
 */
export class MiddlewareChain<T extends MiddlewareContext = MiddlewareContext> {
  private middlewares: Middleware<T>[] = [];
  private eventListeners: Map<ChainEvent, Set<EventListener<T>>> = new Map();

  /**
   * Add a middleware to the chain
   * @param fn - Middleware function
   * @param options - Configuration options
   * @returns This chain instance for chaining
   */
  use(fn: MiddlewareFunction<T>, options: MiddlewareOptions = {}): this {
    const middleware: Middleware<T> = {
      fn,
      options: {
        id:
          options.id ||
          `middleware_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        priority: options.priority || 0,
        optional: options.optional || false,
        tags: options.tags || [],
      },
    };

    this.middlewares.push(middleware);
    this.sortMiddlewares();
    return this;
  }

  /**
   * Remove a middleware by ID
   * @param id - Middleware ID to remove
   * @returns This chain instance for chaining
   */
  remove(id: string): this {
    this.middlewares = this.middlewares.filter((m) => m.options.id !== id);
    return this;
  }

  /**
   * Replace an existing middleware
   * @param id - ID of middleware to replace
   * @param fn - New middleware function
   * @param options - New configuration options
   * @returns This chain instance for chaining
   */
  replace(
    id: string,
    fn: MiddlewareFunction<T>,
    options: MiddlewareOptions = {},
  ): this {
    const index = this.middlewares.findIndex((m) => m.options.id === id);
    if (index !== -1) {
      this.middlewares[index] = {
        fn,
        options: {
          id: options.id || id,
          priority:
            options.priority || this.middlewares[index]?.options.priority || 0,
          optional:
            options.optional ||
            this.middlewares[index]?.options.optional ||
            false,
          tags: options.tags || this.middlewares[index]?.options.tags || [],
        },
      };
      this.sortMiddlewares();
    }
    return this;
  }

  /**
   * Get all middlewares
   * @returns Array of middlewares
   */
  getMiddlewares(): Middleware<T>[] {
    return [...this.middlewares];
  }

  /**
   * Get middlewares by tag
   * @param tag - Tag to filter by
   * @returns Array of middlewares with the specified tag
   */
  getByTag(tag: string): Middleware<T>[] {
    return this.middlewares.filter(
      (m) => m.options.tags?.includes(tag) || false,
    );
  }

  /**
   * Clear all middlewares
   * @returns This chain instance for chaining
   */
  clear(): this {
    this.middlewares = [];
    return this;
  }

  /**
   * Execute the middleware chain
   * @param initialContext - Initial context object
   * @param options - Execution options
   * @returns Promise<ChainResult> - Result of chain execution
   */
  async execute(
    initialContext: T,
    options: ChainOptions = {},
  ): Promise<ChainResult> {
    const startTime = performance.now();
    let context = { ...initialContext };
    let executedCount = 0;
    let error: Error | undefined;

    this.emit("chain:start", { context });

    try {
      const sortedMiddlewares = this.getSortedMiddlewares();
      const maxExecutions = options.maxExecutions ?? sortedMiddlewares.length;

      for (
        let i = 0;
        i < Math.min(maxExecutions, sortedMiddlewares.length);
        i++
      ) {
        const middleware = sortedMiddlewares[i];

        try {
          this.emit("middleware:start", { middleware: middleware!, context });

          const result = await this.executeMiddleware(
            middleware!,
            context,
            options,
          );

          this.emit("middleware:end", {
            middleware: middleware!,
            context,
            executionTime: result.executionTime,
          });

          if (result.error && !middleware?.options.optional) {
            throw result.error;
          }

          if (result.error && middleware?.options.optional) {
            console.warn(
              `Optional middleware ${middleware?.options.id} failed:`,
              result.error,
            );
            // Continue to next middleware for optional failures
            executedCount++;
            continue;
          }

          if (!result.continue) {
            executedCount++;
            break;
          }

          if (result.data !== undefined) {
            context = { ...context, ...result.data };
          }

          executedCount++;
        } catch (err) {
          const middlewareError =
            err instanceof Error ? err : new Error(String(err));
          this.emit("middleware:error", {
            middleware: middleware!,
            context,
            error: middlewareError,
          });

          if (!middleware?.options.optional) {
            throw middlewareError;
          }

          // Continue to next middleware for optional ones
          executedCount++;
          continue;
        }
      }

      this.emit("chain:end", {
        context,
        executionTime: performance.now() - startTime,
      });

      return {
        context,
        success: true,
        executedCount,
        executionTime: performance.now() - startTime,
      };
    } catch (err) {
      error = err instanceof Error ? err : new Error(String(err));
      this.emit("chain:error", { context, error });

      if (options.throwOnError) {
        throw error;
      }

      return {
        context,
        success: false,
        error,
        executedCount,
        executionTime: performance.now() - startTime,
      };
    }
  }

  /**
   * Add event listener
   * @param event - Event to listen for
   * @param listener - Event listener function
   * @returns This chain instance for chaining
   */
  on(event: ChainEvent, listener: EventListener<T>): this {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(listener);
    return this;
  }

  /**
   * Remove event listener
   * @param event - Event to remove listener from
   * @param listener - Event listener function to remove
   * @returns This chain instance for chaining
   */
  off(event: ChainEvent, listener: EventListener<T>): this {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(listener);
    }
    return this;
  }

  /**
   * Clone the middleware chain
   * @returns New MiddlewareChain instance with same middlewares
   */
  clone(): MiddlewareChain<T> {
    const newChain = new MiddlewareChain<T>();
    newChain.middlewares = this.middlewares.map((m) => ({ ...m }));
    return newChain;
  }

  private sortMiddlewares(): void {
    this.middlewares.sort(
      (a, b) => (b.options.priority || 0) - (a.options.priority || 0),
    );
  }

  private getSortedMiddlewares(): Middleware<T>[] {
    return [...this.middlewares].sort(
      (a, b) => (b.options.priority || 0) - (a.options.priority || 0),
    );
  }

  private async executeMiddleware(
    middleware: Middleware<T>,
    context: T,
    options: ChainOptions,
  ): Promise<MiddlewareResult & { executionTime: number }> {
    const startTime = performance.now();

    try {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;

      const timeoutPromise = new Promise<never>((_, reject) => {
        if (options.timeout && options.timeout > 0) {
          timeoutId = setTimeout(() => {
            reject(
              new Error(
                `Middleware ${middleware.options.id} timed out after ${options.timeout}ms`,
              ),
            );
          }, options.timeout);
        }
      });

      const next = async (): Promise<MiddlewareResult> => ({ continue: true });
      const middlewarePromise = middleware.fn(context, next);

      const result = await Promise.race([middlewarePromise, timeoutPromise]);

      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      return {
        ...result,
        executionTime: performance.now() - startTime,
      };
    } catch (error) {
      return {
        continue: false,
        error: error instanceof Error ? error : new Error(String(error)),
        executionTime: performance.now() - startTime,
      };
    }
  }

  private emit(
    event: ChainEvent,
    data: {
      middleware?: Middleware<T>;
      context: T;
      error?: Error;
      executionTime?: number;
    },
  ): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.forEach((listener) => {
        try {
          listener(event, data);
        } catch (err) {
          console.error(`Error in event listener for ${event}:`, err);
        }
      });
    }
  }
}

/**
 * Factory function to create a new middleware chain
 * @returns New MiddlewareChain instance
 */
export function createMiddlewareChain<
  T extends MiddlewareContext = MiddlewareContext,
>(): MiddlewareChain<T> {
  return new MiddlewareChain<T>();
}
