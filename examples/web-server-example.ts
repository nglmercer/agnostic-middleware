/**
 * Web Server Example
 * Demonstrates how to use the agnostic middleware library with an HTTP server
 */

import { createMiddlewareChain, middlewares } from "../src/index.js";
import { createServer, IncomingMessage, ServerResponse } from "http";

// Define the context interface for our web server
interface RequestContext {
  request: IncomingMessage;
  response: ServerResponse;
  params: Record<string, string>;
  query: Record<string, string>;
  body?: any;
  user?: { id: string; email: string; role: string };
  metadata: Record<string, any>;
}

// Simple HTTP server with middleware support
class MiddlewareServer {
  private chain: ReturnType<typeof createMiddlewareChain<RequestContext>>;
  private server: any;

  constructor() {
    this.chain = createMiddlewareChain<RequestContext>();
    this.setupMiddlewares();
    this.server = createServer(this.handleRequest.bind(this));
  }

  private setupMiddlewares() {
    // Request parsing middleware
    this.chain.use(
      async (ctx, next) => {
        ctx.params = {};
        ctx.query = {};
        ctx.metadata = {};

        // Parse query string
        const url = ctx.request.url || "";
        const [pathname, queryString] = url.split("?");

        if (queryString) {
          const params = new URLSearchParams(queryString);
          params.forEach((value, key) => {
            ctx.query[key] = value;
          });
        }

        ctx.metadata.path = pathname;
        return next();
      },
      {
        id: "request-parser",
        priority: 20,
      },
    );

    // CORS middleware
    this.chain.use(
      async (ctx, next) => {
        ctx.response.setHeader("Access-Control-Allow-Origin", "*");
        ctx.response.setHeader(
          "Access-Control-Allow-Methods",
          "GET, POST, PUT, DELETE, OPTIONS",
        );
        ctx.response.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization",
        );

        if (ctx.request.method === "OPTIONS") {
          ctx.response.writeHead(200);
          ctx.response.end();
          return { continue: false };
        }

        return next();
      },
      {
        id: "cors-middleware",
        priority: 15,
      },
    );

    // Request logger
    this.chain.use(
      async (ctx, next) => {
        const start = Date.now();
        const method = ctx.request.method;
        const url = ctx.request.url;

        console.log(`${method} ${url} - Processing...`);

        const result = await next();

        const duration = Date.now() - start;
        const statusCode = ctx.response.statusCode || 200;
        console.log(`${method} ${url} - ${statusCode} (${duration}ms)`);

        return result;
      },
      {
        id: "request-logger",
        priority: 10,
      },
    );

