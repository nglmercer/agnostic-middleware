# Agnostic Middleware Library

🚀 **Framework-agnostic middleware system for TypeScript and JavaScript**

A powerful, flexible middleware library that works seamlessly in both Node.js and browser environments. Perfect for building modular, composable processing pipelines.

## ✨ Features

- **🔄 Framework Agnostic**: Works with any framework or vanilla JS/TS
- **🌐 Universal**: Runs in Node.js, Deno, Bun, and browsers
- **⚡ TypeScript First**: Full TypeScript support with excellent type inference
- **🔧 Runtime Flexible**: Add, remove, or replace middlewares at runtime
- **📊 Event-Driven**: Built-in event system for monitoring and debugging
- **🛡️ Error Handling**: Robust error handling with optional middleware support
- **⏱️ Performance Tracking**: Built-in timing and metrics
- **🎯 Priority Ordering**: Execute middlewares in a predictable order

## 📦 Installation

```bash
npm install agnostic-middleware
# or
yarn add agnostic-middleware
# or
pnpm add agnostic-middleware
# or
bun add agnostic-middleware
```

## 🚀 Quick Start

```typescript
import { createMiddlewareChain, middlewares } from 'agnostic-middleware';

// Define your context interface
interface AppContext {
  user?: { id: string; role: string };
  request: { method: string; path: string };
  response?: any;
}

// Create a middleware chain
const chain = createMiddlewareChain<AppContext>();

// Add middlewares
chain
  .use(middlewares.logger('APP'), { id: 'logger' })
  .use(async (ctx, next) => {
    // Authentication logic
    if (!ctx.user) {
      return { continue: false, error: new Error('Unauthorized') };
    }
    return next();
  }, { id: 'auth', priority: 10 })
  .use(middlewares.validator(
    ctx => ctx.request.method && ctx.request.path,
    'Invalid request'
  ), { id: 'validator' })
  .use(async (ctx, next) => {
    // Your business logic
    ctx.response = { message: 'Hello, World!' };
    return next();
  }, { id: 'handler' });

// Execute the chain
const result = await chain.execute({
  user: { id: '123', role: 'user' },
  request: { method: 'GET', path: '/api/hello' }
});

console.log(result);
```

## 📚 API Reference

### Core Types

```typescript
// Middleware function signature
type MiddlewareFunction<T> = (
  context: T,
  next: () => Promise<MiddlewareResult>
) => Promise<MiddlewareResult>;

// Middleware execution result
interface MiddlewareResult {
  continue: boolean;    // Continue to next middleware?
  data?: any;          // Optional data to merge
  error?: Error;       // Optional error
}

// Chain execution result
interface ChainResult {
  context: T;          // Final context
  success: boolean;     // Success status
  error?: Error;       // Error if failed
  executedCount: number; // Number executed
  executionTime: number; // Total time in ms
}
```

### MiddlewareChain Class

#### Methods

```typescript
// Add middleware
.use(fn: MiddlewareFunction, options?: MiddlewareOptions): this

// Remove middleware by ID
.remove(id: string): this

// Replace existing middleware
.replace(id: string, fn: MiddlewareFunction, options?: MiddlewareOptions): this

// Get all middlewares
.getMiddlewares(): Middleware[]

// Get middlewares by tag
.getByTag(tag: string): Middleware[]

// Clear all middlewares
.clear(): this

// Execute the chain
.execute(context: T, options?: ChainOptions): Promise<ChainResult>

// Event listeners
.on(event: ChainEvent, listener: EventListener): this
.off(event: ChainEvent, listener: EventListener): this

// Clone the chain
.clone(): MiddlewareChain<T>
```

#### Options

```typescript
interface MiddlewareOptions {
  id?: string;           // Unique identifier
  priority?: number;      // Execution priority (higher = earlier)
  optional?: boolean;     // Continue on error?
  tags?: string[];        // Tags for grouping
}

interface ChainOptions {
  throwOnError?: boolean;  // Throw errors instead of returning?
  maxExecutions?: number;  // Max middlewares to execute
  timeout?: number;       // Timeout per middleware (ms)
}
```

## 🔧 Built-in Middlewares

The library includes several useful middleware factories:

### Logger Middleware

```typescript
chain.use(middlewares.logger('PREFIX'), { id: 'logger' });
```

### Timer Middleware

```typescript
chain.use(middlewares.timer('operation-name'), { id: 'timer' });
```

