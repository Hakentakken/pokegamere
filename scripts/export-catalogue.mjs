import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describeCliError } from "./lib/cli-error.mjs";

const execFileAsync = promisify(execFile);

const allowProd = process.argv.includes("--allow-prod");
if (!allowProd) {
  console.error("FATAL: pass --allow-prod to export the production catalogue.");
  process.exit(1);
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(scriptDir, "..");
const publicDir = path.join(root, "public");
const dataDir = path.join(publicDir, "data");
const cataloguePath = path.join(dataDir, "catalogue.json");
const MIN_EXPECTED_HACKS = 50;
const DROP_TOLERANCE = 0.2;
const PETALBURG_DYNASTY_ID = "4c72466f-d55f-4231-b793-c364a1466f3f";
const PETALBURG_LEGACY_HOST = "https://petalburgdynasty.com/images/";
const PETALBURG_REPOSITORY = "https://raw.githubusercontent.com/mogawinch/Pokemon-Petalburg-Dynasty/main";
const PETALBURG_COVER = `${PETALBURG_REPOSITORY}/title.png`;
const PETALBURG_SCREENSHOTS = [
  "01-the-handover.png",
  "02-the-desk.png",
  "03-the-shop.png",
  "04-the-season.png",
  "05-the-standings.png",
  "06-the-leader-card.png",
  "07-a-challenger-arrives.png",
  "08-match-their-team.png",
  "09-the-battle.png",
  "10-the-guide.png",
].map((filename) => `${PETALBURG_REPOSITORY}/screenshots/${filename}`);

function readEnvFile(filePath) {
  if (!existsSync(filePath)) return {};
  // First occurrence wins (matching Vite's .env handling). Object.fromEntries
  // would let a later duplicate key silently override an earlier correct one,
  // which previously pointed exports at a misspelled Supabase project URL.
  const env = {};
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    if (!line.includes("=") || line.trim().startsWith("#")) continue;
    const separator = line.indexOf("=");
    const key = line.slice(0, separator).trim();
    if (!(key in env)) env[key] = line.slice(separator + 1).trim();
  }
  return env;
}

const localEnv = readEnvFile(path.join(root, ".env"));
const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || localEnv.SUPABASE_URL || localEnv.VITE_SUPABASE_URL;
const configuredProjectRef = process.env.SUPABASE_PROJECT_REF || localEnv.SUPABASE_PROJECT_REF;
if (!url && !configuredProjectRef) {
  console.error("FATAL: set SUPABASE_URL (or VITE_SUPABASE_URL) and log in with the Supabase CLI.");
  process.exit(1);
}

function extractFirstJsonObject(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {
      // Fall through to scan for the first balanced JSON object.
    }
  }
  const start = text.indexOf("{");
  if (start < 0) throw new Error("Supabase CLI did not return JSON.");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === "\"") {
        inString = false;
      }
      continue;
    }
    if (ch === "\"") {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error("Supabase CLI returned incomplete JSON.");
}

