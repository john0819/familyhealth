import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
for (const f of await readdir("public/js")) {
  const result = spawnSync(process.execPath, ["--check", `public/js/${f}`], {
    stdio: "inherit",
  });
  if (result.status) process.exit(result.status);
}
const result = spawnSync(process.execPath, ["--check", "public/sw.js"], {
  stdio: "inherit",
});
if (result.status) process.exit(result.status);
const sw = await readFile("public/sw.js", "utf8");
for (const f of await readdir("public/js"))
  if (!sw.includes(`./js/${f}`)) throw Error(`Missing precache: ${f}`);
console.log("JavaScript syntax and precache inventory OK");

const app = await readFile("public/js/app.js", "utf8");
if (
  app.match(/const APP_RELEASE = "([^"]+)"/)?.[1] !==
  sw.match(/const RELEASE = "([^"]+)"/)?.[1]
)
  throw Error("APP_RELEASE and service worker RELEASE must match");
