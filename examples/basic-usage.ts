/**
 * Basic Usage Example
 * Demonstrates the core functionality of the agnostic middleware library
 */

import { createMiddlewareChain, middlewares } from "../src/index.js";
import type { TestContext } from "../tests/setup";

// Define a custom context interface for our application
interface AppContext {
  user?: { id: string; role: string };
  request: { method: string; path: string; headers: Record<string, string> };
  response?: { status: number; body: any };
  metadata: Record<string, any>;
}

async function basicUsageExample() {
  console.log("=== Basic Usage Example ===\n");

  // Create a new middleware chain
  const chain = createMiddlewareChain<AppContext>();

  // 1. Add a request logger middleware
  chain.use(middlewares.logger("[REQUEST]"), {
    id: "request-logger",
    tags: ["logging"],
  });

  // 2. Add an authentication middleware
  chain.use(
    async (context, next) => {
      console.log("🔐 Checking authentication...");

      // Simulate auth check - in real app, this would verify tokens, etc.
      const authHeader = context.request.headers["authorization"];
      if (!authHeader) {
        return {
          continue: false,
          error: new Error("Missing authorization header"),
        };
      }

      // Mock user extraction
      context.user = { id: "user-123", role: "user" };
      console.log(`✅ Authenticated user: ${context.user.id}`);

      return next();
    },
    {
      id: "auth-middleware",
      priority: 10, // High priority - runs early
      tags: ["auth", "security"],
    },
  );

  // 3. Add a role-based access control middleware
  chain.use(
    async (context, next) => {
      console.log("🛡️ Checking authorization...");

      if (!context.user) {
        return {
          continue: false,
          error: new Error("User not authenticated"),
        };
      }

      // Only allow admin users to access /admin routes
      if (
        context.request.path.startsWith("/admin") &&
        context.user.role !== "admin"
      ) {
        return {
          continue: false,
          error: new Error("Insufficient permissions"),
        };
      }

      console.log(
        `✅ Authorized ${context.user.role} for ${context.request.path}`,
      );
      return next();
    },
    {
      id: "rbac-middleware",
      priority: 9, // Runs after auth
      tags: ["auth", "security"],
    },
  );

  // 5. Add a request timer
  chain.use(middlewares.timer("Request Processing"), {
    id: "timer-middleware",
    tags: ["metrics"],
  });

  // 6. Add a response transformer
  chain.use(
    async (context, next) => {
      console.log("🔄 Processing request...");

      // Simulate some processing
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Create a response
      context.response = {
        status: 200,
        body: {
          message: "Success",
          user: context.user?.id,
          path: context.request.path,
          timestamp: new Date().toISOString(),
        },
      };

      const result = await next();

      // Add response metadata
      return {
        ...result,
        data: {
          responseTime: Date.now(),
        },
      };
    },
    {
      id: "response-handler",
      tags: ["processing"],
    },
  );

  // Test the middleware chain with different scenarios
  await testScenario(chain, "Successful Request", {
    method: "GET",
    path: "/api/users",
    headers: { authorization: "Bearer token123" },
  });

  await testScenario(chain, "Missing Auth Header", {
    method: "GET",
    path: "/api/users",
    headers: {},
  });

  await testScenario(chain, "Insufficient Permissions", {
    method: "GET",
    path: "/admin/dashboard",
    headers: { authorization: "Bearer token123" },
  });
}

async function testScenario(
  chain: any,
  scenarioName: string,
  request: AppContext["request"],
) {
  console.log(`\n--- ${scenarioName} ---`);

  const initialContext: AppContext = {
    request,
    metadata: {},
  };

  try {
    const result = await chain.execute(initialContext, { throwOnError: false });

    console.log(`Result: ${result.success ? "✅ Success" : "❌ Failed"}`);
    console.log(`Executed: ${result.executedCount} middlewares`);
    console.log(`Time: ${result.executionTime.toFixed(2)}ms`);

    if (result.error) {
      console.log(`Error: ${result.error.message}`);
    }

    if (result.response) {
      console.log(`Response Status: ${result.response.status}`);
      console.log(
        `Response Body:`,
        JSON.stringify(result.response.body, null, 2),
      );
    }
  } catch (error) {
    console.log(`❌ Unexpected error:`, error);
  }
}