async function fetchCatalogueFromDatabase() {
  const projectRef = configuredProjectRef || new URL(url).hostname.split(".")[0];
  if (!/^[a-z0-9]{10,30}$/i.test(projectRef)) {
    throw new Error("Could not determine the Supabase project ref; set SUPABASE_PROJECT_REF explicitly.");
  }
  const queryPath = path.join(root, ".wrangler", "catalogue-export.sql");
  const query = `select jsonb_build_object(
    'hacks', coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at desc, h.id asc) from (
      select id, created_at, updated_at, title, author, base_game, platform, status, rating, cover_image, description,
        download_link, download_links, screenshots, features from public.hacks
    ) h), '[]'::jsonb),
    'cheats', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at desc, c.id asc) from (
      select id, created_at, title, game, code, description from public.cheats
    ) c), '[]'::jsonb),
    'emulators', coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc, e.id asc) from (
      select id, created_at, name, platform, description from public.emulators
    ) e), '[]'::jsonb),
    'topLists', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id asc) from (
      select id, slug, created_at, updated_at, is_published, title, description, cover_image, period_label, items
      from public.top_lists where is_published = true
    ) t), '[]'::jsonb)
  ) as catalogue;`;
  await mkdir(path.dirname(queryPath), { recursive: true });
  await writeFile(queryPath, query, "utf8");
  try {
    const configuredCliCommand = process.env.SUPABASE_CLI_COMMAND;
    const command = configuredCliCommand || (process.platform === "win32" ? "npx.cmd" : "npx");
    const cliArguments = [
      "db", "query", `--remote=${projectRef}`, "--read-only", "--output-format", "json", "--file", queryPath,
    ];
    if (!configuredCliCommand) cliArguments.unshift("supabase");
    const { stdout } = await execFileAsync(command, cliArguments, {
      cwd: root,
      windowsHide: true,
      shell: process.platform === "win32" && !configuredCliCommand,
      maxBuffer: 32 * 1024 * 1024,
      timeout: 30000,
      killSignal: "SIGTERM",
    });
    const result = JSON.parse(extractFirstJsonObject(stdout));
    const rawRow = Array.isArray(result) ? result[0] : (Array.isArray(result?.rows) ? result.rows[0] : result);
    const rawCatalogue = rawRow?.catalogue;
    const catalogue = typeof rawCatalogue === "string" ? JSON.parse(rawCatalogue) : rawCatalogue;
    if (!catalogue || !Array.isArray(catalogue.hacks) || !Array.isArray(catalogue.cheats) || !Array.isArray(catalogue.emulators) || !Array.isArray(catalogue.topLists)) {
      const shape = Array.isArray(result)
        ? `array(${result.length})`
        : `keys=[${Object.keys(result || {}).join(",")}]`;
      const rowShape = rawRow && typeof rawRow === "object"
        ? `rowKeys=[${Object.keys(rawRow).join(",")}]`
        : `rowType=${typeof rawRow}`;
      throw new Error(`Supabase CLI returned an invalid catalogue export (${shape}, ${rowShape}, catalogueType=${typeof rawCatalogue}).`);
    }
    return catalogue;
  } catch (error) {
    throw new Error(`Could not export with the Supabase CLI. ${describeCliError(error)}`);
  } finally {
    await rm(queryPath, { force: true });
  }
}

async function readPreviousCatalogue() {
  if (!existsSync(cataloguePath)) return null;
  let previous;
  try {
    previous = JSON.parse(await readFile(cataloguePath, "utf8"));
  } catch {
    throw new Error("Existing public/data/catalogue.json is unreadable; refusing to replace it.");
  }
  if (!Array.isArray(previous.hacks)) {
    throw new Error("Existing public/data/catalogue.json has no hacks array; refusing to replace it.");
  }
  return previous;
}

function assertNoUnexpectedDrop(table, count, previousCount) {
  if (previousCount > 0 && count < Math.ceil(previousCount * (1 - DROP_TOLERANCE))) {
    throw new Error(
      `Only ${count} ${table} rows were returned; the previous export had ${previousCount}. ` +
      "Refusing to replace the existing static data after a drop greater than 20%.",
    );
  }
}

function assertSafeRows(table, rows) {
  const seen = new Set();
  for (const row of rows) {
    const id = String(row?.id ?? "");
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(`Invalid or missing id in ${table}; refusing to write files.`);
    if (seen.has(id)) throw new Error(`Duplicate id ${id} in ${table}; refusing to write files.`);
    seen.add(id);
  }
}

function publicCoverUrl(raw) {
  if (!raw) return "";
  try {
    const image = new URL(raw);
    const backend = new URL(url);
    if (image.origin !== backend.origin) return raw;
    const match = image.pathname.match(/^\/storage\/v1\/(?:object|render\/image)\/public\/hacks\/(.+)$/);
    return match ? `/img/hacks/${match[1]}` : raw;
  } catch {
    return raw;
  }
}

function publicCoverForHack(hack) {
  const cover = safeName(hack.cover_image);
  if (
    String(hack.id) === PETALBURG_DYNASTY_ID &&
    cover.toLowerCase().startsWith(PETALBURG_LEGACY_HOST)
  ) return PETALBURG_COVER;
  return publicCoverUrl(cover);
}

