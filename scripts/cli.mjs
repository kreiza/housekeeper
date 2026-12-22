#!/usr/bin/env node
import { realpathSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, join, relative } from "node:path";
import { loadPacks, validatePacks, INDEX_FILE } from "./packs.mjs";
import { renderIndex } from "./index.mjs";
import { validateSkills } from "./skills-check.mjs";
import { runFreshness } from "./freshness.mjs";
import { findWebTerms, neutralScope } from "./neutral.mjs";

// Each handler takes args and returns an exit code (or a promise of one). Later tasks add commands here.
export const commands = {
  "check-packs"(args) {
    const dir = args.find((a) => !a.startsWith("--"));
    if (!dir) {
      console.error("usage: check-packs <dir>");
      return 2;
    }
    if (!existsSync(resolve(dir))) {
      console.error(`no such directory: ${dir}`);
      return 2;
    }
    const packs = loadPacks(resolve(dir));
    const errors = validatePacks(packs);
    if (errors.length) {
      console.log(errors.join("\n"));
      return 1;
    }
    console.log(`ok: ${packs.length} packs`);
    return 0;
  },
  "check-skills"(args) {
    const dir = args.find((a) => !a.startsWith("--"));
    if (!dir) {
      console.error("usage: check-skills <dir>");
      return 2;
    }
    if (!existsSync(resolve(dir))) {
      console.error(`no such directory: ${dir}`);
      return 2;
    }
    const errors = validateSkills(resolve(dir));
    if (errors.length) {
      console.log(errors.join("\n"));
      return 1;
    }
    console.log("ok: skills valid");
    return 0;
  },
  "check-neutral"(args) {
    const dir = args.find((a) => !a.startsWith("--"));
    if (!dir) {
      console.error("usage: check-neutral <pluginDir>");
      return 2;
    }
    if (!existsSync(join(resolve(dir), "skills"))) {
      console.error(`no skills directory in: ${dir}`);
      return 2;
    }
    const files = neutralScope(resolve(dir));
    const hits = files.flatMap((f) =>
      findWebTerms(readFileSync(f, "utf8")).map((h) => `${join(dir, relative(resolve(dir), f))}:${h.line}: "${h.term}"`),
    );
    if (hits.length) {
      console.log(hits.join("\n"));
      console.log("reword these lines neutrally; mark a line <!-- neutral-ok --> only when the term is one example among three or more domains");
      return 1;
    }
    console.log(`ok: ${files.length} files use neutral wording`);
    return 0;
  },
  index(args) {
    const dir = args.find((a) => !a.startsWith("--"));
    if (!dir) {
      console.error("usage: index <packsDir> [--check]");
      return 2;
    }
    if (!existsSync(resolve(dir))) {
      console.error(`no such directory: ${dir}`);
      return 2;
    }
    const text = renderIndex(loadPacks(resolve(dir)));
    if (!args.includes("--check")) {
      process.stdout.write(text);
      return 0;
    }
    const file = join(resolve(dir), INDEX_FILE);
    if (!existsSync(file) || readFileSync(file, "utf8") !== text) {
      console.log(`${INDEX_FILE} is out of date; run: node scripts/cli.mjs index ${dir} > ${join(dir, INDEX_FILE)}`);
      return 1;
    }
    console.log(`ok: ${INDEX_FILE} up to date`);
    return 0;
  },
  async freshness(args) {
    const mi = args.indexOf("--max-age");
    const dir = args.find((a, i) => !a.startsWith("--") && !(mi >= 0 && i === mi + 1));
    const maxAge = mi >= 0 ? args[mi + 1] : "180";
    if (!dir || !/^\d+$/.test(maxAge ?? "")) {
      console.error("usage: freshness <packsDir> [--max-age <days>] [--json]");
      return 2;
    }
    try {
      const { code, report } = await runFreshness({ packsDir: resolve(dir), maxAgeDays: Number(maxAge), json: args.includes("--json") });
      console.log(report);
      return code;
    } catch (e) {
      // an uncaught throw would exit 1, which the workflow reads as "packs flagged"
      console.error(`freshness: ${e.message}`);
      return 2;
    }
  },
};

export async function main(argv) {
  const handler = commands[argv[0]];
  if (!handler) {
    console.error(`usage: cli.mjs <${Object.keys(commands).join("|")}> [args]`);
    return 2;
  }
  return await handler(argv.slice(1));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