// Runtime middleware modification example
async function runtimeModificationExample() {
  console.log("\n=== Runtime Middleware Modification Example ===\n");

  const chain = createMiddlewareChain<AppContext>();

  // Add initial middlewares
  chain.use(middlewares.logger("[INITIAL]"), { id: "initial-logger" });
  chain.use(
    async (ctx, next) => {
      ctx.metadata.initial = true;
      return next();
    },
    { id: "initial-processor" },
  );

  console.log(
    "Initial middlewares:",
    chain.getMiddlewares().map((m) => m.options.id),
  );

  // Test initial chain
  const result = await chain.execute({
    request: { method: "GET", path: "/test", headers: {} },
    metadata: {},
  });
  console.log("Initial result:", result.context.metadata);

  // Add new middleware at runtime
  console.log("\n🔄 Adding new middleware at runtime...");
  chain.use(
    async (ctx, next) => {
      ctx.metadata.runtime = true;
      return next();
    },
    { id: "runtime-added", priority: 5 },
  );

  // Test with runtime-added middleware
  const resultWithRuntime = await chain.execute({
    request: { method: "GET", path: "/test", headers: {} },
    metadata: {},
  });
  console.log(
    "After adding runtime middleware:",
    resultWithRuntime.context.metadata,
  );

  // Replace existing middleware
  console.log("\n🔄 Replacing existing middleware...");
  chain.replace("initial-processor", async (ctx, next) => {
    ctx.metadata.replaced = true;
    return next();
  });

  // Test with replaced middleware
  const resultWithReplacement = await chain.execute({
    request: { method: "GET", path: "/test", headers: {} },
    metadata: {},
  });
  console.log("After replacement:", resultWithReplacement.context.metadata);

  // Remove middleware
  console.log("\n🔄 Removing middleware...");
  chain.remove("initial-logger");

  // Test after removal
  const resultAfterRemoval = await chain.execute({
    request: { method: "GET", path: "/test", headers: {} },
    metadata: {},
  });
  console.log("After removal:", resultAfterRemoval.context.metadata);
  console.log(
    "Final middlewares:",
    chain.getMiddlewares().map((m) => m.options.id),
  );
}

// Event-driven middleware example
async function eventDrivenExample() {
  console.log("\n=== Event-Driven Middleware Example ===\n");

  const chain = createMiddlewareChain<AppContext>();

  // Set up event listeners
  chain.on("chain:start", (event, data) => {
    console.log("🚀 Chain started");
  });

  chain.on("middleware:start", (event, data) => {
    console.log(`⚡ Starting middleware: ${data.middleware?.options.id}`);
  });

  chain.on("middleware:end", (event, data) => {
    console.log(
      `✅ Completed middleware: ${data.middleware?.options.id} (${data.executionTime?.toFixed(2)}ms)`,
    );
  });

  chain.on("middleware:error", (event, data) => {
    console.log(
      `❌ Error in middleware: ${data.middleware?.options.id} - ${data.error?.message}`,
    );
  });

  chain.on("chain:end", (event, data) => {
    console.log(`🏁 Chain completed in ${data.executionTime?.toFixed(2)}ms`);
  });

  // Add some middlewares
  chain.use(
    async (ctx, next) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return next();
    },
    { id: "slow-middleware" },
  );

  chain.use(
    async (ctx, next) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return next();
    },
    { id: "fast-middleware" },
  );

  chain.use(
    async (ctx, next) => {
      throw new Error("Test error");
    },
    { id: "error-middleware", optional: true },
  );

  // Execute with events
  await chain.execute({
    request: { method: "GET", path: "/test", headers: {} },
    metadata: {},
  });
}

// Run all examples
async function runExamples() {
  try {
    await basicUsageExample();
    await runtimeModificationExample();
    await eventDrivenExample();

    console.log("\n🎉 All examples completed successfully!");
  } catch (error) {
    console.error("❌ Example failed:", error);
  }
}

// Export for potential use as module
export {
  basicUsageExample,
  runtimeModificationExample,
  eventDrivenExample,
  runExamples,
};

// Run examples if this file is executed directly
// Run examples if this file is executed directly
if (typeof require !== "undefined" && require.main === module) {
  runExamples();
}
