import { defineConfig } from "vitest/config";
import { testDatabaseEnv } from "./tests/test-db";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "lib/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    env: testDatabaseEnv(),
    pool: "forks",
    fileParallelism: false,
  },
});
