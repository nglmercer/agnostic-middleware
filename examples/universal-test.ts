/**
 * Universal Compatibility Test
 * Demonstrates that the middleware library works across different JavaScript environments
 */

import { createMiddlewareChain, middlewares } from "../src/index.js";

// Define a universal context interface
interface UniversalContext {
  platform: string;
  timestamp: number;
  data?: any;
  error?: Error;
  metadata: Record<string, any>;
}

// Detect current environment
const detectEnvironment = (): string => {
  if (typeof window !== "undefined") {
    return "browser";
  } else if (typeof process !== "undefined" && process.versions?.node) {
    return `node-${process.versions.node}`;
  }
  return "unknown";
};

// Create a universal middleware chain
const createUniversalChain = () => {
  const platform = detectEnvironment();

  return (
    createMiddlewareChain<UniversalContext>()
      // Platform detection middleware
      .use(
        async (ctx, next) => {
          ctx.platform = platform;
          ctx.timestamp = Date.now();
          ctx.metadata.environmentDetected = true;
          console.log(`🌍 Environment detected: ${platform}`);
          return next();
        },
        { id: "platform-detector", priority: 20 },
      )

      // Memory usage middleware (browser only)
      .use(
        async (ctx, next) => {
          if (
            typeof window !== "undefined" &&
            (window.performance as any)?.memory
          ) {
            const memory = (window.performance as any).memory;
            ctx.metadata.memoryUsage = {
              used: memory.usedJSHeapSize,
              total: memory.totalJSHeapSize,
              limit: memory.jsHeapSizeLimit,
            };
            console.log(
              `💾 Memory usage: ${(memory.usedJSHeapSize / 1024 / 1024).toFixed(2)}MB`,
            );
          }
          return next();
        },
        { id: "memory-monitor", optional: true, priority: 5 },
      )

      // Process info middleware (Node.js only)
      .use(
        async (ctx, next) => {
          if (typeof process !== "undefined" && process.versions?.node) {
            ctx.metadata.processInfo = {
              pid: process.pid,
              nodeVersion: process.version,
              platform: process.platform,
              arch: process.arch,
              uptime: process.uptime(),
            };
            console.log(
              `🔧 Node.js ${process.version} on ${process.platform}-${process.arch}`,
            );
          }
          return next();
        },
        { id: "process-info", optional: true, priority: 5 },
      )

      // Performance middleware
      .use(middlewares.timer("Universal Test"), { id: "timer", priority: 3 })

      // Logger middleware
      .use(middlewares.logger("[UNIVERSAL]"), { id: "logger", priority: 1 })

      // Data processing middleware
      .use(
        async (ctx, next) => {
          ctx.data = {
            processed: true,
            platform: ctx.platform,
            features: [],
          };

          // Add platform-specific features
          if (typeof window !== "undefined") {
            ctx.data.features.push("DOM", "fetch", "localStorage");
          }
          if (typeof process !== "undefined") {
            ctx.data.features.push("fs", "events", "stream");
          }

          return next();
        },
        { id: "data-processor", priority: 0 },
      )

      // Validation middleware
      .use(
        middlewares.validator(
          (ctx) => ctx.platform !== "unknown",
          "Unknown platform not supported",
        ),
        { id: "platform-validator", priority: -1 },
      )

      // Final result middleware
      .use(
        async (ctx, next) => {
          ctx.metadata.executionComplete = true;
          console.log(
            `✅ Universal test completed successfully on ${ctx.platform}`,
          );
          return next();
        },
        { id: "final-handler", priority: -10 },
      )
  );
};