    // Authentication middleware
    this.chain.use(
      async (ctx, next) => {
        const authHeader = ctx.request.headers["authorization"];

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          ctx.response.writeHead(401, { "Content-Type": "application/json" });
          ctx.response.end(
            JSON.stringify({
              error: "Missing or invalid authorization header",
            }),
          );
          return { continue: false };
        }

        // Mock token validation
        const token = authHeader.substring(7);
        if (token === "admin-token") {
          ctx.user = {
            id: "admin-1",
            email: "admin@example.com",
            role: "admin",
          };
        } else if (token === "user-token") {
          ctx.user = { id: "user-1", email: "user@example.com", role: "user" };
        } else {
          ctx.response.writeHead(401, { "Content-Type": "application/json" });
          ctx.response.end(JSON.stringify({ error: "Invalid token" }));
          return { continue: false };
        }

        ctx.metadata.user = ctx.user;
        return next();
      },
      {
        id: "auth-middleware",
        priority: 8,
        tags: ["auth", "security"],
      },
    );

    // Rate limiting middleware
    const rateLimitMap = new Map<
      string,
      { count: number; resetTime: number }
    >();

    this.chain.use(
      async (ctx, next) => {
        const clientIP = ctx.request.socket.remoteAddress || "unknown";
        const now = Date.now();
        const windowMs = 60000; // 1 minute
        const maxRequests = 100;

        let clientData = rateLimitMap.get(clientIP);

        if (!clientData || now > clientData.resetTime) {
          clientData = { count: 1, resetTime: now + windowMs };
          rateLimitMap.set(clientIP, clientData);
        } else {
          clientData.count++;
        }

        if (clientData.count > maxRequests) {
          ctx.response.writeHead(429, {
            "Content-Type": "application/json",
            "X-RateLimit-Limit": maxRequests.toString(),
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": clientData.resetTime.toString(),
          });
          ctx.response.end(
            JSON.stringify({
              error: "Rate limit exceeded",
              retryAfter: Math.ceil((clientData.resetTime - now) / 1000),
            }),
          );
          return { continue: false };
        }

        // Add rate limit headers
        ctx.response.setHeader("X-RateLimit-Limit", maxRequests.toString());
        ctx.response.setHeader(
          "X-RateLimit-Remaining",
          (maxRequests - clientData.count).toString(),
        );
        ctx.response.setHeader(
          "X-RateLimit-Reset",
          clientData.resetTime.toString(),
        );

        return next();
      },
      {
        id: "rate-limiter",
        priority: 5,
        tags: ["security"],
      },
    );

    // Body parsing middleware
    this.chain.use(
      async (ctx, next) => {
        if (ctx.request.method === "POST" || ctx.request.method === "PUT") {
          const body = await this.parseRequestBody(ctx.request);
          try {
            ctx.body = JSON.parse(body);
          } catch {
            ctx.body = body;
          }
        }

        return next();
      },
      {
        id: "body-parser",
        priority: 3,
      },
    );

    // Route handling middleware
    this.chain.use(
      async (ctx, next) => {
        const path = ctx.metadata.path;
        const method = ctx.request.method;

        // Route handlers
        if (path === "/api/health" && method === "GET") {
          ctx.response.writeHead(200, { "Content-Type": "application/json" });
          ctx.response.end(
            JSON.stringify({
              status: "healthy",
              timestamp: new Date().toISOString(),
              user: ctx.user,
            }),
          );
          return { continue: false };
        }

        if (path === "/api/user" && method === "GET") {
          ctx.response.writeHead(200, { "Content-Type": "application/json" });
          ctx.response.end(
            JSON.stringify({
              user: ctx.user,
              query: ctx.query,
            }),
          );
          return { continue: false };
        }

        if (path === "/api/admin" && method === "GET") {
          if (ctx.user?.role !== "admin") {
            ctx.response.writeHead(403, { "Content-Type": "application/json" });
            ctx.response.end(
              JSON.stringify({ error: "Admin access required" }),
            );
            return { continue: false };
          }

          ctx.response.writeHead(200, { "Content-Type": "application/json" });
          ctx.response.end(
            JSON.stringify({
              message: "Admin access granted",
              user: ctx.user,
              serverTime: new Date().toISOString(),
            }),
          );
          return { continue: false };
        }

        if (path === "/api/echo" && method === "POST") {
          ctx.response.writeHead(200, { "Content-Type": "application/json" });
          ctx.response.end(
            JSON.stringify({
              echo: ctx.body,
              user: ctx.user,
              timestamp: new Date().toISOString(),
            }),
          );
          return { continue: false };
        }

        // 404 handler
        ctx.response.writeHead(404, { "Content-Type": "application/json" });
        ctx.response.end(
          JSON.stringify({
            error: "Not Found",
            path: path,
            method: method,
          }),
        );

        return { continue: false };
      },
      {
        id: "router",
        priority: 1,
        tags: ["routing"],
      },
    );
  }

  private parseRequestBody(request: IncomingMessage): Promise<string> {
    return new Promise((resolve) => {
      let body = "";
      request.on("data", (chunk) => {
        body += chunk.toString();
      });
      request.on("end", () => {
        resolve(body);
      });
    });
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse) {
    const context: RequestContext = {
      request: req,
      response: res,
      params: {},
      query: {},
      metadata: {},
    };

    try {
      await this.chain.execute(context, { throwOnError: false });
    } catch (error) {
      console.error("Request handling error:", error);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Internal Server Error" }));
      }
    }
  }

  start(port: number = 3000) {
    this.server.listen(port, () => {
      console.log(`🚀 Server running on http://localhost:${port}`);
      console.log("\nAvailable endpoints:");
      console.log("  GET  /api/health    - Health check (no auth required)");
      console.log("  GET  /api/user      - Get user info (auth required)");
      console.log(
        "  GET  /api/admin     - Admin endpoint (admin auth required)",
      );
      console.log("  POST /api/echo      - Echo request body (auth required)");
      console.log("\nAuth tokens for testing:");
      console.log("  User:  Bearer user-token");
      console.log("  Admin: Bearer admin-token");
      console.log("\nExample requests:");
      console.log(
        '  curl -H "Authorization: Bearer user-token" http://localhost:3000/api/user',
      );
      console.log(
        '  curl -X POST -H "Authorization: Bearer user-token" -H "Content-Type: application/json" -d \'{"message": "hello"}\' http://localhost:3000/api/echo',
      );
    });
  }

  stop() {
    this.server.close();
  }

  // Runtime middleware management
  addMiddleware(fn: any, options: any) {
    this.chain.use(fn, options);
  }

  removeMiddleware(id: string) {
    this.chain.remove(id);
  }

  getMiddlewareStats() {
    const middlewares = this.chain.getMiddlewares();
    return {
      total: middlewares.length,
      byTag: middlewares.reduce(
        (acc, m) => {
          m.options.tags?.forEach((tag) => {
            acc[tag] = (acc[tag] || 0) + 1;
          });
          return acc;
        },
        {} as Record<string, number>,
      ),
    };
  }
}

// Example usage
async function runServerExample() {
  const server = new MiddlewareServer();

  // Add a custom middleware at runtime
  server.addMiddleware(
    async (ctx, next) => {
      ctx.metadata.customMiddleware = true;
      console.log("🔧 Custom middleware executed");
      return next();
    },
    { id: "custom-runtime", priority: 7, tags: ["custom"] },
  );

  console.log("\n📊 Middleware Statistics:");
  console.log(JSON.stringify(server.getMiddlewareStats(), null, 2));

  // Start the server
  server.start(3000);

  // Demonstrate runtime middleware modification
  setTimeout(() => {
    console.log("\n🔄 Removing CORS middleware...");
    server.removeMiddleware("cors-middleware");
    console.log("📊 Updated Statistics:");
    console.log(JSON.stringify(server.getMiddlewareStats(), null, 2));
  }, 5000);
  // Graceful shutdown
  process.on("SIGINT", () => {
    console.log("\n🛑 Shutting down server...");
    server.stop();
    process.exit(0);
  });
}

// Export for module usage
export { MiddlewareServer, RequestContext, runServerExample };

// Run server if this file is executed directly
// Run server if this file is executed directly
if (typeof require !== "undefined" && require.main === module) {
  runServerExample().catch(console.error);
}
