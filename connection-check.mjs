import { execFile } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = path.dirname(fileURLToPath(import.meta.url));
const linked = JSON.parse(readFileSync(path.join(root, "supabase/.temp/linked-project.json"), "utf8"));
const projectRef = process.env.SUPABASE_PROJECT_REF || linked.ref;
const npmCli = process.env.npm_execpath;
const outputPath = path.join(root, "connection-check.txt");
const lines = [];

function log(message) {
  lines.push(message);
  console.log(message);
}

async function main() {
  if (!/^[a-z0-9]{10,30}$/i.test(projectRef)) throw new Error("The Supabase project ref is invalid.");
  if (!npmCli) throw new Error("Run this check through npm so the Supabase CLI is available.");

  const started = Date.now();
  const { stdout } = await execFileAsync(process.execPath, [
    npmCli,
    "exec", "--", "supabase", "db", "query",
    `--remote=${projectRef}`,
    "--read-only",
    "--output-format", "json",
    "select 1 as database_ok;",
  ], {
    cwd: root,
    windowsHide: true,
    timeout: 10_000,
    killSignal: "SIGTERM",
    maxBuffer: 1024 * 1024,
  });

  const jsonStart = stdout.indexOf("{");
  if (jsonStart < 0) throw new Error("Supabase CLI returned no database result.");
  const result = JSON.parse(stdout.slice(jsonStart));
  if (result._tag === "Error" || result.error) throw new Error("The database health query failed.");
  log(`Database health: OK (one SELECT 1 query, ${Date.now() - started} ms).`);
}

try {
  await main();
} catch (error) {
  const timeout = error && typeof error === "object" && "killed" in error && Boolean(error.killed);
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "query failed";
  log(`Database health: unavailable (${timeout ? "10 second timeout" : code}).`);
  process.exitCode = 1;
} finally {
  writeFileSync(outputPath, lines.join("\n"), "utf8");
}