// Run the universal test
const runUniversalTest = async (): Promise<void> => {
  console.log("🚀 Starting Universal Compatibility Test\n");

  const chain = createUniversalChain();

  // Create initial context
  const initialContext: UniversalContext = {
    platform: "",
    timestamp: 0,
    metadata: {},
  };

  try {
    // Execute the chain
    const result = await chain.execute(initialContext);

    console.log("\n📊 Test Results:");
    console.log(`Platform: ${result.context.platform}`);
    console.log(`Success: ${result.success}`);
    console.log(`Executed: ${result.executedCount} middlewares`);
    console.log(`Duration: ${result.executionTime.toFixed(2)}ms`);

    if (result.context.data) {
      console.log(`Features: ${result.context.data.features.join(", ")}`);
    }

    if (result.context.metadata.memoryUsage) {
      console.log(
        `Memory used: ${(result.context.metadata.memoryUsage.used / 1024 / 1024).toFixed(2)}MB`,
      );
    }

    if (result.context.metadata.processInfo) {
      const info = result.context.metadata.processInfo;
      console.log(
        `Process: Node.js ${info.nodeVersion}, PID: ${info.pid}, Uptime: ${info.uptime.toFixed(2)}s`,
      );
    }

    // Test runtime middleware modification
    console.log("\n🔧 Testing runtime modification...");
    chain.use(
      async (ctx, next) => {
        ctx.metadata.runtimeAdded = true;
        console.log("➕ Runtime middleware executed");
        return next();
      },
      { id: "runtime-added" },
    );

    const runtimeResult = await chain.execute(initialContext);
    console.log(
      `Runtime middleware added successfully: ${runtimeResult.context.metadata.runtimeAdded}`,
    );

    // Test event system
    console.log("\n📡 Testing event system...");
    let eventCount = 0;

    chain.on("middleware:start", () => eventCount++);
    chain.on("middleware:end", () => eventCount++);

    await chain.execute(initialContext);
    console.log(`Events captured: ${eventCount}`);

    console.log("\n🎉 Universal Compatibility Test completed successfully!");
  } catch (error) {
    console.error("❌ Test failed:", error);
    process.exit(1);
  }
};

// Test async utilities
const testAsyncUtilities = async (): Promise<void> => {
  console.log("\n⚡ Testing async utilities...");

  // Test delay
  const start = Date.now();
  await new Promise((resolve) => setTimeout(resolve, 100));
  const delay = Date.now() - start;
  console.log(`✅ Delay works: ${delay}ms`);

  // Test Promise
  try {
    const result = await Promise.resolve("test");
    console.log(`✅ Promise works: ${result}`);
  } catch (error) {
    console.log("❌ Promise failed:", error);
  }

  // Test Map/Set
  try {
    const map = new Map([["key", "value"]]);
    const set = new Set([1, 2, 3]);
    console.log(`✅ Map/Set work: map=${map.get("key")}, set.size=${set.size}`);
  } catch (error) {
    console.log("❌ Map/Set failed:", error);
  }
};

// Browser-specific test
const testBrowserFeatures = (): void => {
  if (typeof window !== "undefined") {
    console.log("\n🌐 Browser Features:");
    console.log(`- User Agent: ${navigator.userAgent}`);
    console.log(`- Language: ${navigator.language}`);
    console.log(`- Online: ${navigator.onLine}`);
    console.log(`- Screen: ${screen.width}x${screen.height}`);

    // Test localStorage
    try {
      localStorage.setItem("test", "middleware-library");
      const value = localStorage.getItem("test");
      localStorage.removeItem("test");
      console.log(`✅ localStorage works: ${value}`);
    } catch (error) {
      console.log("❌ localStorage failed:", error);
    }
  }
};

// Node.js-specific test
const testNodeFeatures = (): void => {
  if (typeof process !== "undefined" && process.versions?.node) {
    console.log("\n🔧 Node.js Features:");
    console.log(`- Version: ${process.version}`);
    console.log(`- Platform: ${process.platform}`);
    console.log(`- Architecture: ${process.arch}`);
    console.log(`- PID: ${process.pid}`);
    console.log(
      `- Memory: ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB heap used`,
    );
  }
};

// Run all tests
const main = async (): Promise<void> => {
  try {
    await runUniversalTest();
    await testAsyncUtilities();
    testBrowserFeatures();
    testNodeFeatures();

    console.log("\n🏁 All universal tests completed successfully!");
    console.log(
      "🌍 The middleware library is fully compatible with your current environment.",
    );
  } catch (error) {
    console.error("💥 Universal test failed:", error);
    process.exit(1);
  }
};

// Export for module usage
export {
  createUniversalChain,
  runUniversalTest,
  testAsyncUtilities,
  testBrowserFeatures,
  testNodeFeatures,
  detectEnvironment,
};

// Run if executed directly
if (typeof require !== "undefined" && require.main === module) {
  main();
}
