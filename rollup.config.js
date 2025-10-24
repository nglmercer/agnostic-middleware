import { defineConfig } from "rollup";
import typescript from "@rollup/plugin-typescript";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import terser from "@rollup/plugin-terser";
import filesize from "rollup-plugin-filesize";

export default defineConfig([
  // Main universal library builds (ESM and CJS) - Works in ALL environments
  {
    input: "src/index.ts",
    output: [
      {
        file: "dist/index.js",
        format: "es",
        sourcemap: true,
      },
      {
        file: "dist/index.cjs",
        format: "cjs",
        sourcemap: true,
        exports: "named",
      },
    ],
    plugins: [
      nodeResolve({
        preferBuiltins: false,
      }),
      commonjs(),
      typescript({
        tsconfig: "./tsconfig.json",
        declaration: true,
        declarationDir: "./dist",
        rootDir: "./src",
      }),
    ],
    external: [],
  },

  // CDN build (UMD format, minified) - Universal bundle for browser usage
  {
    input: "src/index.ts",
    output: {
      file: "dist/agnostic-middleware.min.js",
      format: "umd",
      name: "AgnosticMiddleware",
      sourcemap: true,
      banner: `/**
 * Agnostic Middleware Library v1.0.0
 * Framework-agnostic middleware system for Node.js and browser
 *
 * @license MIT
 * @author Agnostic Middleware Team
 * @copyright ${new Date().getFullYear()}
 *
 * Universal middleware library that works in any JavaScript runtime.
 * For browser-specific utilities, see: examples/browser-utilities/
 *
 * Visit: https://github.com/your-username/agnostic-middleware
 */`,
      footer: `
// Export core utilities for browser usage
if (typeof window !== 'undefined') {
  window.AgnosticMiddleware.createChain = window.AgnosticMiddleware.createMiddlewareChain;
}`,
    },
    plugins: [
      nodeResolve({
        preferBuiltins: false,
        browser: true,
      }),
      commonjs(),
      typescript({
        tsconfig: "./tsconfig.json",
        declaration: false,
        sourceMap: true,
        removeComments: true,
      }),
      terser({
        compress: {
          drop_console: false,
          drop_debugger: true,
          pure_funcs: ["console.log", "console.info"],
        },
        mangle: {
          reserved: [
            "AgnosticMiddleware",
            "createMiddlewareChain",
            "middlewares",
          ],
        },
        format: {
          comments: /^!/,
        },
      }),
      filesize({
        showMinifiedSize: false,
        showGzippedSize: true,
        showBrotliSize: true,
      }),
    ],
    external: [],
    treeshake: {
      moduleSideEffects: false,
      propertyReadSideEffects: false,
      tryCatchDeoptimization: false,
    },
  },
]);