### Validator Middleware

```typescript
chain.use(middlewares.validator(
  (ctx) => ctx.user?.id !== undefined,
  'User ID required'
), { id: 'validator' });
```

### Transformer Middleware

```typescript
chain.use(middlewares.transformer((ctx) => ({
  timestamp: Date.now(),
  userId: ctx.user?.id
})), { id: 'transformer' });
```

### Conditional Middleware

```typescript
chain.use(middlewares.conditional(
  (ctx) => ctx.user?.role === 'admin',
  adminMiddleware
), { id: 'admin-check' });
```

### Rate Limiter Middleware

```typescript
chain.use(middlewares.rateLimiter(
  100,        // max requests
  60000,      // window (ms)
  (ctx) => ctx.user?.id || 'anonymous'  // key extractor
), { id: 'rate-limiter' });
```

## 🎯 Use Cases

### HTTP Request/Response Processing

```typescript
interface HttpContext {
  request: IncomingMessage;
  response: ServerResponse;
  user?: User;
}

const server = createServer(async (req, res) => {
  const chain = createMiddlewareChain<HttpContext>()
    .use(corsMiddleware)
    .use(authMiddleware)
    .use(rateLimitMiddleware)
    .use(routerMiddleware);

  await chain.execute({ request: req, response: res });
});
```

### Data Processing Pipeline

```typescript
interface ProcessingContext {
  data: any;
  metadata: Record<string, any>;
}

const pipeline = createMiddlewareChain<ProcessingContext>()
  .use(validationMiddleware)
  .use(transformationMiddleware)
  .use(enrichmentMiddleware)
  .use(persistenceMiddleware);

const result = await pipeline.execute({
  data: rawData,
  metadata: {}
});
```

### Frontend Route Guards

```typescript
interface RouteContext {
  route: string;
  user?: User;
  permissions: string[];
}

const router = createMiddlewareChain<RouteContext>()
  .use(middlewares.conditional(
    ctx => ctx.route.startsWith('/admin'),
    adminOnlyMiddleware
  ))
  .use(authRequiredMiddleware)
  .use(permissionCheckMiddleware);
```

## 🔄 Runtime Middleware Management

One of the key features is the ability to modify middlewares at runtime:

```typescript
const chain = createMiddlewareChain();

// Add middlewares dynamically
chain.addCustomMiddleware = (feature) => {
  chain.use(async (ctx, next) => {
    ctx.features = ctx.features || {};
    ctx.features[feature] = true;
    return next();
  }, { id: `feature-${feature}` });
};

// Replace middlewares based on configuration
if (config.experimental) {
  chain.replace('auth', experimentalAuthMiddleware);
}

// Remove middlewares conditionally
if (!config.logging) {
  chain.remove('logger');
}
```

## 📊 Events

Listen to middleware execution events:

```typescript
chain
  .on('chain:start', (event, data) => {
    console.log('🚀 Chain started');
  })
  .on('middleware:start', (event, data) => {
    console.log(`⚡ ${data.middleware.options.id} starting`);
  })
  .on('middleware:error', (event, data) => {
    console.error(`❌ ${data.middleware.options.id} failed:`, data.error);
  })
  .on('chain:end', (event, data) => {
    console.log(`🏁 Chain completed in ${data.executionTime}ms`);
  });
```

## 🧪 Testing

The library is fully tested with Bun Test:

```bash
# Run all tests
bun test

# Run with coverage
bun test --coverage

# Watch mode
bun test --watch
```

## 🌍 Browser Usage

The library works perfectly in the browser:

```html
<script type="module">
  import { createMiddlewareChain } from './node_modules/agnostic-middleware/dist/index.js';

  const chain = createMiddlewareChain()
    .use(middleware1)
    .use(middleware2);

  // Use in your frontend app
  const result = await chain.execute(context);
</script>
```

Check out `examples/browser-example.html` for a complete interactive demo.

## 🏗️ Examples

The repository includes several examples:

- **`basic-usage.ts`** - Core functionality demonstration
- **`web-server-example.ts`** - HTTP server with middleware
- **`browser-example.html`** - Interactive browser demo

Run the examples:

```bash
# Basic usage
bun run examples/basic-usage.ts

# Web server
bun run examples/web-server-example.ts

# Browser example - open in your browser
open examples/browser-example.html
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

**Made with ❤️ for the JavaScript ecosystem**
