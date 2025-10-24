/**
 * Core types for the agnostic middleware library
 */

/**
 * Context object that flows through the middleware chain
 * Can be extended with custom properties
 */
export interface MiddlewareContext {
  [key: string]: any;
}

/**
 * Result of a middleware execution
 */
export interface MiddlewareResult {
  /**
   * Whether to continue to the next middleware
   */
  continue: boolean;
  /**
   * Optional data to pass to the next middleware
   */
  data?: any;
  /**
   * Optional error to stop the chain
   */
  error?: Error;
}

/**
 * Middleware function signature
 * @param context - The context object flowing through the chain
 * @param next - Function to call the next middleware
 * @returns Promise<MiddlewareResult> - Result of the middleware execution
 */
export type MiddlewareFunction<
  T extends MiddlewareContext = MiddlewareContext,
> = (
  context: T,
  next: () => Promise<MiddlewareResult>,
) => Promise<MiddlewareResult>;

/**
 * Middleware configuration options
 */
export interface MiddlewareOptions {
  /**
   * Unique identifier for the middleware
   */
  id?: string;
  /**
   * Optional priority for ordering (higher = executed first)
   */
  priority?: number;
  /**
   * Whether this middleware can be bypassed
   */
  optional?: boolean;
  /**
   * Tags for grouping and filtering middlewares
   */
  tags?: string[];
}

/**
 * Middleware wrapper with metadata
 */
export interface Middleware<T extends MiddlewareContext = MiddlewareContext> {
  /**
   * The middleware function
   */
  fn: MiddlewareFunction<T>;
  /**
   * Configuration options
   */
  options: MiddlewareOptions;
}

/**
 * Chain execution options
 */
export interface ChainOptions {
  /**
   * Whether to throw errors or return them in the result
   * @default false
   */
  throwOnError?: boolean;
  /**
   * Maximum number of middlewares to execute
   */
  maxExecutions?: number;
  /**
   * Timeout in milliseconds for each middleware
   */
  timeout?: number;
}

/**
 * Result of executing the middleware chain
 */
export interface ChainResult {
  /**
   * Final context after chain execution
   */
  context: MiddlewareContext;
  /**
   * Whether the chain completed successfully
   */
  success: boolean;
  /**
   * Error if chain failed
   */
  error?: Error;
  /**
   * Number of middlewares executed
   */
  executedCount: number;
  /**
   * Execution time in milliseconds
   */
  executionTime: number;
}

/**
 * Events that can be emitted by the middleware chain
 */
export type ChainEvent =
  | "middleware:start"
  | "middleware:end"
  | "middleware:error"
  | "chain:start"
  | "chain:end"
  | "chain:error";

/**
 * Event listener function
 */
export type EventListener<T extends MiddlewareContext = MiddlewareContext> = (
  event: ChainEvent,
  data: {
    middleware?: Middleware<T>;
    context: T;
    error?: Error;
    executionTime?: number;
  },
) => void;
