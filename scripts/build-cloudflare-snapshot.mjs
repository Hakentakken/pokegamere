import { spawnSync } from "node:child_process";

const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error("Run this build through npm so the snapshot mode reaches child processes.");

const result = spawnSync(process.execPath, [npmCli, "run", "build:cloudflare:steps"], {
  stdio: "inherit",
  env: { ...process.env, POKESMITH_CATALOGUE_SOURCE: "snapshot" },
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