function parseScreenshotArray(value) {
  let parsed = value;
  for (let depth = 0; depth < 4 && typeof parsed === "string"; depth += 1) {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  return Array.isArray(parsed) ? parsed.map((entry) => String(entry ?? "")) : null;
}

function publicScreenshotsForHack(hack) {
  const value = hack.screenshots ?? [];
  if (String(hack.id) !== PETALBURG_DYNASTY_ID) return value;

  const screenshots = parseScreenshotArray(value);
  if (!screenshots?.some((image) => image.toLowerCase().startsWith(PETALBURG_LEGACY_HOST))) {
    return value;
  }

  return JSON.stringify([
    ...screenshots.filter((image) => !image.toLowerCase().startsWith(PETALBURG_LEGACY_HOST)),
    ...PETALBURG_SCREENSHOTS,
  ]);
}

function safeName(value) {
  return String(value ?? "");
}

async function writeJson(directory, name, value) {
  const filePath = path.join(directory, name);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function copyStagedFiles(sourceDir, targetDir, relativePath = "") {
  const entries = await readdir(path.join(sourceDir, relativePath), { withFileTypes: true });
  for (const entry of entries) {
    const nextPath = path.join(relativePath, entry.name);
    if (entry.isDirectory()) {
      await mkdir(path.join(targetDir, nextPath), { recursive: true });
      await copyStagedFiles(sourceDir, targetDir, nextPath);
    } else if (nextPath !== "catalogue.json") {
      const targetPath = path.join(targetDir, nextPath);
      await mkdir(path.dirname(targetPath), { recursive: true });
      await copyFile(path.join(sourceDir, nextPath), targetPath);
    }
  }
}

async function publishStagedData(stagedDir) {
  const backupDir = path.join(publicDir, `.data-backup-${process.pid}-${Date.now()}`);
  let movedCurrent = false;
  if (existsSync(dataDir)) {
    try {
      await rename(dataDir, backupDir);
      movedCurrent = true;
    } catch (error) {
      // Windows can refuse to rename a directory while a local server or file
      // scanner has it open. Keep the current folder in place and update its
      // files individually, publishing the catalogue index last.
      const code = error instanceof Error && "code" in error ? error.code : undefined;
      if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(String(code))) throw error;
      console.warn("Could not swap public/data on Windows; updating its files in place.");
      await copyStagedFiles(stagedDir, dataDir);
      await copyFile(path.join(stagedDir, "catalogue.json"), cataloguePath);
      return;
    }
  }

  try {
    await rename(stagedDir, dataDir);
  } catch (error) {
    // If replacing the live folder fails, roll back only after we successfully
    // moved the old folder aside. A failure on the first rename must never
    // delete the active catalogue as part of error handling.
    if (movedCurrent && !existsSync(dataDir) && existsSync(backupDir)) {
      await rename(backupDir, dataDir);
    }
    throw error;
  }

  // The new data is already live. A stale backup is safe to clean up later if
  // Windows temporarily prevents removal (for example, while Vite is serving it).
  if (movedCurrent) {
    await rm(backupDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function main() {
  const previous = await readPreviousCatalogue();
  if (process.env.POKESMITH_CATALOGUE_SOURCE === "snapshot") {
    const updatedAt = Date.parse(previous?.updatedAt ?? "");
    const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
    if (!previous || previous.hacks.length < MIN_EXPECTED_HACKS
      || !Number.isFinite(updatedAt) || Date.now() - updatedAt > maxAgeMs) {
      throw new Error("Snapshot build mode requires a validated catalogue snapshot less than seven days old.");
    }
    console.log(`Snapshot build mode: keeping ${previous.hacks.length} bundled hacks from ${previous.updatedAt}; no database query was made.`);
    return;
  }
  console.log("Fetching public catalogue data with the authenticated Supabase CLI...");

  // Fetch and validate every dataset before touching the current generated files.
  let liveCatalogue;
  try {
    liveCatalogue = await fetchCatalogueFromDatabase();
  } catch (error) {
    if (process.env.POKESMITH_CATALOGUE_REQUIRE_LIVE === "1") throw error;
    if (!previous || previous.hacks.length < MIN_EXPECTED_HACKS) throw error;
    console.warn(
      "Supabase catalogue export failed; keeping the previously validated public snapshot.",
      error instanceof Error ? error.message : "unknown export error",
    );
    return;
  }
  const { hacks, cheats, emulators, topLists } = liveCatalogue;

  if (hacks.length === 0) throw new Error("Supabase returned 0 hacks; refusing to replace the existing export.");
  if (hacks.length < MIN_EXPECTED_HACKS) {
    throw new Error(`Only ${hacks.length} hacks were returned (minimum ${MIN_EXPECTED_HACKS}); refusing to replace the existing export.`);
  }
  assertNoUnexpectedDrop("hacks", hacks.length, previous?.hacks.length ?? 0);
  assertNoUnexpectedDrop("cheats", cheats.length, previous?.counts?.cheats ?? 0);
  assertNoUnexpectedDrop("emulators", emulators.length, previous?.counts?.emulators ?? 0);
  assertSafeRows("hacks", hacks);
  assertSafeRows("cheats", cheats);
  assertSafeRows("emulators", emulators);

  const publicCheats = cheats.map((cheat) => ({
    id: String(cheat.id),
    title: safeName(cheat.title),
    game: safeName(cheat.game),
    code: safeName(cheat.code),
    description: safeName(cheat.description),
  }));
  const publicEmulators = emulators.map((emulator) => ({
    id: String(emulator.id),
    name: safeName(emulator.name),
    platform: safeName(emulator.platform),
    description: safeName(emulator.description),
  }));

  const categories = new Map();
  for (const hack of hacks) {
    const name = safeName(hack.base_game).trim();
    if (name) categories.set(name, (categories.get(name) ?? 0) + 1);
  }
  const catalogue = {
    updatedAt: new Date().toISOString(),
    topLists: topLists.map(({ id, slug, created_at, updated_at, is_published }) => ({
      id, slug, created_at, updated_at, is_published,
    })),
    counts: { hacks: hacks.length, cheats: cheats.length, emulators: emulators.length },
    categories: Object.fromEntries([...categories.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))),
    hacks: hacks.map((hack) => ({
      id: String(hack.id),
      created_at: safeName(hack.created_at),
      updated_at: safeName(hack.updated_at || hack.created_at),
      title: safeName(hack.title),
      author: safeName(hack.author),
      base_game: safeName(hack.base_game),
      platform: safeName(hack.platform),
      status: safeName(hack.status),
      rating: Number(hack.rating) || 0,
      cover_image: publicCoverForHack(hack),
      description: safeName(hack.description),
    })),
  };

  const stagedDir = await mkdtemp(path.join(publicDir, ".data-stage-"));
  try {
    const { createServer } = await import("vite");
    const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, logLevel: "error" });
    try {
      const { normalizeTopListRow } = await vite.ssrLoadModule("/src/lib/topListContent.ts");
      if (topLists.some(row => row.is_published !== true || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug))) {
        throw new Error("Invalid published ranking record; the previous snapshot remains active.");
      }
      await writeJson(stagedDir, "published-rankings.json", topLists.map(normalizeTopListRow));
    } finally {
      await vite.close();
    }
    await writeJson(stagedDir, "catalogue.json", catalogue);
    await writeJson(stagedDir, "cheats/index.json", publicCheats);
    await writeJson(stagedDir, "emulators/index.json", publicEmulators);

    for (const hack of hacks) {
      await writeJson(stagedDir, `hacks/${hack.id}.json`, {
        id: String(hack.id),
        created_at: safeName(hack.created_at),
        updated_at: safeName(hack.updated_at || hack.created_at),
        title: safeName(hack.title),
        description: safeName(hack.description),
        download_link: safeName(hack.download_link),
        download_links: Array.isArray(hack.download_links)
          ? hack.download_links.slice(0, 10).map((link) => ({
              name: safeName(link?.name),
              url: safeName(link?.url),
            }))
          : [],
        screenshots: publicScreenshotsForHack(hack),
        features: hack.features ?? [],
      });
    }
    for (const cheat of publicCheats) await writeJson(stagedDir, `cheats/${cheat.id}.json`, cheat);
    for (const emulator of publicEmulators) await writeJson(stagedDir, `emulators/${emulator.id}.json`, emulator);

    await publishStagedData(stagedDir);
  } finally {
    if (existsSync(stagedDir)) await rm(stagedDir, { recursive: true, force: true });
  }

  console.log(`Exported ${hacks.length} hacks, ${cheats.length} cheats, and ${emulators.length} emulators.`);
  console.log(`Wrote ${hacks.length} hack detail files to public/data/hacks.`);
  console.log(`Wrote ${cheats.length + 1} files to public/data/cheats (including index.json).`);
  console.log(`Wrote ${emulators.length + 1} files to public/data/emulators (including index.json).`);
  console.log("Catalogue export complete.");
}

main().catch((error) => {
  console.error("FATAL:", error instanceof Error ? error.message : "unknown export error");
  process.exitCode = 1;
});
