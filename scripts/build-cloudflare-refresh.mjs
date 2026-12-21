import { spawnSync } from "node:child_process";

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Run this build through npm so the live-export requirement reaches child processes.");

const env = { ...process.env, POKESMITH_CATALOGUE_REQUIRE_LIVE: "1" };
delete env.POKESMITH_CATALOGUE_SOURCE;
const result = spawnSync(process.execPath, [npmCli, "run", "build:cloudflare:steps"], {
  stdio: "inherit",
  env,
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
