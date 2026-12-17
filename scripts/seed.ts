import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { internal } from "../convex/_generated/api";

type Seed = typeof internal.seed;

const { values } = parseArgs({
  options: {
    replace: { type: "boolean", default: false },
    cutouts: { type: "boolean", default: false },
    deployment: { type: "string" },
  },
});

function run<Name extends keyof Seed & string>(name: Name, args: FunctionArgs<Seed[Name]>): FunctionReturnType<Seed[Name]> {
  const target = values.deployment === undefined ? [] : ["--deployment", values.deployment];
  const command = ["exec", "convex", "run", `seed:${name}`, JSON.stringify(args), ...target];
  return JSON.parse(execFileSync("pnpm", command, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
}

async function upload(name: string, url: string) {
  const body = await readFile(join(import.meta.dirname, `../seed/images/${name}.webp`));
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "image/webp" }, body });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  const { storageId } = await response.json();
  return { name, storageId };
}

const names = run("missingPictures", { replace: values.replace, cutoutsOnly: values.cutouts });
if (names.length === 0) {
  console.log("already seeded");
} else {
  const urls = run("uploadUrls", { count: names.length });
  const images = await Promise.all(names.map((name, i) => upload(name, urls[i]!)));
  console.log(values.cutouts ? run("insertCutouts", { images }) : run("replaceSeed", { replace: values.replace, images }));
}
