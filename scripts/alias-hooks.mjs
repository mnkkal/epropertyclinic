/**
 * Test-only module resolver.
 *
 * `node --test` runs the TypeScript sources directly via type-stripping, but
 * it does not read `tsconfig.json`, so the `@/*` path alias the application
 * uses everywhere is unresolvable. This hook maps `@/x` to `<repo>/src/x`,
 * trying the TypeScript extensions in turn, exactly as the bundler does.
 *
 * Nothing here ships: it is loaded only by the `node --test` commands in
 * `package.json` and affects no build, no route and no runtime code.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const EXTENSIONS = ["", ".ts", ".tsx", ".mts", ".js", "/index.ts", "/index.tsx"];

export async function resolve(specifier, context, nextResolve) {
  if (!specifier.startsWith("@/")) return nextResolve(specifier, context);

  const base = path.join(SRC_DIR, specifier.slice(2));
  for (const extension of EXTENSIONS) {
    const candidate = `${base}${extension}`;
    if (extension !== "" && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return nextResolve(pathToFileURL(candidate).href, context);
    }
  }

  return nextResolve(pathToFileURL(base).href, context);
}
