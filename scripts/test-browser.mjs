// Builds for a subpath and runs the browser test. Works the same on every system.
import { execSync } from "node:child_process";
const run = (command, env = {}) => execSync(command, { stdio: "inherit", env: { ...process.env, ...env } });
run("npm run build", { BASE_PATH: "/LinkNest/" });
run("node tests/browser.mjs");
