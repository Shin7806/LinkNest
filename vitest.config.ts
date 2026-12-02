import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: { include: ["tests/*.test.tsx"], setupFiles: ["./tests/ui-setup.mjs"], environment: "node", testTimeout: 30000 },
});
